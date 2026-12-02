
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";

import {
  addContribution,
  getContributions,
  updateContribution,
} from "@/services/contributionApi";

import { getMembers } from "@/services/memberApi";
import { useDemoMode } from "@/hooks/useDemoMode";

import {
  createContributionPayment,
  getAllContributionPayments,
  reverseContributionPayment,
  formatContributionPaymentMethod,
  formatContributionPaymentMoney,
  formatContributionPaymentStatus,
} from "@/services/contributionPaymentApi";

import type {
  ContributionPayment,
  ContributionPaymentCategory,
  ContributionPaymentMethod,
} from "@/services/contributionPaymentApi";

// --------------------------------------------------
// TYPES
// --------------------------------------------------

interface Member {
  _id: string;
  name?: string;
  memberCode: string;
  monthlyContribution: number;
  user?: {
    name?: string;
    email?: string;
  } | null;
}

interface Contribution {
  _id: string;
  member: Member | string | null;
  month: number;
  year: number;
  expectedAmount: number;
  paidAmount: number;
  fineAmount?: number;
  finePaidAmount?: number;
  status: "due" | "partial" | "paid";
  paymentDate?: string | null;
  finePaymentDate?: string | null;
  note?: string;
}

type Tab =
  | "monthly"
  | "half_yearly_extra"
  | "yearly_extra";

type HistoryFilters = {
  month: string;
  year: string;
  status: string;
  fine: string;
  search: string;
};

// --------------------------------------------------
// CONSTANTS
// --------------------------------------------------

const months = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const inputClass =
  "w-full rounded-lg border border-gray-300 bg-white px-3 py-2 disabled:bg-gray-100";

const cellClass = "px-4 py-3 align-top";

const emptyFilters: HistoryFilters = {
  month: "",
  year: "",
  status: "",
  fine: "",
  search: "",
};

const paymentMethods: {
  value: ContributionPaymentMethod;
  label: string;
}[] = [
  { value: "cash", label: "Cash" },
  { value: "bank", label: "Bank" },
  { value: "mobile_banking", label: "Mobile Banking" },
  { value: "other", label: "Other" },
];

// --------------------------------------------------
// HELPERS
// --------------------------------------------------

const money = (value: number) =>
  `৳${Number(value || 0).toLocaleString("en-BD", {
    maximumFractionDigits: 2,
  })}`;

const paisa = (value: number) => Math.round(value * 100);

const memberName = (
  member?: Member | null
) =>
  member?.name ||
  member?.user?.name ||
  member?.memberCode ||
  "Unknown member";

const memberIdOf = (item: Contribution) =>
  typeof item.member === "string"
    ? item.member
    : item.member?._id || "";

const validMoney = (value: string) => {
  const amount = Number(value);

  return (
    value.trim() !== "" &&
    Number.isFinite(amount) &&
    amount >= 0 &&
    Number.isSafeInteger(paisa(amount)) &&
    Math.abs(amount * 100 - paisa(amount)) < 0.000001
  );
};

const errorMessage = (
  error: unknown,
  fallback: string
) => {
  const item = error as {
    response?: {
      data?: {
        message?: string;
      };
    };
    message?: string;
  };

  return (
    item?.response?.data?.message ||
    item?.message ||
    fallback
  );
};

const displayDate = (
  value?: string | null
) => {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  return date.toLocaleString("en-GB", {
    timeZone: "Asia/Dhaka",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const getDhakaDateTimeLocal = () => {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());

  const get = (type: string) =>
    parts.find((part) => part.type === type)?.value || "";

  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
};

const filterHistory = (
  records: Contribution[],
  members: Member[],
  filters: HistoryFilters
) => {
  const search = filters.search.trim().toLocaleLowerCase();

  return records.filter((item) => {
    const member =
      typeof item.member === "object"
        ? item.member
        : members.find((m) => m._id === item.member);

    const fineKnown =
      typeof item.fineAmount === "number" &&
      typeof item.finePaidAmount === "number";

    const fineDue = fineKnown
      ? paisa(item.fineAmount!) -
        paisa(item.finePaidAmount!)
      : null;

    const savingsDue =
      paisa(item.expectedAmount) -
      paisa(item.paidAmount);

    if (
      filters.month &&
      item.month !== Number(filters.month)
    ) {
      return false;
    }

    if (
      filters.year &&
      item.year !== Number(filters.year)
    ) {
      return false;
    }

    if (filters.status === "outstanding") {
      if (
        !(
          savingsDue > 0 ||
          (fineDue !== null && fineDue > 0)
        )
      ) {
        return false;
      }
    } else if (filters.status === "settled") {
      if (
        !(
          savingsDue <= 0 &&
          fineDue !== null &&
          fineDue <= 0
        )
      ) {
        return false;
      }
    } else if (
      filters.status &&
      item.status !== filters.status
    ) {
      return false;
    }

    if (
      filters.fine === "due" &&
      !(fineDue !== null && fineDue > 0)
    ) {
      return false;
    }

    if (
      filters.fine === "paid" &&
      !(fineKnown &&
        item.fineAmount! > 0 &&
        fineDue! <= 0)
    ) {
      return false;
    }

    if (
      filters.fine === "none" &&
      !(fineKnown && item.fineAmount === 0)
    ) {
      return false;
    }

    if (
      search &&
      !`${memberName(member)} ${
        member?.user?.name || ""
      } ${member?.memberCode || ""}`
        .toLocaleLowerCase()
        .includes(search)
    ) {
      return false;
    }

    return true;
  });
};

// --------------------------------------------------
// PAGE
// --------------------------------------------------

export default function ContributionsPage() {
  const isDemo = useDemoMode();

  const busy = useRef(false);

  // ------------------------------------------------
  // TAB
  // ------------------------------------------------

  const [activeTab, setActiveTab] =
    useState<Tab>("monthly");

  // ------------------------------------------------
  // MONTHLY CONTRIBUTION STATE
  // ------------------------------------------------

  const [filters, setFilters] =
    useState<HistoryFilters>(emptyFilters);

  const [members, setMembers] =
    useState<Member[]>([]);

  const [records, setRecords] =
    useState<Contribution[]>([]);

  const [editing, setEditing] =
    useState<Contribution | null>(null);

  const [memberId, setMemberId] = useState("");

  const [month, setMonth] = useState(1);

  const [year, setYear] = useState(2026);

  const [paid, setPaid] = useState("1000");

  const [finePaid, setFinePaid] = useState("0");

  const [receipt, setReceipt] = useState("");

  const [note, setNote] = useState("");

  // ------------------------------------------------
  // EXTRA CONTRIBUTION STATE
  // ------------------------------------------------

  const [extraPayments, setExtraPayments] =
    useState<ContributionPayment[]>([]);

  const [extraMemberId, setExtraMemberId] =
    useState("");

  const [extraAmount, setExtraAmount] =
    useState("");

  const [extraDate, setExtraDate] =
    useState("");

  const [extraMethod, setExtraMethod] =
    useState<ContributionPaymentMethod>("cash");

  const [extraReference, setExtraReference] =
    useState("");

  const [extraNote, setExtraNote] =
    useState("");

  const [quickExtraCategory, setQuickExtraCategory] =
    useState<ContributionPaymentCategory>(
      "half_yearly_extra"
    );

  const [reversingId, setReversingId] =
    useState<string | null>(null);

  // ------------------------------------------------
  // COMMON STATE
  // ------------------------------------------------

  const [loading, setLoading] = useState(true);

  const [ready, setReady] = useState(false);

  const [submitting, setSubmitting] =
    useState(false);

  const [error, setError] = useState("");

  const [success, setSuccess] = useState("");

  // ------------------------------------------------
  // LOAD DATA
  // ------------------------------------------------

  const loadData = useCallback(async () => {
    setLoading(true);
    setReady(false);

    try {
      const [
        memberData,
        contributionData,
        paymentData,
      ] = await Promise.all([
        getMembers(),
        getContributions(),
        getAllContributionPayments(),
      ]);

      if (
        !Array.isArray(memberData.members) ||
        !Array.isArray(
          contributionData.contributions
        ) ||
        !Array.isArray(paymentData.payments)
      ) {
        throw new Error(
          "Unexpected response while loading contributions"
        );
      }

      setMembers(memberData.members);

      setRecords(
        contributionData.contributions
      );

      setExtraPayments(
        paymentData.payments.filter(
          (payment) =>
            payment.paymentCategory ===
              "half_yearly_extra" ||
            payment.paymentCategory ===
              "yearly_extra"
        )
      );

      setReady(true);
    } catch (err) {
      setError(
        errorMessage(
          err,
          "Failed to load contributions"
        )
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const parts = new Intl.DateTimeFormat(
      "en-GB",
      {
        timeZone: "Asia/Dhaka",
        month: "numeric",
        year: "numeric",
      }
    ).formatToParts(new Date());

    setMonth(
      Number(
        parts.find(
          (part) => part.type === "month"
        )?.value || 1
      )
    );

    setYear(
      Number(
        parts.find(
          (part) => part.type === "year"
        )?.value || 2026
      )
    );

    setExtraDate(getDhakaDateTimeLocal());

    void loadData();
  }, [loadData]);

  // ------------------------------------------------
  // MONTHLY CONTRIBUTION CALCULATIONS
  // ------------------------------------------------

  const selected = members.find(
    (member) => member._id === memberId
  );

  const expected =
    editing?.expectedAmount ??
    selected?.monthlyContribution ??
    1000;

  const oldPaid = editing?.paidAmount ?? 0;

  const oldFinePaid =
    editing?.finePaidAmount ?? 0;

  const savingsDelta =
    paisa(Number(paid)) - paisa(oldPaid);

  const fineDelta =
    paisa(Number(finePaid)) -
    paisa(oldFinePaid);

  const increases =
    savingsDelta > 0 || fineDelta > 0;

  const changesMoney =
    savingsDelta !== 0 || fineDelta !== 0;

  const disabled =
    Boolean(isDemo) ||
    submitting ||
    loading ||
    !ready;

  const duplicate =
    !editing &&
    records.find(
      (item) =>
        memberIdOf(item) === memberId &&
        item.month === month &&
        item.year === year
    );

  // ------------------------------------------------
  // MONTHLY FORM HANDLERS
  // ------------------------------------------------

  const resetForm = () => {
    setEditing(null);
    setMemberId("");
    setPaid("1000");
    setFinePaid("0");
    setReceipt("");
    setNote("");
  };

  const editRecord = (item: Contribution) => {
    if (disabled) return;

    setActiveTab("monthly");

    setEditing(item);

    setMemberId(memberIdOf(item));

    setMonth(item.month);

    setYear(item.year);

    setPaid(String(item.paidAmount));

    setFinePaid(
      String(item.finePaidAmount ?? 0)
    );

    setReceipt("");

    setNote(item.note || "");

    setError("");

    setSuccess("");

    document
      .getElementById("contribution-form")
      ?.scrollIntoView({
        behavior: "smooth",
      });
  };

  const handleSubmit = async (
    event: FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    if (busy.current || disabled) return;

    setError("");
    setSuccess("");

    if (!memberId) {
      return setError("Select a member.");
    }

    if (
      !Number.isInteger(month) ||
      month < 1 ||
      month > 12 ||
      !Number.isInteger(year) ||
      year < 2026 ||
      year > 9999
    ) {
      return setError(
        "Choose a valid month and year from 2026 onward."
      );
    }

    if (duplicate) {
      return setError(
        "This month already exists. Use Edit on that record."
      );
    }

    if (
      !validMoney(paid) ||
      !validMoney(finePaid)
    ) {
      return setError(
        "Enter non-negative amounts with at most two decimal places."
      );
    }

    if (
      paisa(Number(paid)) > paisa(expected)
    ) {
      return setError(
        "Savings cannot exceed this month's expected amount. Record other months separately."
      );
    }

    if (Number(finePaid) > 50) {
      return setError(
        "The collected fine cannot exceed ৳50 for one month."
      );
    }

    let paymentDate: string | undefined;

    if (
      increases ||
      (editing && !changesMoney && receipt)
    ) {
      if (
        editing &&
        !changesMoney &&
        !note.trim()
      ) {
        return setError(
          "Explain the payment date correction in Note."
        );
      }

      if (
        !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(
          receipt
        )
      ) {
        return setError(
          "Enter the actual receipt date and time in Bangladesh time."
        );
      }

      const date = new Date(
        `${receipt}:00+06:00`
      );

      if (
        Number.isNaN(date.getTime()) ||
        date.getTime() > Date.now()
      ) {
        return setError(
          "Receipt date must be valid and cannot be in the future."
        );
      }

      paymentDate = date.toISOString();
    }

    busy.current = true;
    setSubmitting(true);

    let saved = false;

    try {
      const payload = {
        paidAmount: Number(paid),
        finePaidAmount: Number(finePaid),
        note,
        ...(paymentDate
          ? { paymentDate }
          : {}),
      };

      if (editing) {
        await updateContribution(
          editing._id,
          payload
        );
      } else {
        await addContribution({
          memberId,
          month,
          year,
          ...payload,
        });
      }

      saved = true;

      resetForm();

      setSuccess(
        "Contribution saved. Savings and fines were recorded separately."
      );

      await loadData();
    } catch (err) {
      setError(
        errorMessage(
          err,
          "Failed to save contribution"
        )
      );

      await loadData();
    } finally {
      if (!saved) resetForm();

      setSubmitting(false);

      busy.current = false;
    }
  };

  // ------------------------------------------------
  // EXTRA CONTRIBUTION HELPERS
  // ------------------------------------------------

  const extraCategory: ContributionPaymentCategory =
    activeTab === "half_yearly_extra"
      ? "half_yearly_extra"
      : "yearly_extra";

  const isExtraTab =
    activeTab === "half_yearly_extra" ||
    activeTab === "yearly_extra";

  const filteredExtraPayments =
    extraPayments.filter(
      (payment) =>
        payment.paymentCategory ===
        extraCategory
    );

  const resetExtraForm = () => {
    setExtraMemberId("");
    setExtraAmount("");
    setExtraDate(getDhakaDateTimeLocal());
    setExtraMethod("cash");
    setExtraReference("");
    setExtraNote("");
  };

  const handleExtraSubmit = async (
    event: FormEvent<HTMLFormElement>,
    category: ContributionPaymentCategory = extraCategory
  ) => {
    event.preventDefault();

    if (busy.current || disabled) return;

    setError("");
    setSuccess("");

    if (!extraMemberId) {
      return setError("Select a member.");
    }

    if (
      !validMoney(extraAmount) ||
      Number(extraAmount) <= 0
    ) {
      return setError(
        "Enter a valid amount greater than zero."
      );
    }

    if (
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(
        extraDate
      )
    ) {
      return setError(
        "Enter the actual payment date and time."
      );
    }

    const date = new Date(
      `${extraDate}:00+06:00`
    );

    if (
      Number.isNaN(date.getTime()) ||
      date.getTime() > Date.now()
    ) {
      return setError(
        "Payment date must be valid and cannot be in the future."
      );
    }

    busy.current = true;
    setSubmitting(true);

    try {
      const commonPayload = {
        memberId: extraMemberId,
        amount: Number(extraAmount),
        paymentDate: date.toISOString(),
        paymentMethod: extraMethod,
        transactionReference: extraReference.trim(),
        note: extraNote.trim(),
      };

      // Keep the category explicit so TypeScript
      // can correctly resolve the API input union.
      if (category === "half_yearly_extra") {
        await createContributionPayment({
          ...commonPayload,
          paymentCategory: "half_yearly_extra",
        });
      } else if (category === "yearly_extra") {
        await createContributionPayment({
          ...commonPayload,
          paymentCategory: "yearly_extra",
        });
      } else {
        throw new Error(
          "Invalid additional savings category."
        );
      }

      resetExtraForm();

      setSuccess(
        "Additional savings saved successfully. Member savings have been updated."
      );

      await loadData();
    } catch (err) {
      setError(
        errorMessage(
          err,
          "Failed to save additional contribution"
        )
      );

      await loadData();
    } finally {
      setSubmitting(false);
      busy.current = false;
    }
  };

  const handleReverseExtraPayment = async (
    payment: ContributionPayment
  ) => {
    if (disabled || busy.current) return;

    if (payment.status !== "posted") {
      return;
    }

    const reason = window.prompt(
      `Enter the reason for reversing this payment of ${formatContributionPaymentMoney(
        payment.totalAmount
      )}:`
    );

    if (reason === null) return;

    if (!reason.trim()) {
      setError(
        "A reversal reason is required."
      );
      return;
    }

    const confirmed = window.confirm(
      "Are you sure you want to reverse this payment? The member's savings balance will be reduced."
    );

    if (!confirmed) return;

    setError("");
    setSuccess("");

    busy.current = true;
    setSubmitting(true);
    setReversingId(payment._id);

    try {
      await reverseContributionPayment(
        payment._id,
        {
          reason: reason.trim(),
        }
      );

      setSuccess(
        "Extra contribution reversed successfully."
      );

      await loadData();
    } catch (err) {
      setError(
        errorMessage(
          err,
          "Failed to reverse payment"
        )
      );

      await loadData();
    } finally {
      setSubmitting(false);
      setReversingId(null);
      busy.current = false;
    }
  };

  // ------------------------------------------------
  // HISTORY FILTERS
  // ------------------------------------------------

  const filteredRecords = filterHistory(
    records,
    members,
    filters
  );

  const filterYears = [
    ...new Set(
      records.map((item) => item.year)
    ),
  ].sort((a, b) => b - a);

  const hasFilters = Object.values(
    filters
  ).some((value) => value !== "");

  const setFilter = (
    key: keyof HistoryFilters,
    value: string
  ) =>
    setFilters((current) => ({
      ...current,
      [key]: value,
    }));

  // ------------------------------------------------
  // EXTRA HISTORY MEMBER LOOKUP
  // ------------------------------------------------

  const getExtraMember = (
    payment: ContributionPayment
  ) => {
    if (
      typeof payment.member === "object" &&
      payment.member !== null
    ) {
      return payment.member;
    }

    return members.find(
      (member) =>
        member._id === payment.member
    );
  };

  // ------------------------------------------------
  // RENDER
  // ------------------------------------------------

  return (
    <div className="space-y-6">

      {/* PAGE HEADER */}

      <div>
        <h1 className="text-3xl font-bold text-gray-900">
          Contributions
        </h1>

        <p className="mt-2 text-gray-500">
          Manage monthly savings, additional savings,
          fines, and payment history.
        </p>
      </div>

      {/* DEMO MODE */}

      {isDemo && (
        <p className="rounded-lg bg-amber-50 p-4 text-amber-800">
          Demo Mode — read only.
        </p>
      )}

      {/* ERROR */}

      {error && (
        <p
          role="alert"
          className="rounded-lg bg-red-50 p-4 text-red-700"
        >
          {error}
        </p>
      )}

      {/* SUCCESS */}

      {success && (
        <p
          role="status"
          className="rounded-lg bg-green-50 p-4 text-green-700"
        >
          {success}
        </p>
      )}

      {/* REFRESH */}

      <button
        type="button"
        disabled={loading || submitting}
        onClick={() => {
          resetForm();
          resetExtraForm();
          setError("");
          setSuccess("");
          void loadData();
        }}
        className="rounded-lg border px-4 py-2 disabled:opacity-50"
      >
        {loading ? "Loading…" : "Refresh records"}
      </button>

      {/* TABS */}

      <div className="flex flex-wrap gap-2 border-b pb-3">

        <button
          type="button"
          onClick={() => {
            setActiveTab("monthly");
            setError("");
            setSuccess("");
          }}
          className={`rounded-lg px-5 py-3 text-sm font-semibold transition ${
            activeTab === "monthly"
              ? "bg-black text-white"
              : "border bg-white text-gray-700 hover:bg-gray-50"
          }`}
        >
          Monthly Contributions
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab("half_yearly_extra");
            setError("");
            setSuccess("");
            resetExtraForm();
          }}
          className={`rounded-lg px-5 py-3 text-sm font-semibold transition ${
            activeTab === "half_yearly_extra"
              ? "bg-black text-white"
              : "border bg-white text-gray-700 hover:bg-gray-50"
          }`}
        >
          Half-yearly Extra
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab("yearly_extra");
            setError("");
            setSuccess("");
            resetExtraForm();
          }}
          className={`rounded-lg px-5 py-3 text-sm font-semibold transition ${
            activeTab === "yearly_extra"
              ? "bg-black text-white"
              : "border bg-white text-gray-700 hover:bg-gray-50"
          }`}
        >
          Yearly Extra
        </button>

      </div>

      {/* ==================================================
          MONTHLY CONTRIBUTIONS TAB
      ================================================== */}

      {activeTab === "monthly" && (
        <>

          {/* MONTHLY FORM */}

          <form
            id="contribution-form"
            onSubmit={handleSubmit}
            className="rounded-xl border bg-white p-6"
          >
            <h2 className="mb-2 text-xl font-semibold">
              {editing
                ? "Edit contribution"
                : "Add contribution"}
            </h2>

            <p className="mb-5 text-sm text-gray-600">
              Enter cumulative totals for one contribution
              month. If ৳500 was paid and another ৳500
              arrives, enter ৳1,000. Split catch-up payments
              across the months they settle.
            </p>

            <fieldset
              disabled={disabled}
              className="grid gap-4 md:grid-cols-2 xl:grid-cols-3"
            >

              {/* MEMBER */}

              <label className="space-y-2 text-sm font-medium">
                <span>Member</span>

                <select
                  required
                  disabled={Boolean(editing)}
                  value={memberId}
                  className={inputClass}
                  onChange={(event) => {
                    setMemberId(event.target.value);

                    setPaid(
                      String(
                        members.find(
                          (item) =>
                            item._id ===
                            event.target.value
                        )?.monthlyContribution ??
                          1000
                      )
                    );

                    setFinePaid("0");
                    setReceipt("");
                    setNote("");
                  }}
                >
                  <option value="">
                    Select member
                  </option>

                  {members.map((member) => (
                    <option
                      key={member._id}
                      value={member._id}
                    >
                      {memberName(member)} —{" "}
                      {member.memberCode}
                    </option>
                  ))}
                </select>
              </label>

              {/* MONTH */}

              <label className="space-y-2 text-sm font-medium">
                <span>Contribution month</span>

                <select
                  value={month}
                  disabled={Boolean(editing)}
                  className={inputClass}
                  onChange={(event) =>
                    setMonth(
                      Number(event.target.value)
                    )
                  }
                >
                  {months.map((name, index) => (
                    <option
                      key={name}
                      value={index + 1}
                    >
                      {name}
                    </option>
                  ))}
                </select>
              </label>

              {/* YEAR */}

              <label className="space-y-2 text-sm font-medium">
                <span>Year</span>

                <input
                  required
                  type="number"
                  min="2026"
                  max="9999"
                  step="1"
                  value={year}
                  disabled={Boolean(editing)}
                  onChange={(event) =>
                    setYear(
                      Number(event.target.value)
                    )
                  }
                  className={inputClass}
                />
              </label>

              {/* SAVINGS */}

              <label className="space-y-2 text-sm font-medium">
                <span>
                  Savings paid total (expected{" "}
                  {money(expected)})
                </span>

                <input
                  required
                  type="number"
                  min="0"
                  max={expected}
                  step="0.01"
                  value={paid}
                  onChange={(event) =>
                    setPaid(event.target.value)
                  }
                  className={inputClass}
                />
              </label>

              {/* FINE */}

              <label className="space-y-2 text-sm font-medium">
                <span>Fine collected total</span>

                <input
                  required
                  type="number"
                  min="0"
                  max="50"
                  step="0.01"
                  value={finePaid}
                  onChange={(event) =>
                    setFinePaid(event.target.value)
                  }
                  className={inputClass}
                />
              </label>

              {/* PAYMENT DATE */}

              <label className="space-y-2 text-sm font-medium">
                <span>
                  Actual payment date and time —
                  Bangladesh (UTC+6)
                </span>

                <input
                  type="datetime-local"
                  step="60"
                  value={receipt}
                  required={increases}
                  disabled={
                    !increases &&
                    !(editing && !changesMoney)
                  }
                  onChange={(event) =>
                    setReceipt(event.target.value)
                  }
                  className={inputClass}
                />

                <span className="block text-xs font-normal text-gray-500">
                  Select when the money was received.
                  This is separate from the contribution
                  month and year.
                </span>
              </label>

              {/* NOTE */}

              <label className="space-y-2 text-sm font-medium md:col-span-2 xl:col-span-3">
                <span>Note</span>

                <textarea
                  rows={2}
                  value={note}
                  onChange={(event) =>
                    setNote(event.target.value)
                  }
                  className={inputClass}
                />
              </label>

              {/* FORM INFORMATION */}

              <div className="space-y-3 text-sm md:col-span-2 xl:col-span-3">

                <p>
                  Late fines are assessed by the server.
                  Enter the date money was received, not
                  today's entry date.
                </p>

                {editing && (
                  <p>
                    Currently recorded: savings{" "}
                    {money(oldPaid)}, fine collected{" "}
                    {money(oldFinePaid)}. Assessed fine:{" "}
                    {money(editing.fineAmount ?? 0)}.
                  </p>
                )}

                {changesMoney &&
                  validMoney(paid) &&
                  validMoney(finePaid) && (
                    <p>
                      Net change to recorded cash:{" "}
                      {money(
                        (savingsDelta + fineDelta) /
                          100
                      )}
                      .
                    </p>
                  )}

                {editing &&
                  (savingsDelta < 0 ||
                    fineDelta < 0) && (
                    <p className="text-amber-800">
                      Reducing a total records a cash
                      correction. The backend checks
                      available cash.
                    </p>
                  )}

                <p className="text-gray-500">
                  To correct an existing savings payment
                  date, keep both amounts unchanged,
                  select the corrected date, and explain
                  why in Note. Leave the date blank to
                  keep it unchanged. This supports one
                  unreversed savings receipt; instalments
                  and collected-fine refunds require
                  separate reconciliation. Fine payment
                  dates are not changed.
                </p>

                {duplicate && (
                  <p className="text-amber-800">
                    This member already has a record for
                    this month. Select Edit below.
                  </p>
                )}

                <div className="flex gap-3">

                  <button
                    type="submit"
                    disabled={Boolean(duplicate)}
                    className="rounded-lg bg-black px-5 py-3 text-white disabled:opacity-50"
                  >
                    {submitting
                      ? "Saving…"
                      : editing
                        ? "Save changes"
                        : "Add contribution"}
                  </button>

                  <button
                    type="button"
                    onClick={resetForm}
                    className="rounded-lg border px-5 py-3"
                  >
                    Cancel / clear
                  </button>

                </div>
              </div>
            </fieldset>
          </form>

          {/* QUICK ADDITIONAL SAVINGS */}

          <form
            onSubmit={(event) =>
              handleExtraSubmit(
                event,
                quickExtraCategory
              )
            }
            className="rounded-xl border border-blue-200 bg-blue-50/40 p-6"
          >
            <div className="mb-5">
              <h2 className="text-xl font-semibold text-gray-900">
                Additional Savings
              </h2>

              <p className="mt-2 text-sm text-gray-600">
                Record extra money received from a member
                after their regular monthly contribution.
                Enter any amount. This payment is added
                directly to personal savings and does not
                affect monthly dues or fines.
              </p>
            </div>

            <fieldset
              disabled={disabled}
              className="grid gap-4 md:grid-cols-2 xl:grid-cols-3"
            >

              {/* CATEGORY */}

              <label className="space-y-2 text-sm font-medium">
                <span>Additional payment category</span>

                <select
                  value={quickExtraCategory}
                  onChange={(event) =>
                    setQuickExtraCategory(
                      event.target.value as ContributionPaymentCategory
                    )
                  }
                  className={inputClass}
                >
                  <option value="half_yearly_extra">
                    Half-yearly Extra
                  </option>

                  <option value="yearly_extra">
                    Yearly Extra
                  </option>
                </select>
              </label>

              {/* MEMBER */}

              <label className="space-y-2 text-sm font-medium">
                <span>Member</span>

                <select
                  required
                  value={extraMemberId}
                  onChange={(event) =>
                    setExtraMemberId(event.target.value)
                  }
                  className={inputClass}
                >
                  <option value="">
                    Select member
                  </option>

                  {members.map((member) => (
                    <option
                      key={member._id}
                      value={member._id}
                    >
                      {memberName(member)} —{" "}
                      {member.memberCode}
                    </option>
                  ))}
                </select>
              </label>

              {/* AMOUNT */}

              <label className="space-y-2 text-sm font-medium">
                <span>Additional amount (৳)</span>

                <input
                  required
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={extraAmount}
                  onChange={(event) =>
                    setExtraAmount(event.target.value)
                  }
                  placeholder="Enter any amount"
                  className={inputClass}
                />
              </label>

              {/* PAYMENT DATE */}

              <label className="space-y-2 text-sm font-medium">
                <span>
                  Actual payment date and time —
                  Bangladesh (UTC+6)
                </span>

                <input
                  required
                  type="datetime-local"
                  step="60"
                  value={extraDate}
                  onChange={(event) =>
                    setExtraDate(event.target.value)
                  }
                  className={inputClass}
                />
              </label>

              {/* PAYMENT METHOD */}

              <label className="space-y-2 text-sm font-medium">
                <span>Payment method</span>

                <select
                  value={extraMethod}
                  onChange={(event) =>
                    setExtraMethod(
                      event.target.value as ContributionPaymentMethod
                    )
                  }
                  className={inputClass}
                >
                  {paymentMethods.map((method) => (
                    <option
                      key={method.value}
                      value={method.value}
                    >
                      {method.label}
                    </option>
                  ))}
                </select>
              </label>

              {/* REFERENCE */}

              <label className="space-y-2 text-sm font-medium">
                <span>
                  Transaction reference (optional)
                </span>

                <input
                  type="text"
                  value={extraReference}
                  onChange={(event) =>
                    setExtraReference(event.target.value)
                  }
                  placeholder="Transaction ID / reference"
                  className={inputClass}
                />
              </label>

              {/* NOTE */}

              <label className="space-y-2 text-sm font-medium md:col-span-2 xl:col-span-3">
                <span>Note (optional)</span>

                <textarea
                  rows={2}
                  value={extraNote}
                  onChange={(event) =>
                    setExtraNote(event.target.value)
                  }
                  placeholder="Additional payment details..."
                  className={inputClass}
                />
              </label>

            </fieldset>

            <div className="mt-5 flex flex-wrap gap-3">

              <button
                type="submit"
                disabled={
                  disabled ||
                  !extraMemberId ||
                  !validMoney(extraAmount) ||
                  Number(extraAmount) <= 0
                }
                className="rounded-lg bg-blue-700 px-5 py-3 text-white disabled:opacity-50"
              >
                {submitting
                  ? "Saving…"
                  : "Add Additional Savings"}
              </button>

              <button
                type="button"
                disabled={submitting}
                onClick={resetExtraForm}
                className="rounded-lg border bg-white px-5 py-3 disabled:opacity-50"
              >
                Clear form
              </button>

            </div>

            <p className="mt-4 text-xs text-gray-500">
              This payment is recorded as either
              Half-yearly Extra or Yearly Extra and appears
              in the corresponding history tab. It does
              not settle monthly dues, fines, or
              contribution periods.
            </p>
          </form>

          {/* MONTHLY HISTORY */}

          <div className="overflow-x-auto rounded-xl border bg-white">

            <div className="border-b p-5">
              <h2 className="font-semibold">
                Contribution history
              </h2>

              <p className="mt-1 text-sm text-gray-500">
                Existing monthly records only. Dates
                shown in Bangladesh time.
              </p>
            </div>

            {/* FILTERS */}

            <div className="border-b p-5">

              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">

                <label className="space-y-2 text-sm font-medium">
                  <span>Search member</span>

                  <input
                    type="search"
                    value={filters.search}
                    onChange={(event) =>
                      setFilter(
                        "search",
                        event.target.value
                      )
                    }
                    placeholder="Name or member code"
                    className={inputClass}
                  />
                </label>

                <label className="space-y-2 text-sm font-medium">
                  <span>Contribution month</span>

                  <select
                    value={filters.month}
                    onChange={(event) =>
                      setFilter(
                        "month",
                        event.target.value
                      )
                    }
                    className={inputClass}
                  >
                    <option value="">
                      All months
                    </option>

                    {months.map((name, index) => (
                      <option
                        key={name}
                        value={index + 1}
                      >
                        {name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-2 text-sm font-medium">
                  <span>Year</span>

                  <select
                    value={filters.year}
                    onChange={(event) =>
                      setFilter(
                        "year",
                        event.target.value
                      )
                    }
                    className={inputClass}
                  >
                    <option value="">
                      All years
                    </option>

                    {filterYears.map((value) => (
                      <option
                        key={value}
                        value={value}
                      >
                        {value}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-2 text-sm font-medium">
                  <span>Payment status</span>

                  <select
                    value={filters.status}
                    onChange={(event) =>
                      setFilter(
                        "status",
                        event.target.value
                      )
                    }
                    className={inputClass}
                  >
                    <option value="">
                      All statuses
                    </option>

                    <option value="paid">
                      Savings paid
                    </option>

                    <option value="partial">
                      Savings partial
                    </option>

                    <option value="due">
                      Savings due (unpaid)
                    </option>

                    <option value="outstanding">
                      Any outstanding savings or fine
                    </option>

                    <option value="settled">
                      Fully settled (savings + fine)
                    </option>
                  </select>
                </label>

                <label className="space-y-2 text-sm font-medium">
                  <span>Fine status</span>

                  <select
                    value={filters.fine}
                    onChange={(event) =>
                      setFilter(
                        "fine",
                        event.target.value
                      )
                    }
                    className={inputClass}
                  >
                    <option value="">
                      All fines
                    </option>

                    <option value="due">
                      Fine outstanding
                    </option>

                    <option value="paid">
                      Fine paid
                    </option>

                    <option value="none">
                      No fine
                    </option>
                  </select>
                </label>

              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">

                <p
                  role="status"
                  aria-live="polite"
                  className="text-sm text-gray-600"
                >
                  Showing {filteredRecords.length} of{" "}
                  {records.length} records
                </p>

                <button
                  type="button"
                  disabled={!hasFilters}
                  onClick={() =>
                    setFilters({ ...emptyFilters })
                  }
                  className="rounded-lg border px-4 py-2 text-sm disabled:opacity-50"
                >
                  Clear filters
                </button>

              </div>

              <p className="mt-2 text-xs text-gray-500">
                Filters work together. Month refers to
                the contribution month, not the receipt
                date. Savings paid may still have an
                outstanding fine.
              </p>

            </div>

            {/* MONTHLY HISTORY TABLE */}

            {filteredRecords.length === 0 ? (
              <p className="p-6 text-gray-500">
                {loading
                  ? "Loading…"
                  : records.length === 0
                    ? "No contribution records found."
                    : "No records match these filters. Change or clear the filters."}
              </p>
            ) : (
              <table className="w-full text-left text-sm">

                <thead className="bg-gray-50">
                  <tr>
                    {[
                      "Member",
                      "Month",
                      "Expected",
                      "Savings paid",
                      "Fine assessed",
                      "Fine collected",
                      "Savings due",
                      "Fine due",
                      "Status",
                      "Receipt dates",
                      "Note",
                      "Action",
                    ].map((heading) => (
                      <th
                        key={heading}
                        scope="col"
                        className={cellClass}
                      >
                        {heading}
                      </th>
                    ))}
                  </tr>
                </thead>

                <tbody>
                  {filteredRecords.map((item) => {
                    const member =
                      typeof item.member === "object"
                        ? item.member
                        : members.find(
                            (entry) =>
                              entry._id === item.member
                          );

                    const savingsDue = Math.max(
                      0,
                      (paisa(item.expectedAmount) -
                        paisa(item.paidAmount)) /
                        100
                    );

                    const fineDue = Math.max(
                      0,
                      (paisa(item.fineAmount ?? 0) -
                        paisa(
                          item.finePaidAmount ?? 0
                        )) /
                        100
                    );

                    return (
                      <tr
                        key={item._id}
                        className="border-t"
                      >

                        <td className={cellClass}>
                          <div className="font-medium">
                            {memberName(member)}
                          </div>

                          <div className="text-gray-500">
                            {member?.memberCode}
                          </div>
                        </td>

                        <td
                          className={`${cellClass} whitespace-nowrap`}
                        >
                          {months[item.month - 1]}{" "}
                          {item.year}
                        </td>

                        <td className={cellClass}>
                          {money(item.expectedAmount)}
                        </td>

                        <td className={cellClass}>
                          {money(item.paidAmount)}
                        </td>

                        <td className={cellClass}>
                          {money(item.fineAmount ?? 0)}
                        </td>

                        <td className={cellClass}>
                          {money(
                            item.finePaidAmount ?? 0
                          )}
                        </td>

                        <td className={cellClass}>
                          {money(savingsDue)}
                        </td>

                        <td className={cellClass}>
                          {money(fineDue)}
                        </td>

                        <td className={cellClass}>
                          <span className="capitalize">
                            Savings: {item.status}
                          </span>

                          <div>
                            {fineDue > 0
                              ? "Fine outstanding"
                              : (item.fineAmount ?? 0) > 0
                                ? "Fine paid"
                                : "No fine"}
                          </div>
                        </td>

                        <td
                          className={`${cellClass} whitespace-nowrap`}
                        >
                          <div>
                            Savings:{" "}
                            {displayDate(
                              item.paymentDate
                            )}
                          </div>

                          <div>
                            Fine:{" "}
                            {displayDate(
                              item.finePaymentDate
                            )}
                          </div>
                        </td>

                        <td
                          className={`${cellClass} min-w-40 whitespace-pre-wrap`}
                        >
                          {item.note || "—"}
                        </td>

                        <td className={cellClass}>
                          <button
                            type="button"
                            disabled={
                              disabled ||
                              !memberIdOf(item)
                            }
                            onClick={() =>
                              editRecord(item)
                            }
                            className="rounded border px-3 py-2 disabled:opacity-50"
                          >
                            Edit
                          </button>
                        </td>

                      </tr>
                    );
                  })}
                </tbody>

              </table>
            )}

          </div>
        </>
      )}

      {/* ==================================================
          HALF-YEARLY EXTRA / YEARLY EXTRA TAB
      ================================================== */}

      {isExtraTab && (
        <>

          {/* EXTRA CONTRIBUTION FORM */}

          <form
            onSubmit={(event) =>
              handleExtraSubmit(event, extraCategory)
            }
            className="rounded-xl border bg-white p-6"
          >

            <div className="mb-2">
              <h2 className="text-xl font-semibold">
                {activeTab === "half_yearly_extra"
                  ? "Add Half-yearly Extra"
                  : "Add Yearly Extra"}
              </h2>

              <p className="mt-2 text-sm text-gray-600">
                Record an additional savings payment
                for a member. Enter any amount; there is
                no fixed contribution amount.
              </p>
            </div>

            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">

              {/* MEMBER */}

              <label className="space-y-2 text-sm font-medium">
                <span>Member</span>

                <select
                  required
                  disabled={disabled}
                  value={extraMemberId}
                  onChange={(event) =>
                    setExtraMemberId(
                      event.target.value
                    )
                  }
                  className={inputClass}
                >
                  <option value="">
                    Select member
                  </option>

                  {members.map((member) => (
                    <option
                      key={member._id}
                      value={member._id}
                    >
                      {memberName(member)} —{" "}
                      {member.memberCode}
                    </option>
                  ))}
                </select>
              </label>

              {/* AMOUNT */}

              <label className="space-y-2 text-sm font-medium">
                <span>Amount (৳)</span>

                <input
                  required
                  disabled={disabled}
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={extraAmount}
                  onChange={(event) =>
                    setExtraAmount(
                      event.target.value
                    )
                  }
                  placeholder="Enter any amount"
                  className={inputClass}
                />

                <span className="block text-xs font-normal text-gray-500">
                  No fixed amount. You can enter any
                  positive amount.
                </span>
              </label>

              {/* PAYMENT DATE */}

              <label className="space-y-2 text-sm font-medium">
                <span>
                  Actual payment date and time —
                  Bangladesh (UTC+6)
                </span>

                <input
                  required
                  disabled={disabled}
                  type="datetime-local"
                  step="60"
                  value={extraDate}
                  onChange={(event) =>
                    setExtraDate(event.target.value)
                  }
                  className={inputClass}
                />
              </label>

              {/* PAYMENT METHOD */}

              <label className="space-y-2 text-sm font-medium">
                <span>Payment method</span>

                <select
                  disabled={disabled}
                  value={extraMethod}
                  onChange={(event) =>
                    setExtraMethod(
                      event.target.value as ContributionPaymentMethod
                    )
                  }
                  className={inputClass}
                >
                  {paymentMethods.map((method) => (
                    <option
                      key={method.value}
                      value={method.value}
                    >
                      {method.label}
                    </option>
                  ))}
                </select>
              </label>

              {/* REFERENCE */}

              <label className="space-y-2 text-sm font-medium">
                <span>
                  Transaction reference (optional)
                </span>

                <input
                  disabled={disabled}
                  type="text"
                  value={extraReference}
                  onChange={(event) =>
                    setExtraReference(
                      event.target.value
                    )
                  }
                  placeholder="Transaction ID / reference"
                  className={inputClass}
                />
              </label>

              {/* NOTE */}

              <label className="space-y-2 text-sm font-medium md:col-span-2 xl:col-span-3">
                <span>Note (optional)</span>

                <textarea
                  disabled={disabled}
                  rows={3}
                  value={extraNote}
                  onChange={(event) =>
                    setExtraNote(event.target.value)
                  }
                  placeholder="Additional payment details..."
                  className={inputClass}
                />
              </label>

            </div>

            {/* FORM ACTIONS */}

            <div className="mt-6 flex flex-wrap gap-3">

              <button
                type="submit"
                disabled={
                  disabled ||
                  !extraMemberId ||
                  !validMoney(extraAmount) ||
                  Number(extraAmount) <= 0
                }
                className="rounded-lg bg-black px-5 py-3 text-white disabled:opacity-50"
              >
                {submitting
                  ? "Saving…"
                  : activeTab === "half_yearly_extra"
                    ? "Add Half-yearly Extra"
                    : "Add Yearly Extra"}
              </button>

              <button
                type="button"
                disabled={submitting}
                onClick={resetExtraForm}
                className="rounded-lg border px-5 py-3 disabled:opacity-50"
              >
                Clear form
              </button>

            </div>

            <p className="mt-4 text-xs text-gray-500">
              This payment is added directly to the
              member's personal savings. It does not
              settle monthly dues, fines, or contribution
              periods.
            </p>

          </form>

          {/* EXTRA CONTRIBUTION HISTORY */}

          <div className="overflow-x-auto rounded-xl border bg-white">

            <div className="border-b p-5">

              <h2 className="font-semibold">
                {activeTab === "half_yearly_extra"
                  ? "Half-yearly Extra History"
                  : "Yearly Extra History"}
              </h2>

              <p className="mt-1 text-sm text-gray-500">
                Additional savings payments for this
                category. Dates are shown in Bangladesh
                time.
              </p>

            </div>

            {/* TOTALS */}

            <div className="grid gap-4 border-b p-5 sm:grid-cols-3">

              <div className="rounded-lg bg-gray-50 p-4">
                <p className="text-sm text-gray-500">
                  Total records
                </p>

                <p className="mt-1 text-2xl font-semibold">
                  {filteredExtraPayments.length}
                </p>
              </div>

              <div className="rounded-lg bg-gray-50 p-4">
                <p className="text-sm text-gray-500">
                  Posted payments
                </p>

                <p className="mt-1 text-2xl font-semibold">
                  {
                    filteredExtraPayments.filter(
                      (payment) =>
                        payment.status === "posted"
                    ).length
                  }
                </p>
              </div>

              <div className="rounded-lg bg-gray-50 p-4">
                <p className="text-sm text-gray-500">
                  Posted savings total
                </p>

                <p className="mt-1 text-2xl font-semibold">
                  {formatContributionPaymentMoney(
                    filteredExtraPayments
                      .filter(
                        (payment) =>
                          payment.status === "posted"
                      )
                      .reduce(
                        (total, payment) =>
                          total +
                          Number(
                            payment.additionalAmount || 0
                          ),
                        0
                      )
                  )}
                </p>
              </div>

            </div>

            {/* EXTRA TABLE */}

            {filteredExtraPayments.length === 0 ? (
              <p className="p-6 text-gray-500">
                {loading
                  ? "Loading…"
                  : `No ${
                      activeTab ===
                      "half_yearly_extra"
                        ? "half-yearly"
                        : "yearly"
                    } extra contributions found.`}
              </p>
            ) : (
              <table className="w-full text-left text-sm">

                <thead className="bg-gray-50">
                  <tr>
                    {[
                      "Member",
                      "Amount",
                      "Payment date",
                      "Method",
                      "Reference",
                      "Note",
                      "Status",
                      "Reversal reason",
                      "Action",
                    ].map((heading) => (
                      <th
                        key={heading}
                        scope="col"
                        className={cellClass}
                      >
                        {heading}
                      </th>
                    ))}
                  </tr>
                </thead>

                <tbody>
                  {filteredExtraPayments.map(
                    (payment) => {
                      const member =
                        getExtraMember(payment);

                      const extraMemberName =
                        member &&
                        "user" in member &&
                        member.user?.name
                          ? member.user.name
                          : member?.name ||
                            member?.memberCode ||
                            "Unknown member";

                      return (
                        <tr
                          key={payment._id}
                          className="border-t"
                        >

                          {/* MEMBER */}

                          <td className={cellClass}>
                            <div className="font-medium">
                              {extraMemberName}
                            </div>

                            <div className="text-gray-500">
                              {member?.memberCode || "—"}
                            </div>
                          </td>

                          {/* AMOUNT */}

                          <td
                            className={`${cellClass} whitespace-nowrap font-medium`}
                          >
                            {formatContributionPaymentMoney(
                              payment.additionalAmount
                            )}
                          </td>

                          {/* DATE */}

                          <td
                            className={`${cellClass} whitespace-nowrap`}
                          >
                            {displayDate(
                              payment.paymentDate
                            )}
                          </td>

                          {/* METHOD */}

                          <td className={cellClass}>
                            {formatContributionPaymentMethod(
                              payment.paymentMethod
                            )}
                          </td>

                          {/* REFERENCE */}

                          <td
                            className={`${cellClass} min-w-32`}
                          >
                            {payment.transactionReference ||
                              "—"}
                          </td>

                          {/* NOTE */}

                          <td
                            className={`${cellClass} min-w-40 whitespace-pre-wrap`}
                          >
                            {payment.note || "—"}
                          </td>

                          {/* STATUS */}

                          <td className={cellClass}>
                            <span
                              className={`inline-block rounded-full px-3 py-1 text-xs font-medium ${
                                payment.status === "posted"
                                  ? "bg-green-100 text-green-800"
                                  : "bg-red-100 text-red-800"
                              }`}
                            >
                              {formatContributionPaymentStatus(
                                payment.status
                              )}
                            </span>
                          </td>

                          {/* REVERSAL REASON */}

                          <td
                            className={`${cellClass} min-w-40 whitespace-pre-wrap`}
                          >
                            {payment.reversalReason ||
                              "—"}
                          </td>

                          {/* ACTION */}

                          <td className={cellClass}>
                            {payment.status ===
                            "posted" ? (
                              <button
                                type="button"
                                disabled={disabled}
                                onClick={() =>
                                  void handleReverseExtraPayment(
                                    payment
                                  )
                                }
                                className="rounded-lg border border-red-300 px-3 py-2 text-red-700 hover:bg-red-50 disabled:opacity-50"
                              >
                                {reversingId ===
                                payment._id
                                  ? "Reversing…"
                                  : "Reverse"}
                              </button>
                            ) : (
                              <span className="text-xs text-gray-500">
                                Reversed
                              </span>
                            )}
                          </td>

                        </tr>
                      );
                    }
                  )}
                </tbody>

              </table>
            )}

          </div>

        </>
      )}

    </div>
  );
}
