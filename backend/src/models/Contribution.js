
const mongoose = require("mongoose");

// --------------------------------------------------
// MONEY VALIDATION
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

// --------------------------------------------------
// LEGACY MONTHLY CONTRIBUTION SCHEMA
// --------------------------------------------------

const contributionSchema = new mongoose.Schema(
  {
    member: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Member",
      required: true,
      index: true,
    },

    month: {
      type: Number,
      required: true,
      min: 1,
      max: 12,
      validate: {
        validator: Number.isInteger,
        message: "Month must be an integer between 1 and 12",
      },
    },

    year: {
      type: Number,
      required: true,
      min: 2021,
      max: 9999,
      validate: {
        validator: Number.isInteger,
        message: "Year must be an integer",
      },
    },

    paidAmount: moneyField(0),

    fineAmount: moneyField(0),

    additionalAmount: moneyField(0),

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

// One monthly contribution record per member per month.
// Keep dataScope in the index to separate live and demo data.
contributionSchema.index(
  {
    dataScope: 1,
    member: 1,
    year: 1,
    month: 1,
  },
  {
    unique: true,
  }
);

contributionSchema.index({
  dataScope: 1,
  year: 1,
  month: 1,
});

// --------------------------------------------------
// VIRTUALS
// --------------------------------------------------

contributionSchema.virtual("totalAmount").get(function () {
  return (
    Number(this.paidAmount || 0) +
    Number(this.fineAmount || 0) +
    Number(this.additionalAmount || 0)
  );
});

// --------------------------------------------------
// VALIDATION
// --------------------------------------------------

contributionSchema.pre("validate", function () {
  if (
    this.paidAmount < 0 ||
    this.fineAmount < 0 ||
    this.additionalAmount < 0
  ) {
    this.invalidate(
      "paidAmount",
      "Contribution amounts cannot be negative"
    );
  }
});

// --------------------------------------------------
// MODEL REGISTRATION
// --------------------------------------------------

module.exports =
  mongoose.models.Contribution ||
  mongoose.model("Contribution", contributionSchema);
