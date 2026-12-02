
import api from "./api";
import { assertWritable } from "./demoMode";

export type ContributionFrequency =
  | "monthly"
  | "half_yearly"
  | "yearly";

export type ContributionPeriodStatus =
  | "due"
  | "partial"
  | "paid";

export interface ContributionPeriodGenerationError {
  memberId: string;
  memberName?: string;
  message: string;
}

export interface GenerateContributionPeriodsInput {
  year: number;
}

export interface GenerateContributionPeriodsResponse {
  success: boolean;
  message: string;
  year: number;
  totalMembers: number;
  generatedCount: number;
  skippedCount: number;
  errorCount: number;
  errors: ContributionPeriodGenerationError[];
}

export interface ContributionPeriodMember {
  _id: string;
  name?: string;
  memberCode?: string;
  user?: {
    name?: string;
    email?: string;
  } | null;
}

export interface ContributionPeriod {
  _id: string;
  member: ContributionPeriodMember | string;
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
  fineAppliedAt?: string | null;
  status: ContributionPeriodStatus;
  paymentDate?: string | null;
  finePaymentDate?: string | null;
  note?: string;
  dataScope: "live" | "demo";
  remainingAmount?: number;
  remainingFine?: number;
  totalDue?: number;
  totalPaid?: number;
  fineStatus?: string;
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

export interface ContributionPeriodFilters {
  year?: number;
  frequency?: ContributionFrequency;
  status?: ContributionPeriodStatus;
  memberId?: string;
}

const BASE_URL = "/contribution-periods";

export const generateContributionPeriods = async (
  data: GenerateContributionPeriodsInput
): Promise<GenerateContributionPeriodsResponse> => {
  assertWritable();

  const response = await api.post(
    `${BASE_URL}/generate`,
    data
  );

  return response.data as GenerateContributionPeriodsResponse;
};

export const getAllContributionPeriods = async (
  params?: ContributionPeriodFilters
): Promise<ContributionPeriodsResponse> => {
  const response = await api.get(BASE_URL, { params });

  return response.data as ContributionPeriodsResponse;
};

export const getMyContributionPeriods = async (
  params?: Pick<ContributionPeriodFilters, "year">
): Promise<ContributionPeriodsResponse> => {
  const response = await api.get(`${BASE_URL}/my`, { params });

  return response.data as ContributionPeriodsResponse;
};

export const getContributionPeriodById = async (
  id: string
): Promise<ContributionPeriodResponse> => {
  const response = await api.get(
    `${BASE_URL}/${encodeURIComponent(id)}`
  );

  return response.data as ContributionPeriodResponse;
};

// --------------------------------------------------
// FORMATTING HELPERS
// --------------------------------------------------

export const formatContributionFrequency = (
  frequency: ContributionFrequency
): string => {
  const labels: Record<ContributionFrequency, string> = {
    monthly: "Monthly",
    half_yearly: "Half-yearly",
    yearly: "Yearly",
  };

  return labels[frequency];
};

export const formatContributionPeriodStatus = (
  status: ContributionPeriodStatus
): string => {
  const labels: Record<ContributionPeriodStatus, string> = {
    due: "Due",
    partial: "Partially paid",
    paid: "Paid",
  };

  return labels[status];
};

export const formatContributionMoney = (
  amount: number
): string => {
  return `৳${Number(amount || 0).toLocaleString("en-BD", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
};

export const formatContributionPeriodLabel = (
  period: Pick<
    ContributionPeriod,
    "frequency" | "periodYear" | "periodNumber"
  >
): string => {
  if (period.frequency === "monthly") {
    const month = new Date(
      Date.UTC(period.periodYear, period.periodNumber - 1, 1)
    ).toLocaleString("en-US", {
      month: "long",
      timeZone: "UTC",
    });

    return `${month} ${period.periodYear}`;
  }

  if (period.frequency === "half_yearly") {
    return `${period.periodNumber === 1 ? "First" : "Second"} Half ${period.periodYear}`;
  }

  return `Year ${period.periodYear}`;
};

export const getContributionPeriodRemaining = (
  period: Pick<ContributionPeriod, "expectedAmount" | "paidAmount">
): number => {
  return Math.max(
    0,
    Math.round(
      (period.expectedAmount - period.paidAmount) * 100
    ) / 100
  );
};

export const getContributionPeriodFineRemaining = (
  period: Pick<ContributionPeriod, "fineAmount" | "finePaidAmount">
): number => {
  return Math.max(
    0,
    Math.round(
      (period.fineAmount - period.finePaidAmount) * 100
    ) / 100
  );
};

export const getContributionPeriodOutstanding = (
  period: Pick<
    ContributionPeriod,
    | "expectedAmount"
    | "paidAmount"
    | "fineAmount"
    | "finePaidAmount"
  >
): number => {
  return (
    getContributionPeriodRemaining(period) +
    getContributionPeriodFineRemaining(period)
  );
};
