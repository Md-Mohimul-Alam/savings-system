
import api from "./api";
import { assertWritable } from "./demoMode";

// --------------------------------------------------
// TYPES
// --------------------------------------------------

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

export interface ContributionPaymentMember {
  _id: string;
  name?: string;
  memberCode?: string;
  phone?: string;
}

export interface ContributionPaymentPeriod {
  _id: string;
  frequency?: "monthly" | "half_yearly" | "yearly";
  periodYear?: number;
  periodNumber?: number;
  periodStart?: string;
  periodEnd?: string;
  expectedAmount?: number;
}

export interface ContributionPaymentUser {
  _id: string;
  name?: string;
  email?: string;
}

export interface ContributionPayment {
  _id: string;

  member: ContributionPaymentMember | string;

  contributionPeriod?: ContributionPaymentPeriod | string | null;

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

  createdBy?: ContributionPaymentUser | string;

  reversedAt?: string | null;
  reversedBy?: ContributionPaymentUser | string | null;
  reversalReason?: string;

  dataScope: "live" | "demo";

  createdAt?: string;
  updatedAt?: string;
}

// --------------------------------------------------
// REQUEST TYPES
// --------------------------------------------------

export interface RegularContributionPaymentInput {
  periodId: string;
  amount: number;
  paymentCategory?: "regular";

  paymentDate?: string;
  paymentMethod?: ContributionPaymentMethod;
  transactionReference?: string;
  note?: string;
}

export interface HalfYearlyExtraPaymentInput {
  memberId: string;
  amount: number;
  paymentCategory: "half_yearly_extra";

  paymentDate?: string;
  paymentMethod?: ContributionPaymentMethod;
  transactionReference?: string;
  note?: string;
}

export interface YearlyExtraPaymentInput {
  memberId: string;
  amount: number;
  paymentCategory: "yearly_extra";

  paymentDate?: string;
  paymentMethod?: ContributionPaymentMethod;
  transactionReference?: string;
  note?: string;
}

export type CreateContributionPaymentInput =
  | RegularContributionPaymentInput
  | HalfYearlyExtraPaymentInput
  | YearlyExtraPaymentInput;

export interface ContributionPaymentFilters {
  memberId?: string;
  periodId?: string;
  paymentCategory?: ContributionPaymentCategory;
  status?: ContributionPaymentStatus;
}

export interface ReverseContributionPaymentInput {
  reason: string;
}

// --------------------------------------------------
// RESPONSE TYPES
// --------------------------------------------------

export interface ContributionPaymentsResponse {
  success: boolean;
  count: number;
  payments: ContributionPayment[];
}

export interface ContributionPaymentResponse {
  success: boolean;
  message: string;
  payment: ContributionPayment;
}

// --------------------------------------------------
// API BASE URL
// --------------------------------------------------

const BASE_URL = "/contribution-payments";

// --------------------------------------------------
// CREATE CONTRIBUTION PAYMENT
// --------------------------------------------------

export const createContributionPayment = async (
  data: CreateContributionPaymentInput
): Promise<ContributionPaymentResponse> => {
  assertWritable();

  const response = await api.post(BASE_URL, data);

  return response.data as ContributionPaymentResponse;
};

// --------------------------------------------------
// GET ALL CONTRIBUTION PAYMENTS
// Admin only.
// --------------------------------------------------

export const getAllContributionPayments = async (
  params?: ContributionPaymentFilters
): Promise<ContributionPaymentsResponse> => {
  const response = await api.get(BASE_URL, { params });

  return response.data as ContributionPaymentsResponse;
};

// --------------------------------------------------
// GET MY CONTRIBUTION PAYMENTS
// Member only.
// --------------------------------------------------

export const getMyContributionPayments =
  async (): Promise<ContributionPaymentsResponse> => {
    const response = await api.get(`${BASE_URL}/my`);

    return response.data as ContributionPaymentsResponse;
  };

// --------------------------------------------------
// REVERSE CONTRIBUTION PAYMENT
// Admin only.
// --------------------------------------------------

export const reverseContributionPayment = async (
  id: string,
  data: ReverseContributionPaymentInput
): Promise<ContributionPaymentResponse> => {
  assertWritable();

  const response = await api.patch(
    `${BASE_URL}/${encodeURIComponent(id)}/reverse`,
    data
  );

  return response.data as ContributionPaymentResponse;
};

// --------------------------------------------------
// FORMATTING HELPERS
// --------------------------------------------------

export const formatContributionPaymentCategory = (
  category: ContributionPaymentCategory
): string => {
  const labels: Record<ContributionPaymentCategory, string> = {
    regular: "Regular Contribution",
    half_yearly_extra: "Half-yearly Extra",
    yearly_extra: "Yearly Extra",
  };

  return labels[category];
};

export const formatContributionPaymentStatus = (
  status: ContributionPaymentStatus
): string => {
  const labels: Record<ContributionPaymentStatus, string> = {
    posted: "Posted",
    reversed: "Reversed",
  };

  return labels[status];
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

  return labels[method];
};

export const formatContributionPaymentMoney = (
  amount: number
): string => {
  return `৳${Number(amount || 0).toLocaleString("en-BD", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
};
