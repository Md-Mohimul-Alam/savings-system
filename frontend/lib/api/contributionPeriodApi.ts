
import api from "@/services/api";
import { assertWritable } from "@/services/demoMode";

// --------------------------------------------------
// TYPES
// --------------------------------------------------

export type ContributionFrequency =
  | "monthly"
  | "half_yearly"
  | "yearly";

export type ContributionPeriodStatus =
  | "due"
  | "partial"
  | "paid";

export type ContributionFineStatus =
  | "not_applicable"
  | "paid"
  | "partial"
  | "due";

export type ContributionPaymentCategory =
  | "regular"
  | "half_yearly_extra"
  | "yearly_extra";

export type ContributionPaymentStatus =
  | "posted"
  | "reversed";

export type ContributionPaymentMethod =
  | "cash"
  | "bank"
  | "mobile_banking"
  | "other";

export interface ContributionPeriodMember {
  _id: string;
  name?: string;
  memberCode?: string;
  phone?: string;
  email?: string;
  user?: {
    _id?: string;
    name?: string;
    email?: string;
  };
}

export interface ContributionPeriod {
  _id: string;
  member: string | ContributionPeriodMember;

  frequency: ContributionFrequency;
  periodYear: number;
  periodNumber: number;

  periodStart: string;
  periodEnd: string;
  dueDate: string;

  expectedAmount: number;
  paidAmount: number;

  fineAmount: number;
  finePaidAmount: number;

  status: ContributionPeriodStatus;
  fineStatus?: ContributionFineStatus;

  paymentDate?: string | null;
  finePaymentDate?: string | null;
  fineAppliedAt?: string | null;

  remainingAmount?: number;
  remainingFine?: number;
  totalDue?: number;
  totalPaid?: number;

  note?: string;

  dataScope?: "live" | "demo";
  createdAt?: string;
  updatedAt?: string;
}

export interface ContributionPeriodQuery {
  year?: number;
  frequency?: ContributionFrequency;
  memberId?: string;
  status?: ContributionPeriodStatus;
}

export interface GeneratePeriodsPayload {
  year: number;
}

export interface GenerationError {
  memberId: string;
  memberName: string;
  message: string;
}

export interface GeneratePeriodsResponse {
  success: boolean;
  message: string;
  year: number;
  totalMembers: number;
  generatedCount: number;
  skippedCount: number;
  errorCount: number;
  errors: GenerationError[];
}

export interface ContributionPeriodsResponse {
  success: boolean;
  count: number;
  periods: ContributionPeriod[];
}

export interface ContributionPeriodResponse {
  success: boolean;
  period: ContributionPeriod;
}

// --------------------------------------------------
// PAYMENT TYPES
// --------------------------------------------------

export interface ContributionPaymentMember {
  _id: string;
  name?: string;
  memberCode?: string;
  phone?: string;
}

export interface ContributionPaymentPeriod {
  _id: string;
  frequency: ContributionFrequency;
  periodYear: number;
  periodNumber: number;
  periodStart?: string;
  periodEnd?: string;
  expectedAmount?: number;
  paidAmount?: number;
  fineAmount?: number;
  finePaidAmount?: number;
  status?: ContributionPeriodStatus;
}

export interface ContributionPaymentUser {
  _id: string;
  name?: string;
  email?: string;
}

export interface ContributionPayment {
  _id: string;

  member: string | ContributionPaymentMember;

  // Null for standalone extra savings.
  contributionPeriod:
    | string
    | ContributionPaymentPeriod
    | null;

  paymentCategory: ContributionPaymentCategory;

  regularAmount: number;
  additionalAmount: number;
  fineAmount: number;
  totalAmount: number;

  paymentDate: string;
  paymentMethod: ContributionPaymentMethod;

  transactionReference?: string;
  note?: string;

  status: ContributionPaymentStatus;

  reversedAt?: string | null;
  reversedBy?: string | ContributionPaymentUser | null;
  reversalReason?: string;

  createdBy?: string | ContributionPaymentUser;

  dataScope?: "live" | "demo";
  createdAt?: string;
  updatedAt?: string;

  isReversed?: boolean;
}

// Regular payment is linked to a contribution period.
export interface RegularContributionPaymentPayload {
  periodId: string;
  amount: number;
  paymentCategory: "regular";
  paymentDate?: string;
  paymentMethod?: ContributionPaymentMethod;
  transactionReference?: string;
  note?: string;
}

// Standalone Half-yearly Extra or Yearly Extra.
export interface ExtraSavingsPaymentPayload {
  memberId: string;
  amount: number;
  paymentCategory:
    | "half_yearly_extra"
    | "yearly_extra";
  paymentDate?: string;
  paymentMethod?: ContributionPaymentMethod;
  transactionReference?: string;
  note?: string;
}

export type CreateContributionPaymentPayload =
  | RegularContributionPaymentPayload
  | ExtraSavingsPaymentPayload;

export interface ContributionPaymentQuery {
  memberId?: string;
  periodId?: string;
  paymentCategory?: ContributionPaymentCategory;
  status?: ContributionPaymentStatus;
}

export interface ContributionPaymentsResponse {
  success: boolean;
  count: number;
  payments: ContributionPayment[];
}

export interface ContributionPaymentResponse {
  success: boolean;
  message?: string;
  payment: ContributionPayment;
}

export interface ReverseContributionPaymentPayload {
  reason: string;
}

// --------------------------------------------------
// CONTRIBUTION PERIOD API
// --------------------------------------------------

/**
 * Get all contribution periods.
 * Admin endpoint supports year, frequency, memberId and status.
 */
export const getAllContributionPeriods = async (
  params: ContributionPeriodQuery = {}
): Promise<ContributionPeriodsResponse> => {
  const response = await api.get("/contribution-periods", {
    params,
  });

  return response.data;
};

/**
 * Get the logged-in member's contribution periods.
 */
export const getMyContributionPeriods = async (
  params: Pick<ContributionPeriodQuery, "year"> = {}
): Promise<ContributionPeriodsResponse> => {
  const response = await api.get("/contribution-periods/my", {
    params,
  });

  return response.data;
};

/**
 * Generate contribution periods for a selected year.
 */
export const generateContributionPeriods = async (
  payload: GeneratePeriodsPayload
): Promise<GeneratePeriodsResponse> => {
  assertWritable();

  const response = await api.post(
    "/contribution-periods/generate",
    payload
  );

  return response.data;
};

/**
 * Get a single contribution period by ID.
 */
export const getContributionPeriodById = async (
  id: string
): Promise<ContributionPeriodResponse> => {
  const response = await api.get(
    `/contribution-periods/${id}`
  );

  return response.data;
};

// --------------------------------------------------
// CONTRIBUTION PAYMENT API
// --------------------------------------------------

/**
 * Record a regular period-linked payment or standalone
 * Half-yearly Extra / Yearly Extra savings payment.
 *
 * The backend calculates the allocation automatically.
 */
export const createContributionPayment = async (
  payload: CreateContributionPaymentPayload
): Promise<ContributionPaymentResponse> => {
  assertWritable();

  const response = await api.post(
    "/contribution-payments",
    payload
  );

  return response.data;
};

/**
 * Get all contribution payments.
 * Admin endpoint supports member, period, category and status filters.
 */
export const getAllContributionPayments = async (
  params: ContributionPaymentQuery = {}
): Promise<ContributionPaymentsResponse> => {
  const response = await api.get(
    "/contribution-payments",
    { params }
  );

  return response.data;
};

/**
 * Get the logged-in member's payment history.
 */
export const getMyContributionPayments =
  async (): Promise<ContributionPaymentsResponse> => {
    const response = await api.get(
      "/contribution-payments/my"
    );

    return response.data;
  };

/**
 * Reverse a posted contribution payment.
 */
export const reverseContributionPayment = async (
  id: string,
  payload: ReverseContributionPaymentPayload
): Promise<ContributionPaymentResponse> => {
  assertWritable();

  const response = await api.patch(
    `/contribution-payments/${id}/reverse`,
    payload
  );

  return response.data;
};

// --------------------------------------------------
// FORMATTING HELPERS
// --------------------------------------------------

const toNumber = (value: unknown): number => {
  const number = Number(value ?? 0);

  return Number.isFinite(number) ? number : 0;
};

export const formatContributionAmount = (
  amount: number | string | null | undefined
): string => {
  return new Intl.NumberFormat("en-BD", {
    style: "currency",
    currency: "BDT",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(toNumber(amount));
};

export const formatContributionFrequency = (
  frequency: ContributionFrequency
): string => {
  const labels: Record<ContributionFrequency, string> = {
    monthly: "Monthly",
    half_yearly: "Half-Yearly",
    yearly: "Yearly",
  };

  return labels[frequency] ?? frequency;
};

export const formatContributionPeriodStatus = (
  status: ContributionPeriodStatus
): string => {
  const labels: Record<ContributionPeriodStatus, string> = {
    due: "Due",
    partial: "Partially Paid",
    paid: "Paid",
  };

  return labels[status] ?? status;
};

export const formatContributionPaymentCategory = (
  category: ContributionPaymentCategory
): string => {
  const labels: Record<ContributionPaymentCategory, string> = {
    regular: "Regular Contribution",
    half_yearly_extra: "Half-yearly Extra",
    yearly_extra: "Yearly Extra",
  };

  return labels[category] ?? category;
};

export const formatContributionPaymentStatus = (
  status: ContributionPaymentStatus
): string => {
  const labels: Record<ContributionPaymentStatus, string> = {
    posted: "Posted",
    reversed: "Reversed",
  };

  return labels[status] ?? status;
};

export const formatContributionPaymentMethod = (
  method: ContributionPaymentMethod
): string => {
  const labels: Record<ContributionPaymentMethod, string> = {
    cash: "Cash",
    bank: "Bank",
    mobile_banking: "Mobile Banking",
    other: "Other",
  };

  return labels[method] ?? method;
};

/**
 * Format the period label using the actual period dates.
 */
export const getContributionPeriodLabel = (
  period: ContributionPeriod
): string => {
  const start = new Date(period.periodStart);
  const end = new Date(period.periodEnd);

  if (
    !Number.isNaN(start.getTime()) &&
    !Number.isNaN(end.getTime())
  ) {
    const year = period.periodYear;

    if (period.frequency === "monthly") {
      return start.toLocaleDateString("en-US", {
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      });
    }

    if (period.frequency === "half_yearly") {
      const startMonth = start.toLocaleDateString("en-US", {
        month: "short",
        timeZone: "UTC",
      });

      const endMonth = end.toLocaleDateString("en-US", {
        month: "short",
        timeZone: "UTC",
      });

      return `${startMonth} – ${endMonth} ${year}`;
    }

    if (period.frequency === "yearly") {
      return String(year);
    }
  }

  if (period.frequency === "monthly") {
    const month = new Date(
      Date.UTC(period.periodYear, period.periodNumber - 1, 1)
    );

    return month.toLocaleDateString("en-US", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });
  }

  if (period.frequency === "half_yearly") {
    return period.periodNumber === 1
      ? `Jan – Jun ${period.periodYear}`
      : `Jul – Dec ${period.periodYear}`;
  }

  return String(period.periodYear);
};

/**
 * Remaining regular contribution amount.
 */
export const getContributionRemainingAmount = (
  period: ContributionPeriod
): number => {
  if (period.remainingAmount !== undefined) {
    return Math.max(0, toNumber(period.remainingAmount));
  }

  return Math.max(
    0,
    toNumber(period.expectedAmount) -
      toNumber(period.paidAmount)
  );
};

/**
 * Remaining fine amount.
 */
export const getContributionRemainingFine = (
  period: ContributionPeriod
): number => {
  if (period.remainingFine !== undefined) {
    return Math.max(0, toNumber(period.remainingFine));
  }

  return Math.max(
    0,
    toNumber(period.fineAmount) -
      toNumber(period.finePaidAmount)
  );
};

/**
 * Total outstanding = remaining contribution + remaining fine.
 */
export const getContributionTotalOutstanding = (
  period: ContributionPeriod
): number => {
  if (period.totalDue !== undefined) {
    return Math.max(0, toNumber(period.totalDue));
  }

  return (
    getContributionRemainingAmount(period) +
    getContributionRemainingFine(period)
  );
};
