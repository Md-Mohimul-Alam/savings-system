
const mongoose = require("mongoose");

const ContributionPeriod = require("../models/ContributionPeriod");
const Member = require("../models/Member");

const memberPopulation = {
  path: "member",
  populate: {
    path: "user",
    select: "name email",
  },
};

const FREQUENCIES = ["monthly", "half_yearly", "yearly"];

const PERIOD_MULTIPLIERS = {
  monthly: 1,
  half_yearly: 6,
  yearly: 12,
};

const PERIOD_COUNTS = {
  monthly: 12,
  half_yearly: 2,
  yearly: 1,
};

// Bangladesh is UTC+6.
// 23:59:59.999 Bangladesh time = 17:59:59.999 UTC.
const BANGLADESH_UTC_OFFSET_HOURS = 6;

const fail = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  throw error;
};

// --------------------------------------------------
// VALIDATION
// --------------------------------------------------

const validateContext = (req, adminOnly = false) => {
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

const validateId = (value, label = "ID") => {
  if (
    typeof value !== "string" ||
    !mongoose.Types.ObjectId.isValid(value)
  ) {
    fail(`Invalid ${label}`);
  }
};

const validateYear = (value) => {
  const year = Number(value);

  if (
    !Number.isInteger(year) ||
    year < 2021 ||
    year > 9999
  ) {
    fail("Year must be between 2021 and 9999");
  }

  return year;
};

const validateFrequency = (value) => {
  if (!FREQUENCIES.includes(value)) {
    fail(
      "Frequency must be monthly, half_yearly, or yearly"
    );
  }

  return value;
};

const validateMoney = (value, label) => {
  const amount = Number(value);
  const paisa = Math.round(amount * 100);

  if (
    !Number.isFinite(amount) ||
    amount < 0 ||
    !Number.isSafeInteger(paisa) ||
    Math.abs(amount * 100 - paisa) > 0.000001
  ) {
    fail(
      `${label} must be a valid amount with at most 2 decimals`
    );
  }

  return paisa / 100;
};

const handleError = (res, error, fallback) => {
  console.error(fallback, error);

  const status =
    error.statusCode ||
    (error.code === 11000
      ? 409
      : ["ValidationError", "CastError"].includes(error.name)
        ? 400
        : 500);

  return res.status(status).json({
    success: false,
    message:
      error.code === 11000
        ? "This contribution period already exists"
        : status < 500
          ? error.message
          : fallback,
  });
};

// --------------------------------------------------
// DATE HELPERS
// --------------------------------------------------

const getBangladeshDueDate = (year, monthIndex, day) => {
  return new Date(
    Date.UTC(
      year,
      monthIndex,
      day,
      23 - BANGLADESH_UTC_OFFSET_HOURS,
      59,
      59,
      999
    )
  );
};

const getPeriodDetails = (frequency, year, periodNumber) => {
  let start;
  let end;
  let dueDate;

  if (frequency === "monthly") {
    if (periodNumber < 1 || periodNumber > 12) {
      fail("Monthly period number must be between 1 and 12");
    }

    start = new Date(Date.UTC(year, periodNumber - 1, 1));
    end = new Date(Date.UTC(year, periodNumber, 0));

    dueDate = getBangladeshDueDate(
      year,
      periodNumber - 1,
      15
    );
  } else if (frequency === "half_yearly") {
    if (periodNumber < 1 || periodNumber > 2) {
      fail("Half-yearly period number must be 1 or 2");
    }

    const startMonth = periodNumber === 1 ? 0 : 6;
    const endMonth = startMonth + 5;

    start = new Date(Date.UTC(year, startMonth, 1));
    end = new Date(Date.UTC(year, endMonth + 1, 0));

    dueDate = getBangladeshDueDate(
      year,
      startMonth,
      15
    );
  } else if (frequency === "yearly") {
    if (periodNumber !== 1) {
      fail("Yearly period number must be 1");
    }

    start = new Date(Date.UTC(year, 0, 1));
    end = new Date(Date.UTC(year + 1, 0, 0));

    dueDate = getBangladeshDueDate(year, 0, 15);
  } else {
    fail("Invalid contribution frequency");
  }

  return {
    periodStart: start,
    periodEnd: end,
    dueDate,
  };
};

const getPeriodCount = (frequency) => {
  const count = PERIOD_COUNTS[frequency];

  if (!count) {
    fail("Invalid contribution frequency");
  }

  return count;
};

const dateValue = (value, fallback) => {
  const date = value
    ? new Date(value)
    : new Date(fallback);

  if (Number.isNaN(date.getTime())) {
    fail("Member has an invalid contribution plan date");
  }

  return date;
};

// --------------------------------------------------
// EXPECTED AMOUNT
// --------------------------------------------------

const getExpectedAmount = (member, frequency) => {
  const monthlyAmount = validateMoney(
    member.monthlyContribution ?? 1000,
    "Member monthly contribution"
  );

  const multiplier = PERIOD_MULTIPLIERS[frequency];

  if (!multiplier) {
    fail("Invalid contribution frequency");
  }

  return validateMoney(
    monthlyAmount * multiplier,
    "Expected contribution"
  );
};

// --------------------------------------------------
// PLAN SELECTION
// --------------------------------------------------

const getMemberPlan = (member) => {
  const currentFrequency = validateFrequency(
    member.contributionFrequency || "monthly"
  );

  const currentEffectiveFrom = dateValue(
    member.contributionPlanEffectiveFrom,
    member.joinDate || member.createdAt || new Date()
  );

  let pendingFrequency = null;
  let pendingEffectiveFrom = null;

  if (
    member.pendingContributionFrequency ||
    member.pendingContributionEffectiveFrom
  ) {
    if (
      !member.pendingContributionFrequency ||
      !member.pendingContributionEffectiveFrom
    ) {
      fail(
        "Member has an incomplete pending contribution plan"
      );
    }

    pendingFrequency = validateFrequency(
      member.pendingContributionFrequency
    );

    pendingEffectiveFrom = dateValue(
      member.pendingContributionEffectiveFrom
    );

    if (pendingEffectiveFrom <= currentEffectiveFrom) {
      fail(
        "Pending plan date must be after the current plan date"
      );
    }
  }

  return {
    currentFrequency,
    currentEffectiveFrom,
    pendingFrequency,
    pendingEffectiveFrom,
  };
};

// --------------------------------------------------
// PERIOD ELIGIBILITY
// --------------------------------------------------

const shouldGeneratePeriod = ({
  dates,
  frequency,
  member,
  plan,
}) => {
  const joinDate = dateValue(
    member.joinDate,
    member.createdAt || new Date()
  );

  // Ignore periods that ended before the member joined.
  if (dates.periodEnd < joinDate) {
    return false;
  }

  // Ignore periods that ended before the current plan began.
  if (dates.periodEnd < plan.currentEffectiveFrom) {
    return false;
  }

  // No scheduled plan change.
  if (!plan.pendingEffectiveFrom) {
    return frequency === plan.currentFrequency;
  }

  const pendingDate = plan.pendingEffectiveFrom;

  // Never create an obligation that crosses a plan change.
  const crossesPlanChange =
    dates.periodStart < pendingDate &&
    dates.periodEnd >= pendingDate;

  if (crossesPlanChange) {
    return false;
  }

  // Periods before the change use the current frequency.
  if (dates.periodEnd < pendingDate) {
    return frequency === plan.currentFrequency;
  }

  // Periods on or after the change use the pending frequency.
  if (dates.periodStart >= pendingDate) {
    return frequency === plan.pendingFrequency;
  }

  return false;
};

// --------------------------------------------------
// BUILD PERIOD
// --------------------------------------------------

const buildPeriod = ({
  member,
  frequency,
  year,
  periodNumber,
  dataScope,
}) => {
  const dates = getPeriodDetails(
    frequency,
    year,
    periodNumber
  );

  return {
    member: member._id,
    frequency,
    periodYear: year,
    periodNumber,
    ...dates,

    expectedAmount: getExpectedAmount(
      member,
      frequency
    ),

    paidAmount: 0,
    fineAmount: 0,
    finePaidAmount: 0,
    fineAppliedAt: null,

    status: "due",
    dataScope,
  };
};

// --------------------------------------------------
// GENERATE PERIODS FOR ONE MEMBER
// --------------------------------------------------

const generatePeriodsForMember = async (
  member,
  year,
  dataScope
) => {
  const plan = getMemberPlan(member);

  const frequencies = [
    ...new Set(
      [
        plan.currentFrequency,
        plan.pendingFrequency,
      ].filter(Boolean)
    ),
  ];

  const documents = [];

  for (const frequency of frequencies) {
    const periodCount = getPeriodCount(frequency);

    for (
      let periodNumber = 1;
      periodNumber <= periodCount;
      periodNumber += 1
    ) {
      const dates = getPeriodDetails(
        frequency,
        year,
        periodNumber
      );

      if (
        !shouldGeneratePeriod({
          dates,
          frequency,
          member,
          plan,
        })
      ) {
        continue;
      }

      documents.push(
        buildPeriod({
          member,
          frequency,
          year,
          periodNumber,
          dataScope,
        })
      );
    }
  }

  if (!documents.length) {
    return {
      candidateCount: 0,
      insertedCount: 0,
      periods: [],
    };
  }

  const operations = documents.map((document) => ({
    updateOne: {
      filter: {
        dataScope,
        member: document.member,
        frequency: document.frequency,
        periodYear: document.periodYear,
        periodNumber: document.periodNumber,
      },
      update: {
        $setOnInsert: document,
      },
      upsert: true,
    },
  }));

  const result = await ContributionPeriod.bulkWrite(
    operations,
    {
      ordered: false,
    }
  );

  const periods = await ContributionPeriod.find({
    member: member._id,
    periodYear: year,
    dataScope,
  }).sort({
    periodStart: 1,
    periodNumber: 1,
  });

  return {
    candidateCount: documents.length,
    insertedCount: result.upsertedCount || 0,
    periods,
  };
};

// --------------------------------------------------
// GENERATE PERIODS FOR ALL ACTIVE MEMBERS
// ADMIN
// --------------------------------------------------

const generatePeriods = async (req, res) => {
  try {
    validateContext(req, true);

    const year = validateYear(req.body?.year);

    const members = await Member.find({
      dataScope: req.dataScope,
      membershipStatus: "active",
    }).select(
      [
        "_id",
        "name",
        "joinDate",
        "createdAt",
        "monthlyContribution",
        "contributionFrequency",
        "contributionPlanEffectiveFrom",
        "pendingContributionFrequency",
        "pendingContributionEffectiveFrom",
      ].join(" ")
    );

    let generatedCount = 0;
    let skippedCount = 0;

    const errors = [];

    for (const member of members) {
      try {
        const result = await generatePeriodsForMember(
          member,
          year,
          req.dataScope
        );

        generatedCount += result.insertedCount;

        skippedCount += Math.max(
          0,
          result.candidateCount - result.insertedCount
        );
      } catch (error) {
        errors.push({
          memberId: member._id,
          memberName: member.name,
          message: error.message,
        });
      }
    }

    return res.status(200).json({
      success: true,
      message: "Contribution period generation completed",
      year,
      totalMembers: members.length,
      generatedCount,
      skippedCount,
      errorCount: errors.length,
      errors,
    });
  } catch (error) {
    return handleError(
      res,
      error,
      "Failed to generate contribution periods"
    );
  }
};

// --------------------------------------------------
// GET ALL CONTRIBUTION PERIODS
// ADMIN
// --------------------------------------------------

const getAllContributionPeriods = async (req, res) => {
  try {
    validateContext(req, true);

    const filter = {
      dataScope: req.dataScope,
    };

    if (req.query.year !== undefined) {
      filter.periodYear = validateYear(req.query.year);
    }

    if (req.query.frequency !== undefined) {
      filter.frequency = validateFrequency(
        req.query.frequency
      );
    }

    if (req.query.memberId !== undefined) {
      validateId(req.query.memberId, "member ID");
      filter.member = req.query.memberId;
    }

    if (
      req.query.status !== undefined &&
      !["due", "partial", "paid"].includes(req.query.status)
    ) {
      fail("Invalid contribution status");
    }

    if (req.query.status) {
      filter.status = req.query.status;
    }

    const periods = await ContributionPeriod.find(filter)
      .populate(memberPopulation)
      .sort({
        periodYear: -1,
        periodStart: 1,
        _id: -1,
      });

    return res.status(200).json({
      success: true,
      count: periods.length,
      periods,
    });
  } catch (error) {
    return handleError(
      res,
      error,
      "Failed to retrieve contribution periods"
    );
  }
};

// --------------------------------------------------
// GET MY CONTRIBUTION PERIODS
// MEMBER
// --------------------------------------------------

const getMyContributionPeriods = async (req, res) => {
  try {
    validateContext(req);

    const member = await Member.findOne({
      user: req.user._id,
      dataScope: req.dataScope,
    }).select("_id");

    if (!member) {
      fail("Member profile not found", 404);
    }

    const filter = {
      member: member._id,
      dataScope: req.dataScope,
    };

    if (req.query.year !== undefined) {
      filter.periodYear = validateYear(req.query.year);
    }

    const periods = await ContributionPeriod.find(filter)
      .sort({
        periodYear: -1,
        periodStart: 1,
      });

    return res.status(200).json({
      success: true,
      count: periods.length,
      periods,
    });
  } catch (error) {
    return handleError(
      res,
      error,
      "Failed to retrieve your contribution periods"
    );
  }
};

// --------------------------------------------------
// GET PERIOD BY ID
// ADMIN
// --------------------------------------------------

const getContributionPeriodById = async (req, res) => {
  try {
    validateContext(req, true);

    validateId(req.params.id, "period ID");

    const period = await ContributionPeriod.findOne({
      _id: req.params.id,
      dataScope: req.dataScope,
    }).populate(memberPopulation);

    if (!period) {
      fail("Contribution period not found", 404);
    }

    return res.status(200).json({
      success: true,
      period,
    });
  } catch (error) {
    return handleError(
      res,
      error,
      "Failed to retrieve contribution period"
    );
  }
};

// --------------------------------------------------
// EXPORTS
// --------------------------------------------------

module.exports = {
  generatePeriods,
  getAllContributionPeriods,
  getMyContributionPeriods,
  getContributionPeriodById,
};
