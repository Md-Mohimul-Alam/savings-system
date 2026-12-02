
const mongoose = require("mongoose");

// --------------------------------------------------
// MONEY HELPERS
// --------------------------------------------------

const validMoney = (value) => {
  if (!Number.isFinite(value) || value < 0) {
    return false;
  }

  const paisa = Math.round(value * 100);

  return (
    Number.isSafeInteger(paisa) &&
    Math.abs(value * 100 - paisa) <= 0.000001
  );
};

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

const toPaisa = (value) => Math.round(value * 100);

// --------------------------------------------------
// PAYMENT CATEGORIES
// --------------------------------------------------

const PAYMENT_CATEGORIES = [
  "regular",
  "half_yearly_extra",
  "yearly_extra",
];

// --------------------------------------------------
// SCHEMA
// --------------------------------------------------

const contributionPaymentSchema = new mongoose.Schema(
  {
    member: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Member",
      required: true,
      index: true,
    },

    // Required for regular payments only.
    // Standalone extra savings payments have no period.
    contributionPeriod: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ContributionPeriod",
      default: null,
      required: function () {
        return (this.paymentCategory || "regular") === "regular";
      },
      index: true,
    },

    paymentCategory: {
      type: String,
      enum: PAYMENT_CATEGORIES,
      default: "regular",
      required: true,
    },

    // Regular contribution allocated to a period.
    regularAmount: moneyField(0),

    // Additional personal savings.
    additionalAmount: moneyField(0),

    // Group fine. Never added to personal savings.
    fineAmount: moneyField(0),

    // Calculated automatically from payment components.
    totalAmount: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
      validate: {
        validator: validMoney,
        message: "Total amount must be non-negative with at most 2 decimals",
      },
    },

    paymentDate: {
      type: Date,
      required: true,
      default: Date.now,
      validate: {
        validator: (value) =>
          value instanceof Date &&
          !Number.isNaN(value.getTime()) &&
          value.getTime() <= Date.now(),
        message: "Payment date must be valid and cannot be in the future",
      },
    },

    paymentMethod: {
      type: String,
      enum: ["cash", "bank", "mobile_banking", "other"],
      default: "cash",
    },

    transactionReference: {
      type: String,
      trim: true,
      default: "",
      maxlength: 150,
    },

    note: {
      type: String,
      trim: true,
      default: "",
      maxlength: 1000,
    },

    status: {
      type: String,
      enum: ["posted", "reversed"],
      default: "posted",
      required: true,
    },

    reversedAt: {
      type: Date,
      default: null,
    },

    reversedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    reversalReason: {
      type: String,
      trim: true,
      default: "",
      maxlength: 1000,
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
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

contributionPaymentSchema.index({
  dataScope: 1,
  member: 1,
  paymentDate: -1,
});

contributionPaymentSchema.index({
  dataScope: 1,
  contributionPeriod: 1,
  paymentDate: -1,
});

contributionPaymentSchema.index({
  dataScope: 1,
  status: 1,
  paymentDate: -1,
});

// --------------------------------------------------
// VIRTUALS
// --------------------------------------------------

contributionPaymentSchema.virtual("isReversed").get(function () {
  return this.status === "reversed";
});

// --------------------------------------------------
// VALIDATION
// --------------------------------------------------

contributionPaymentSchema.pre("validate", function () {
  const regular = this.regularAmount ?? 0;
  const additional = this.additionalAmount ?? 0;
  const fine = this.fineAmount ?? 0;

  if (
    !validMoney(regular) ||
    !validMoney(additional) ||
    !validMoney(fine)
  ) {
    return;
  }

  const totalPaisa =
    toPaisa(regular) +
    toPaisa(additional) +
    toPaisa(fine);

  if (!Number.isSafeInteger(totalPaisa)) {
    this.invalidate(
      "totalAmount",
      "Payment total exceeds the supported amount range"
    );
    return;
  }

  this.totalAmount = totalPaisa / 100;

  if (totalPaisa <= 0) {
    this.invalidate(
      "totalAmount",
      "A payment must contain at least one non-zero amount"
    );
  }

  const category = this.paymentCategory || "regular";

  // Regular payments must be linked to a contribution period.
  if (category === "regular" && !this.contributionPeriod) {
    this.invalidate(
      "contributionPeriod",
      "Regular payments must be linked to a contribution period"
    );
  }


  // Extra savings must be standalone and contain additional savings only.
  if (
    ["half_yearly_extra", "yearly_extra"].includes(category)
  ) {
    if (this.contributionPeriod) {
      this.invalidate(
        "contributionPeriod",
        "Standalone extra savings cannot be linked to a contribution period"
      );
    }

    if (regular > 0 || fine > 0 || additional <= 0) {
      this.invalidate(
        "paymentCategory",
        "Extra savings payments must contain additional savings only"
      );
    }
  }

  // A posted payment cannot contain reversal information.
  if (this.status === "posted") {
    if (
      this.reversedAt ||
      this.reversedBy ||
      this.reversalReason
    ) {
      this.invalidate(
        "status",
        "A posted payment cannot contain reversal information"
      );
    }
  }

  // A reversed payment must preserve reversal details.
  if (this.status === "reversed") {
    if (!this.reversedAt || !this.reversedBy) {
      this.invalidate(
        "status",
        "A reversed payment requires reversal date and user"
      );
    }

    if (!this.reversalReason?.trim()) {
      this.invalidate(
        "reversalReason",
        "A reason is required when reversing a payment"
      );
    }
  }
});

// --------------------------------------------------
// MODEL REGISTRATION
// --------------------------------------------------

module.exports =
  mongoose.models.ContributionPayment ||
  mongoose.model(
    "ContributionPayment",
    contributionPaymentSchema
  );
