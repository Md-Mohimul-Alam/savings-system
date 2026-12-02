
"use client";

import type { ContributionPeriod } from "@/services/contributionPeriodApi";

import {
  formatContributionMoney,
  formatContributionFrequency,
  formatContributionPeriodStatus,
  formatContributionPeriodLabel,
  getContributionPeriodRemaining,
  getContributionPeriodFineRemaining,
} from "@/services/contributionPeriodApi";

interface ContributionPeriodDetailsProps {
  period: ContributionPeriod | null;
  onClose: () => void;
}

const formatDate = (date?: string | null) => {
  if (!date) return "Not recorded";

  const parsed = new Date(date);

  if (Number.isNaN(parsed.getTime())) {
    return "Not available";
  }

  return parsed.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
};

export default function ContributionPeriodDetails({
  period,
  onClose,
}: ContributionPeriodDetailsProps) {
  if (!period) return null;

  const member =
    typeof period.member === "object" ? period.member : null;

  const remainingAmount = getContributionPeriodRemaining(period);
  const remainingFine = getContributionPeriodFineRemaining(period);
  const totalOutstanding = remainingAmount + remainingFine;

  const details = [
    {
      label: "Expected Contribution",
      value: formatContributionMoney(period.expectedAmount),
    },
    {
      label: "Contribution Paid",
      value: formatContributionMoney(period.paidAmount),
    },
    {
      label: "Remaining Contribution",
      value: formatContributionMoney(remainingAmount),
    },
    {
      label: "Total Fine",
      value: formatContributionMoney(period.fineAmount),
    },
    {
      label: "Fine Paid",
      value: formatContributionMoney(period.finePaidAmount),
    },
    {
      label: "Remaining Fine",
      value: formatContributionMoney(remainingFine),
    },
    {
      label: "Total Outstanding",
      value: formatContributionMoney(totalOutstanding),
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="contribution-period-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-gray-200 bg-white shadow-2xl dark:border-gray-800 dark:bg-gray-900">
        <div className="flex items-start justify-between border-b border-gray-200 p-6 dark:border-gray-800">
          <div>
            <h2
              id="contribution-period-title"
              className="text-xl font-bold text-gray-900 dark:text-white"
            >
              Contribution Period Details
            </h2>

            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              {formatContributionPeriodLabel(period)}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close details"
            className="rounded-lg p-2 text-gray-500 transition hover:bg-gray-100 hover:text-gray-900 dark:hover:bg-gray-800 dark:hover:text-white"
          >
            ✕
          </button>
        </div>

        <div className="space-y-6 p-6">
          {/* Member */}
          <section>
            <h3 className="mb-3 text-sm font-semibold text-gray-900 dark:text-white">
              Member Information
            </h3>

            <div className="grid grid-cols-1 gap-4 rounded-xl bg-gray-50 p-4 sm:grid-cols-2 dark:bg-gray-950">
              <div>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  Member Name
                </p>
                <p className="mt-1 font-medium text-gray-900 dark:text-white">
                  {member?.name ?? "Member"}
                </p>
              </div>

              <div>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  Member Code
                </p>
                <p className="mt-1 font-medium text-gray-900 dark:text-white">
                  {member?.memberCode ?? "—"}
                </p>
              </div>

              <div>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  Frequency
                </p>
                <p className="mt-1 font-medium text-gray-900 dark:text-white">
                  {formatContributionFrequency(period.frequency)}
                </p>
              </div>
            </div>
          </section>

          {/* Period Information */}
          <section>
            <h3 className="mb-3 text-sm font-semibold text-gray-900 dark:text-white">
              Period Information
            </h3>

            <div className="grid grid-cols-1 gap-4 rounded-xl bg-gray-50 p-4 sm:grid-cols-2 dark:bg-gray-950">
              <div>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  Period Start
                </p>
                <p className="mt-1 font-medium text-gray-900 dark:text-white">
                  {formatDate(period.periodStart)}
                </p>
              </div>

              <div>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  Period End
                </p>
                <p className="mt-1 font-medium text-gray-900 dark:text-white">
                  {formatDate(period.periodEnd)}
                </p>
              </div>

              <div>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  Due Date
                </p>
                <p className="mt-1 font-medium text-gray-900 dark:text-white">
                  {formatDate(period.dueDate)}
                </p>
              </div>

              <div>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  Contribution Status
                </p>
                <p className="mt-1 font-semibold text-gray-900 dark:text-white">
                  {formatContributionPeriodStatus(period.status)}
                </p>
              </div>
            </div>
          </section>

          {/* Financial Details */}
          <section>
            <h3 className="mb-3 text-sm font-semibold text-gray-900 dark:text-white">
              Financial Summary
            </h3>

            <div className="overflow-hidden rounded-xl border border-gray-200 dark:border-gray-800">
              {details.map((item, index) => (
                <div
                  key={item.label}
                  className={`flex items-center justify-between gap-4 px-4 py-3 ${
                    index !== details.length - 1
                      ? "border-b border-gray-100 dark:border-gray-800"
                      : ""
                  } ${
                    item.label === "Total Outstanding"
                      ? "bg-gray-50 dark:bg-gray-950"
                      : ""
                  }`}
                >
                  <span className="text-sm text-gray-600 dark:text-gray-400">
                    {item.label}
                  </span>

                  <span
                    className={`text-sm font-semibold tabular-nums ${
                      item.label === "Total Outstanding"
                        ? "text-red-600 dark:text-red-400"
                        : "text-gray-900 dark:text-white"
                    }`}
                  >
                    {item.value}
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* Payment Dates */}
          <section>
            <h3 className="mb-3 text-sm font-semibold text-gray-900 dark:text-white">
              Payment Information
            </h3>

            <div className="grid grid-cols-1 gap-4 rounded-xl bg-gray-50 p-4 sm:grid-cols-2 dark:bg-gray-950">
              <div>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  Last Contribution Payment
                </p>
                <p className="mt-1 font-medium text-gray-900 dark:text-white">
                  {formatDate(period.paymentDate)}
                </p>
              </div>

              <div>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  Last Fine Payment
                </p>
                <p className="mt-1 font-medium text-gray-900 dark:text-white">
                  {formatDate(period.finePaymentDate)}
                </p>
              </div>

              <div>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  Fine Applied Date
                </p>
                <p className="mt-1 font-medium text-gray-900 dark:text-white">
                  {formatDate(period.fineAppliedAt)}
                </p>
              </div>
            </div>
          </section>

          {/* Note */}
          {period.note && (
            <section>
              <h3 className="mb-2 text-sm font-semibold text-gray-900 dark:text-white">
                Note
              </h3>

              <p className="rounded-xl bg-gray-50 p-4 text-sm text-gray-600 dark:bg-gray-950 dark:text-gray-400">
                {period.note}
              </p>
            </section>
          )}
        </div>

        <div className="flex justify-end border-t border-gray-200 p-5 dark:border-gray-800">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-gray-900 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-gray-700 dark:bg-white dark:text-gray-900 dark:hover:bg-gray-200"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
