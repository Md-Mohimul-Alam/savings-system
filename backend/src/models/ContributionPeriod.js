
const mongoose = require("mongoose");

// --------------------------------------------------
// MONEY HELPERS
// --------------------------------------------------

const validMoney = (value) =>
  Number.isFinite(value) &&
  value >= 0 &&
  Number.isSafeInteger(Math.round(value * 100)) &&
  Math.abs(value * 100 - Math.round(value * 100)) <= 0.000001;

const moneyField = (defaultValue = 0) => ({
  type: Number,
  required: true,
  default: defaultValue,
  min: 0,
  validate: {
    validator: validMoney,
    message: "Amount must be non-negative with at most 2 decimals",
  },
});

const roundMoney = (value) =>
  Math.round(Number(value || 0) * 100) / 100;

const PERIOD_LIMITS = {
  monthly: 12,
  half_yearly: 2,
  yearly: 1,
};

// --------------------------------------------------
// SCHEMA
// --------------------------------------------------

const contributionPeriodSchema = new mongoose.Schema(
  {
    member: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Member",
      required: true,
      index: true,
    },

    frequency: {
      type: String,
      enum: ["monthly", "half_yearly", "yearly"],
      required: true,
    },

    periodYear: {
      type: Number,
      required: true,
      min: 2021,
      max: 9999,
      validate: {
        validator: Number.isInteger,
        message: "Period year must be an integer",
      },
    },

    periodNumber: {
      type: Number,
      required: true,
      min: 1,
      max: 12,
      validate: {
        validator: Number.isInteger,
        message: "Period number must be an integer",
      },
    },

    periodStart: {
      type: Date,
      required: true,
    },

    periodEnd: {
      type: Date,
      required: true,
    },

    dueDate: {
      type: Date,
      required: true,
    },

    expectedAmount: moneyField(1000),

    // Regular contribution payments only.
    paidAmount: moneyField(0),

    // Fine is tracked separately.
    fineAmount: moneyField(0),
    finePaidAmount: moneyField(0),

    fineAppliedAt: {
      type: Date,
      default: null,
    },

    status: {
      type: String,
      enum: ["due", "partial", "paid"],
      default: "due",
      required: true,
    },

    paymentDate: {
      type: Date,
      default: null,
    },

    finePaymentDate: {
      type: Date,
      default: null,
    },

    note: {
      type: String,
      trim: true,
      default: "",
      maxlength: 1000,
    },

    dataScope: {
      type: String,
      required: true,
      enum: ["live", "demo"],
      default: "live",
    },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
    },
    toObject: {
      virtuals: true,
    },
  }
);

// --------------------------------------------------
// INDEXES
// --------------------------------------------------

contributionPeriodSchema.index(
  {
    dataScope: 1,
    member: 1,
    frequency: 1,
    periodYear: 1,
    periodNumber: 1,
  },
  {
    unique: true,
  }
);

contributionPeriodSchema.index({
  dataScope: 1,
  periodYear: 1,
  frequency: 1,
});

contributionPeriodSchema.index({
  dataScope: 1,
  status: 1,
  dueDate: 1,
});

// --------------------------------------------------
// VIRTUALS
// --------------------------------------------------

contributionPeriodSchema.virtual("remainingAmount").get(function () {
  return roundMoney(
    Math.max(
      0,
      this.expectedAmount - this.paidAmount
    )
  );
});

contributionPeriodSchema.virtual("remainingFine").get(function () {
  return roundMoney(
    Math.max(
      0,
      this.fineAmount - this.finePaidAmount
    )
  );
});

contributionPeriodSchema.virtual("totalDue").get(function () {
  return roundMoney(
    this.remainingAmount + this.remainingFine
  );
});

contributionPeriodSchema.virtual("totalPaid").get(function () {
  return roundMoney(
    this.paidAmount + this.finePaidAmount
  );
});

contributionPeriodSchema.virtual("fineStatus").get(function () {
  if (this.fineAmount === 0) {
    return "not_applicable";
  }

  if (this.remainingFine === 0) {
    return "paid";
  }

  return this.finePaidAmount > 0 ? "partial" : "due";
});

// --------------------------------------------------
// VALIDATION
// --------------------------------------------------

contributionPeriodSchema.pre("validate", function () {
  const limit = PERIOD_LIMITS[this.frequency];

  if (
    !limit ||
    !Number.isInteger(this.periodNumber) ||
    this.periodNumber < 1 ||
    this.periodNumber > limit
  ) {
    this.invalidate(
      "periodNumber",
      "Invalid period number for the selected frequency"
    );
  }

  if (
    this.periodStart &&
    this.periodEnd &&
    this.periodStart > this.periodEnd
  ) {
    this.invalidate(
      "periodEnd",
      "Period end cannot be before period start"
    );
  }

  if (
    this.periodStart &&
    this.dueDate &&
    this.dueDate < this.periodStart
  ) {
    this.invalidate(
      "dueDate",
      "Due date cannot be before period start"
    );
  }

  if (this.paidAmount > this.expectedAmount) {
    this.invalidate(
      "paidAmount",
      "Paid amount cannot exceed expected contribution"
    );
  }

  if (this.finePaidAmount > this.fineAmount) {
    this.invalidate(
      "finePaidAmount",
      "Fine paid cannot exceed assessed fine"
    );
  }

  if (this.fineAmount > 0 && !this.fineAppliedAt) {
    this.invalidate(
      "fineAppliedAt",
      "Fine assessment date is required when a fine exists"
    );
  }

  // Status reflects regular contribution payment only.
  this.status =
    this.paidAmount >= this.expectedAmount
      ? "paid"
      : this.paidAmount > 0
        ? "partial"
        : "due";
});

// --------------------------------------------------
// MODEL REGISTRATION
// --------------------------------------------------

module.exports =
  mongoose.models.ContributionPeriod ||
  mongoose.model("ContributionPeriod", contributionPeriodSchema);
