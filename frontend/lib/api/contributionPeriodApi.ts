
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
// API FUNCTIONS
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
 * Backend /my endpoint supports the year filter only.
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
 * The backend derives each member's frequency from their plan.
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
