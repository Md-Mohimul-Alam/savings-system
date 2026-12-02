
const mongoose = require("mongoose");

const memberSchema = new mongoose.Schema(
  {
    // Unregistered members have no user field.
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: undefined,
    },

    // Name can exist independently of a login account.
    name: {
      type: String,
      trim: true,
      default: "",
    },

    memberCode: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },

    phone: {
      type: String,
      trim: true,
      default: "",
    },

    address: {
      type: String,
      trim: true,
      default: "",
    },

    // Monthly base contribution.
    // This remains the base rate for all contribution frequencies.
    monthlyContribution: {
      type: Number,
      default: 1000,
      min: 0,
      validate: {
        validator(value) {
          return (
            Number.isFinite(value) &&
            Number.isSafeInteger(Math.round(value * 100)) &&
            Math.abs(value * 100 - Math.round(value * 100)) <= 0.000001
          );
        },
        message: "Monthly contribution must have at most 2 decimal places",
      },
    },

    // Individual contribution frequency.
    // Existing members automatically remain monthly.
    contributionFrequency: {
      type: String,
      enum: ["monthly", "half_yearly", "yearly"],
      default: "monthly",
      required: true,
    },

    // Date from which the current contribution plan applies.
    // Existing monthly contribution records are not modified.
    contributionPlanEffectiveFrom: {
      type: Date,
      default: Date.now,
    },

    // A scheduled plan change.
    // The current plan remains active until the effective date.
    pendingContributionFrequency: {
      type: String,
      enum: ["monthly", "half_yearly", "yearly", null],
      default: null,
    },

    pendingContributionEffectiveFrom: {
      type: Date,
      default: null,
    },

    joinDate: {
      type: Date,
      default: Date.now,
    },

    membershipStatus: {
      type: String,
      enum: ["active", "inactive", "exited"],
      default: "active",
    },

    // Personal savings only.
    // Includes historical savings after migration.
    // Excludes fines, loans, and loan repayments.
    totalContribution: {
      type: Number,
      default: 0,
      min: 0,
    },

    // Informational subset of totalContribution.
    // Never add this again when calculating total savings.
    openingContribution: {
      type: Number,
      default: 0,
      min: 0,
    },

    openingBalanceDate: {
      type: Date,
      default: null,
    },

    ownershipPercentage: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },

    nidNumber: {
      type: String,
      trim: true,
      default: "",
    },

    passportNumber: {
      type: String,
      trim: true,
      uppercase: true,
      default: "",
    },

    dataScope: {
      type: String,
      enum: ["live", "demo"],
      default: "live",
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

// Only linked accounts participate in this unique index.
// Multiple unregistered member profiles are allowed.
memberSchema.index(
  { user: 1 },
  {
    unique: true,
    partialFilterExpression: {
      user: { $type: "objectId" },
    },
  }
);

memberSchema.index({
  dataScope: 1,
  membershipStatus: 1,
});

memberSchema.index({
  dataScope: 1,
  contributionFrequency: 1,
});

memberSchema.pre("validate", function () {
  if (!this.user && !this.name?.trim()) {
    this.invalidate(
      "name",
      "Name is required for a member without a login account"
    );
  }

  // A pending frequency and its effective date must be supplied together.
  if (
    Boolean(this.pendingContributionFrequency) !==
    Boolean(this.pendingContributionEffectiveFrom)
  ) {
    this.invalidate(
      "pendingContributionEffectiveFrom",
      "A pending contribution frequency requires an effective date"
    );
  }

  if (
    this.pendingContributionEffectiveFrom &&
    this.contributionPlanEffectiveFrom &&
    this.pendingContributionEffectiveFrom <=
      this.contributionPlanEffectiveFrom
  ) {
    this.invalidate(
      "pendingContributionEffectiveFrom",
      "The pending plan date must be after the current plan effective date"
    );
  }
});

module.exports = mongoose.model("Member", memberSchema);
