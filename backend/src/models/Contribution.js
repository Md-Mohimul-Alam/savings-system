
const mongoose = require("mongoose");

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

const roundMoney = (value) => Math.round(value * 100) / 100;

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

    // Calendar period in which this obligation falls.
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

    // 1–12 for monthly; 1 or 2 for half-yearly; 1 for yearly.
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

    // Only the regular contribution obligation is stored here.
    paidAmount: moneyField(0),

    // Fine is separate from personal savings.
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
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// One obligation per member for each frequency and period.
contributionPeriodSchema.index(
  {
    member: 1,
    frequency: 1,
    periodYear: 1,
    periodNumber: 1,
  },
  { unique: true }
);

contributionPeriodSchema.index({
  dataScope: 1,
  periodYear: 1,
  frequency: 1,
});

contributionPeriodSchema.virtual("remainingAmount").get(function () {
  return roundMoney(
    Math.max(0, this.expectedAmount - this.paidAmount)
  );
});

contributionPeriodSchema.virtual("remainingFine").get(function () {
  return roundMoney(
    Math.max(0, this.fineAmount - this.finePaidAmount)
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
  if (this.fineAmount === 0) return "not_applicable";
  if (this.remainingFine === 0) return "paid";
  return this.finePaidAmount > 0 ? "partial" : "due";
});

contributionPeriodSchema.pre("validate", function () {
  if (this.periodStart && this.periodEnd) {
    if (this.periodStart > this.periodEnd) {
      this.invalidate(
        "periodEnd",
        "Period end must be after period start"
      );
    }
  }

  if (this.paidAmount > this.expectedAmount) {
    this.invalidate(
      "paidAmount",
      "Paid amount cannot exceed the expected contribution"
    );
  }

  if (this.finePaidAmount > this.fineAmount) {
    this.invalidate(
      "finePaidAmount",
      "Fine paid cannot exceed the assessed fine"
    );
  }

  this.status =
    this.paidAmount >= this.expectedAmount
      ? "paid"
      : this.paidAmount > 0
        ? "partial"
        : "due";
});

module.exports = mongoose.model(
  "ContributionPeriod",
  contributionPeriodSchema
);
