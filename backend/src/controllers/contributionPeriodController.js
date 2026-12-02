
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

const PLAN_AMOUNTS = {
  monthly: 1000,
  half_yearly: 6000,
  yearly: 12000,
};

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

  if (
    adminOnly &&
    (req.dataScope === "demo" || req.user.isDemo)
  ) {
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
  if (
    !["monthly", "half_yearly", "yearly"].includes(value)
  ) {
    fail(
      "Frequency must be monthly, half_yearly, or yearly"
    );
  }

  return value;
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
        ? "This contribution period already exists"
        : status < 500
          ? error.message
          : fallback,
  });
};

// --------------------------------------------------
// PERIOD DATE GENERATION
// --------------------------------------------------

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
    dueDate = new Date(
      Date.UTC(year, periodNumber - 1, 15, 23, 59, 59)
    );
  } else if (frequency === "half_yearly") {
    if (periodNumber < 1 || periodNumber > 2) {
      fail("Half-yearly period number must be 1 or 2");
    }

    const startMonth = periodNumber === 1 ? 0 : 6;
    const endMonth = periodNumber === 1 ? 5 : 11;

    start = new Date(Date.UTC(year, startMonth, 1));
    end = new Date(Date.UTC(year, endMonth + 1, 0));

    dueDate = new Date(
      Date.UTC(year, startMonth, 15, 23, 59, 59)
    );
  } else {
    if (periodNumber !== 1) {
      fail("Yearly period number must be 1");
    }

    start = new Date(Date.UTC(year, 0, 1));
    end = new Date(Date.UTC(year + 1, 0, 0));

    dueDate = new Date(
      Date.UTC(year, 0, 15, 23, 59, 59)
    );
  }

  return {
    periodStart: start,
    periodEnd: end,
    dueDate,
  };
};

const getExpectedAmount = (frequency) =>
  PLAN_AMOUNTS[frequency];

// --------------------------------------------------
// PERIOD GENERATION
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
    expectedAmount: getExpectedAmount(frequency),
    paidAmount: 0,
    fineAmount: 0,
    finePaidAmount: 0,
    status: "due",
    dataScope,
  };
};

const generatePeriodsForMember = async (
  member,
  year,
  dataScope
) => {
  const frequency = validateFrequency(
    member.contributionFrequency || "monthly"
  );

  const periodCount =
    frequency === "monthly"
      ? 12
      : frequency === "half_yearly"
        ? 2
        : 1;

  const documents = [];

  for (
    let periodNumber = 1;
    periodNumber <= periodCount;
    periodNumber += 1
  ) {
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

  if (!documents.length) return [];

  const operations = documents.map((document) => ({
    updateOne: {
      filter: {
        member: document.member,
        frequency: document.frequency,
        periodYear: document.periodYear,
        periodNumber: document.periodNumber,
        dataScope,
      },
      update: {
        $setOnInsert: document,
      },
      upsert: true,
    },
  }));

  await ContributionPeriod.bulkWrite(operations, {
    ordered: false,
  });

  return ContributionPeriod.find({
    member: member._id,
    frequency,
    periodYear: year,
    dataScope,
  }).sort({
    periodNumber: 1,
  });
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
      "_id name contributionFrequency monthlyContribution"
    );

    let generatedCount = 0;
    let skippedCount = 0;
    const errors = [];

    for (const member of members) {
      try {
        const beforeCount = await ContributionPeriod.countDocuments({
          member: member._id,
          periodYear: year,
          dataScope: req.dataScope,
        });

        await generatePeriodsForMember(
          member,
          year,
          req.dataScope
        );

        const afterCount = await ContributionPeriod.countDocuments({
          member: member._id,
          periodYear: year,
          dataScope: req.dataScope,
        });

        generatedCount += Math.max(
          0,
          afterCount - beforeCount
        );

        skippedCount += beforeCount;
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
        periodNumber: 1,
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
        periodNumber: 1,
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
