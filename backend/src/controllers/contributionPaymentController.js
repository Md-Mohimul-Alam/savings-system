
const mongoose = require("mongoose");

const ContributionPeriod = require("../models/ContributionPeriod");
const ContributionPayment = require("../models/ContributionPayment");
const Member = require("../models/Member");
const Transaction = require("../models/Transaction");

const CashLock =
  mongoose.models.CashLock ||
  mongoose.model(
    "CashLock",
    new mongoose.Schema({
      _id: { type: String },
      version: { type: Number, default: 0 },
    })
  );

// --------------------------------------------------
// HELPERS
// --------------------------------------------------

const fail = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  throw error;
};

const validateRequest = (req, adminOnly = false) => {
  if (!req.user?._id) {
    fail("Authentication required", 401);
  }

  if (!["live", "demo"].includes(req.dataScope)) {
    fail("Invalid data scope");
  }

  if (adminOnly && req.user.role !== "admin") {
    fail("Admin access required", 403);
  }

  if (adminOnly && (req.dataScope === "demo" || req.user.isDemo)) {
    fail("Demo mode is read-only", 403);
  }
};

const validateId = (value, label) => {
  if (
    typeof value !== "string" ||
    !/^[a-f\d]{24}$/i.test(value)
  ) {
    fail(`Invalid ${label}`);
  }
};

const money = (value, label) => {
  if (
    !["number", "string"].includes(typeof value) ||
    (typeof value === "string" && !value.trim())
  ) {
    fail(`${label} must be a valid amount`);
  }

  const amount = Number(value);
  const paisa = Math.round(amount * 100);

  if (
    !Number.isFinite(amount) ||
    amount < 0 ||
    !Number.isSafeInteger(paisa) ||
    Math.abs(amount * 100 - paisa) > 0.000001
  ) {
    fail(`${label} must be non-negative with at most 2 decimals`);
  }

  return paisa / 100;
};

const toPaisa = (amount) => Math.round(amount * 100);

const fromPaisa = (paisa) => paisa / 100;

const readPaymentDate = (value) => {
  if (value === undefined) return new Date();

  if (typeof value !== "string" || !value.trim()) {
    fail("Payment date must be a valid date string");
  }

  const date = new Date(value);

  if (
    Number.isNaN(date.getTime()) ||
    date.getTime() > Date.now()
  ) {
    fail("Payment date cannot be invalid or in the future");
  }

  return date;
};

const handleError = (res, error, fallback) => {
  console.error(fallback, error);

  const status =
    error.statusCode ||
    (error.code === 11000 ? 409 : 0) ||
    (["ValidationError", "CastError"].includes(error.name)
      ? 400
      : 500);

  return res.status(status).json({
    success: false,
    message:
      error.code === 11000
        ? "This payment has already been recorded"
        : status < 500
          ? error.message
          : fallback,
  });
};

// --------------------------------------------------
// CASH LOCK
// --------------------------------------------------

const withCashTransaction = async (dataScope, action) => {
  try {
    await CashLock.updateOne(
      { _id: dataScope },
      { $setOnInsert: { version: 0 } },
      { upsert: true }
    );
  } catch (error) {
    if (error.code !== 11000) throw error;
  }

  const session = await mongoose.startSession();

  try {
    await session.withTransaction(async () => {
      await CashLock.updateOne(
        { _id: dataScope },
        { $inc: { version: 1 } },
        { session }
      );

      await action(session);
    });
  } finally {
    await session.endSession();
  }
};

// --------------------------------------------------
// CASH BALANCE VALIDATION
// --------------------------------------------------

const checkAvailableCash = async (
  requiredPaisa,
  dataScope,
  session
) => {
  const entries = await Transaction.find({ dataScope })
    .select("amount direction")
    .session(session)
    .lean();

  let balancePaisa = 0;

  for (const entry of entries) {
    const amount = money(entry.amount, "Ledger amount");

    if (!["IN", "OUT"].includes(entry.direction)) {
      fail("Invalid ledger direction; reconcile the ledger", 409);
    }

    balancePaisa +=
      toPaisa(amount) *
      (entry.direction === "IN" ? 1 : -1);

    if (!Number.isSafeInteger(balancePaisa)) {
      fail("Ledger balance exceeds the supported range", 409);
    }
  }

  if (requiredPaisa > balancePaisa) {
    fail("Insufficient available cash to reverse this payment", 409);
  }
};

// --------------------------------------------------
// LEDGER ENTRY
// --------------------------------------------------

const createLedgerEntry = async ({
  req,
  session,
  memberId,
  payment,
  type,
  direction,
  amountPaisa,
  description,
}) => {
  if (amountPaisa <= 0) return;

  await Transaction.create(
    [
      {
        type,
        direction,
        amount: fromPaisa(amountPaisa),
        member: memberId,
        referenceType: "ContributionPayment",
        referenceId: payment._id,
        description,
        transactionDate: payment.paymentDate,
        createdBy: req.user._id,
        dataScope: req.dataScope,
      },
    ],
    { session }
  );
};

// --------------------------------------------------
// POPULATE PAYMENT
// --------------------------------------------------

const populatePayment = async (paymentId, dataScope) => {
  return ContributionPayment.findOne({
    _id: paymentId,
    dataScope,
  })
    .populate("member", "name memberCode phone")
    .populate({
      path: "contributionPeriod",
      select:
        "frequency periodYear periodNumber periodStart periodEnd expectedAmount paidAmount fineAmount finePaidAmount status",
    })
    .populate("createdBy", "name email")
    .populate("reversedBy", "name email");
};

// --------------------------------------------------
// CREATE PAYMENT
//
// Regular payment:
// {
//   periodId,
//   amount,
//   paymentCategory: "regular"
// }
//
// Standalone extra savings:
// {
//   memberId,
//   amount,
//   paymentCategory: "half_yearly_extra"
// }
//
// or:
// {
//   memberId,
//   amount,
//   paymentCategory: "yearly_extra"
// }
//
// Regular allocation order:
// 1. Outstanding regular contribution
// 2. Outstanding assessed fine
// 3. Additional personal savings
// --------------------------------------------------

const addContributionPayment = async (req, res) => {
  try {
    validateRequest(req, true);

    const body = req.body || {};

    const allowedFields = [
      "periodId",
      "memberId",
      "amount",
      "paymentCategory",
      "paymentDate",
      "paymentMethod",
      "transactionReference",
      "note",
    ];

    const unsupported = Object.keys(body).filter(
      (field) => !allowedFields.includes(field)
    );

    if (unsupported.length) {
      fail(`Unsupported fields: ${unsupported.join(", ")}`);
    }

    const receivedAmount = money(body.amount, "Payment amount");

    if (receivedAmount <= 0) {
      fail("Payment amount must be greater than zero");
    }

    const paymentDate = readPaymentDate(body.paymentDate);

    const paymentMethods = [
      "cash",
      "bank",
      "mobile_banking",
      "other",
    ];

    const paymentMethod = body.paymentMethod || "cash";

    if (!paymentMethods.includes(paymentMethod)) {
      fail("Invalid payment method");
    }

    if (
      body.transactionReference !== undefined &&
      typeof body.transactionReference !== "string"
    ) {
      fail("Transaction reference must be text");
    }

    if (
      body.note !== undefined &&
      typeof body.note !== "string"
    ) {
      fail("Note must be text");
    }

    const isPeriodPayment = Boolean(body.periodId);

    let paymentCategory;

    if (isPeriodPayment) {
      validateId(body.periodId, "contribution period ID");

      if (
        body.paymentCategory !== undefined &&
        body.paymentCategory !== "regular"
      ) {
        fail(
          "Period-linked payments must use the regular payment category"
        );
      }

      if (body.memberId !== undefined) {
        fail(
          "Do not provide memberId for a period-linked payment"
        );
      }

      paymentCategory = "regular";
    } else {
      validateId(body.memberId, "member ID");

      if (
        !["half_yearly_extra", "yearly_extra"].includes(
          body.paymentCategory
        )
      ) {
        fail(
          "Select Half-yearly Extra or Yearly Extra for standalone savings"
        );
      }

      paymentCategory = body.paymentCategory;
    }

    let createdPaymentId;

    await withCashTransaction(req.dataScope, async (session) => {
      let period = null;
      let member = null;

      if (isPeriodPayment) {
        period = await ContributionPeriod.findOne({
          _id: body.periodId,
          dataScope: req.dataScope,
        }).session(session);

        if (!period) {
          fail("Contribution period not found", 404);
        }

        member = await Member.findOne({
          _id: period.member,
          dataScope: req.dataScope,
        }).session(session);
      } else {
        member = await Member.findOne({
          _id: body.memberId,
          dataScope: req.dataScope,
        }).session(session);
      }

      if (!member) {
        fail("Member not found", 404);
      }

      if (member.membershipStatus !== "active") {
        fail("Only active members can make payments", 409);
      }

      let regularPaisa = 0;
      let finePaisa = 0;
      let additionalPaisa = 0;

      if (isPeriodPayment) {
        const expected = money(
          period.expectedAmount,
          "Expected contribution"
        );

        const alreadyPaid = money(
          period.paidAmount,
          "Already paid amount"
        );

        const assessedFine = money(
          period.fineAmount,
          "Assessed fine"
        );

        const fineAlreadyPaid = money(
          period.finePaidAmount,
          "Fine already paid"
        );

        const remainingRegularPaisa = Math.max(
          0,
          toPaisa(expected) - toPaisa(alreadyPaid)
        );

        const remainingFinePaisa = Math.max(
          0,
          toPaisa(assessedFine) - toPaisa(fineAlreadyPaid)
        );

        const receivedPaisa = toPaisa(receivedAmount);

        // Allocate to regular contribution first.
        regularPaisa = Math.min(
          receivedPaisa,
          remainingRegularPaisa
        );

        // Allocate to assessed fine second.
        const afterRegularPaisa =
          receivedPaisa - regularPaisa;

        finePaisa = Math.min(
          afterRegularPaisa,
          remainingFinePaisa
        );

        // Remaining amount becomes additional personal savings.
        additionalPaisa =
          afterRegularPaisa - finePaisa;

        const nextRegularPaisa =
          toPaisa(alreadyPaid) + regularPaisa;

        const nextFinePaisa =
          toPaisa(fineAlreadyPaid) + finePaisa;

        period.paidAmount = fromPaisa(nextRegularPaisa);
        period.finePaidAmount = fromPaisa(nextFinePaisa);

        if (finePaisa > 0 && !period.finePaymentDate) {
          period.finePaymentDate = paymentDate;
        }

        if (regularPaisa > 0 && !period.paymentDate) {
          period.paymentDate = paymentDate;
        }
      } else {
        // Standalone extra savings:
        // no period allocation and no fine allocation.
        additionalPaisa = toPaisa(receivedAmount);
      }

      const currentMemberSavings = money(
        member.totalContribution ?? 0,
        "Member total savings"
      );

      const nextMemberSavingsPaisa =
        toPaisa(currentMemberSavings) +
        regularPaisa +
        additionalPaisa;

      if (!Number.isSafeInteger(nextMemberSavingsPaisa)) {
        fail("Member savings exceed the supported amount range");
      }

      const payment = new ContributionPayment({
        member: member._id,
        contributionPeriod: period?._id || null,
        paymentCategory,
        regularAmount: fromPaisa(regularPaisa),
        additionalAmount: fromPaisa(additionalPaisa),
        fineAmount: fromPaisa(finePaisa),
        totalAmount: receivedAmount,
        paymentDate,
        paymentMethod,
        transactionReference:
          body.transactionReference?.trim() || "",
        note: body.note?.trim() || "",
        status: "posted",
        createdBy: req.user._id,
        dataScope: req.dataScope,
      });

      await payment.save({ session });

      if (period) {
        await period.save({ session });
      }

      // Fine is excluded from member personal savings.
      member.totalContribution =
        fromPaisa(nextMemberSavingsPaisa);

      await member.save({ session });

      const savingsPaisa =
        regularPaisa + additionalPaisa;

      let description;

      if (paymentCategory === "half_yearly_extra") {
        description = "Half-yearly extra savings";
      } else if (paymentCategory === "yearly_extra") {
        description = "Yearly extra savings";
      } else {
        description =
          `Contribution payment: regular ৳${fromPaisa(regularPaisa)}, additional savings ৳${fromPaisa(additionalPaisa)}`;
      }

      await createLedgerEntry({
        req,
        session,
        memberId: member._id,
        payment,
        type: "CONTRIBUTION",
        direction: "IN",
        amountPaisa: savingsPaisa,
        description,
      });

      await createLedgerEntry({
        req,
        session,
        memberId: member._id,
        payment,
        type: "FINE",
        direction: "IN",
        amountPaisa: finePaisa,
        description: "Contribution fine payment",
      });

      createdPaymentId = payment._id;
    });

    const savedPayment = await populatePayment(
      createdPaymentId,
      req.dataScope
    );

    return res.status(201).json({
      success: true,
      message: "Payment recorded successfully",
      payment: savedPayment,
    });
  } catch (error) {
    return handleError(
      res,
      error,
      "Failed to record contribution payment"
    );
  }
};

// --------------------------------------------------
// GET ALL PAYMENTS
// Admin only.
// --------------------------------------------------

const getAllContributionPayments = async (req, res) => {
  try {
    validateRequest(req, true);

    const filter = {
      dataScope: req.dataScope,
    };

    if (req.query.memberId !== undefined) {
      validateId(req.query.memberId, "member ID");
      filter.member = req.query.memberId;
    }

    if (req.query.periodId !== undefined) {
      validateId(req.query.periodId, "period ID");
      filter.contributionPeriod = req.query.periodId;
    }

    if (req.query.paymentCategory !== undefined) {
      if (
        ![
          "regular",
          "half_yearly_extra",
          "yearly_extra",
        ].includes(req.query.paymentCategory)
      ) {
        fail("Invalid payment category");
      }

      filter.paymentCategory = req.query.paymentCategory;
    }

    if (req.query.status !== undefined) {
      if (!["posted", "reversed"].includes(req.query.status)) {
        fail("Invalid payment status");
      }

      filter.status = req.query.status;
    }

    const payments = await ContributionPayment.find(filter)
      .populate("member", "name memberCode phone")
      .populate({
        path: "contributionPeriod",
        select:
          "frequency periodYear periodNumber expectedAmount",
      })
      .populate("createdBy", "name email")
      .populate("reversedBy", "name email")
      .sort({ paymentDate: -1, createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: payments.length,
      payments,
    });
  } catch (error) {
    return handleError(
      res,
      error,
      "Failed to retrieve contribution payments"
    );
  }
};

// --------------------------------------------------
// GET MY PAYMENTS
// A member can see only their own receipts.
// --------------------------------------------------

const getMyContributionPayments = async (req, res) => {
  try {
    validateRequest(req);

    const member = await Member.findOne({
      user: req.user._id,
      dataScope: req.dataScope,
    });

    if (!member) {
      fail("Member profile not found", 404);
    }

    const payments = await ContributionPayment.find({
      member: member._id,
      dataScope: req.dataScope,
    })
      .populate({
        path: "contributionPeriod",
        select:
          "frequency periodYear periodNumber periodStart periodEnd expectedAmount",
      })
      .sort({ paymentDate: -1, createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: payments.length,
      payments,
    });
  } catch (error) {
    return handleError(
      res,
      error,
      "Failed to retrieve your contribution payments"
    );
  }
};

// --------------------------------------------------
// REVERSE PAYMENT
//
// - Preserve the original receipt.
// - Reduce member personal savings.
// - Update period balances only when a period exists.
// - Create OUT ledger entries.
// - Require sufficient available cash.
// --------------------------------------------------

const reverseContributionPayment = async (req, res) => {
  try {
    validateRequest(req, true);
    validateId(req.params.id, "payment ID");

    const reason = req.body?.reason;

    if (typeof reason !== "string" || !reason.trim()) {
      fail("A reversal reason is required");
    }

    let reversedPaymentId;

    await withCashTransaction(req.dataScope, async (session) => {
      const payment = await ContributionPayment.findOne({
        _id: req.params.id,
        dataScope: req.dataScope,
      }).session(session);

      if (!payment) {
        fail("Payment not found", 404);
      }

      if (payment.status === "reversed") {
        fail("This payment has already been reversed", 409);
      }

      const member = await Member.findOne({
        _id: payment.member,
        dataScope: req.dataScope,
      }).session(session);

      if (!member) {
        fail("Member not found", 404);
      }

      let period = null;

      // Standalone extra savings have no contribution period.
      if (payment.contributionPeriod) {
        period = await ContributionPeriod.findOne({
          _id: payment.contributionPeriod,
          member: payment.member,
          dataScope: req.dataScope,
        }).session(session);

        if (!period) {
          fail(
            "The related contribution period was not found. Reconcile before reversal.",
            409
          );
        }
      }

      const regularPaisa = toPaisa(payment.regularAmount);
      const additionalPaisa = toPaisa(payment.additionalAmount);
      const finePaisa = toPaisa(payment.fineAmount);

      const savingsPaisa =
        regularPaisa + additionalPaisa;

      const totalPaisa =
        savingsPaisa + finePaisa;

      const currentMemberSavings = toPaisa(
        money(
          member.totalContribution ?? 0,
          "Member total savings"
        )
      );

      if (currentMemberSavings < savingsPaisa) {
        fail(
          "Member savings no longer support this reversal. Reconcile the records first.",
          409
        );
      }

      if (period) {
        const currentPeriodPaid = toPaisa(period.paidAmount);

        const currentPeriodFinePaid = toPaisa(
          period.finePaidAmount
        );

        if (
          currentPeriodPaid < regularPaisa ||
          currentPeriodFinePaid < finePaisa
        ) {
          fail(
            "The related period balances no longer support this reversal. Reconcile the records first.",
            409
          );
        }

        period.paidAmount = fromPaisa(
          currentPeriodPaid - regularPaisa
        );

        period.finePaidAmount = fromPaisa(
          currentPeriodFinePaid - finePaisa
        );

        await period.save({ session });
      }

      await checkAvailableCash(
        totalPaisa,
        req.dataScope,
        session
      );

      // Reduce member personal savings.
      member.totalContribution = fromPaisa(
        currentMemberSavings - savingsPaisa
      );

      await member.save({ session });

      // Preserve the original receipt and mark it reversed.
      payment.status = "reversed";
      payment.reversedAt = new Date();
      payment.reversedBy = req.user._id;
      payment.reversalReason = reason.trim();

      await payment.save({ session });

      // Reverse savings.
      await createLedgerEntry({
        req,
        session,
        memberId: member._id,
        payment,
        type: "ADJUSTMENT",
        direction: "OUT",
        amountPaisa: savingsPaisa,
        description:
          `Reversal of contribution payment. Reason: ${reason.trim()}`,
      });

      // Reverse fine separately.
      await createLedgerEntry({
        req,
        session,
        memberId: member._id,
        payment,
        type: "FINE",
        direction: "OUT",
        amountPaisa: finePaisa,
        description:
          `Reversal of fine payment. Reason: ${reason.trim()}`,
      });

      reversedPaymentId = payment._id;
    });

    const reversedPayment = await populatePayment(
      reversedPaymentId,
      req.dataScope
    );

    return res.status(200).json({
      success: true,
      message: "Payment reversed successfully",
      payment: reversedPayment,
    });
  } catch (error) {
    return handleError(
      res,
      error,
      "Failed to reverse contribution payment"
    );
  }
};

module.exports = {
  addContributionPayment,
  getAllContributionPayments,
  getMyContributionPayments,
  reverseContributionPayment,
};
