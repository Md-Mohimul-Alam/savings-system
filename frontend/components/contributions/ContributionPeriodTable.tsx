
"use client";

import {
  formatContributionMoney,
  formatContributionPeriodStatus,
  formatContributionPeriodLabel,
  getContributionPeriodOutstanding,
  type ContributionPeriod,
  type ContributionPeriodStatus,
} from "@/services/contributionPeriodApi";

interface ContributionPeriodTableProps {
  periods: ContributionPeriod[];
  loading?: boolean;
  onView?: (period: ContributionPeriod) => void;
}

const statusClasses: Record<ContributionPeriodStatus, string> = {
  paid: "bg-green-100 text-green-700 dark:bg-green-950/40 dark:text-green-300",
  partial:
    "bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300",
  due: "bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-300",
};

export default function ContributionPeriodTable({
  periods,
  loading = false,
  onView,
}: ContributionPeriodTableProps) {
  if (loading) {
    return (
      <div className="rounded-xl border border-gray-200 bg-white p-8 text-center text-sm text-gray-500 dark:border-gray-800 dark:bg-gray-900">
        Loading contribution periods...
      </div>
    );
  }

  if (!periods.length) {
    return (
      <div className="rounded-xl border border-gray-200 bg-white px-6 py-12 text-center dark:border-gray-800 dark:bg-gray-900">
        <h3 className="text-base font-semibold text-gray-900 dark:text-white">
          No contribution periods found
        </h3>

        <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">
          Contribution periods will appear here once they are generated.
        </p>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm dark:border-gray-800 dark:bg-gray-900">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1050px] text-left text-sm">
          <thead className="border-b border-gray-200 bg-gray-50 text-xs uppercase tracking-wide text-gray-500 dark:border-gray-800 dark:bg-gray-950 dark:text-gray-400">
            <tr>
              <th className="px-5 py-4">Member</th>
              <th className="px-5 py-4">Period</th>
              <th className="px-5 py-4">Frequency</th>
              <th className="px-5 py-4 text-right">Expected</th>
              <th className="px-5 py-4 text-right">Paid</th>
              <th className="px-5 py-4 text-right">Fine Due</th>
              <th className="px-5 py-4 text-right">Outstanding</th>
              <th className="px-5 py-4">Status</th>

              {onView && (
                <th className="px-5 py-4 text-right">Action</th>
              )}
            </tr>
          </thead>

          <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
            {periods.map((period) => {
              const member =
                typeof period.member === "object" &&
                period.member !== null
                  ? period.member
                  : null;

              const outstanding =
                getContributionPeriodOutstanding(period);

              const status: ContributionPeriodStatus =
                period.status in statusClasses
                  ? period.status
                  : "due";

              return (
                <tr
                  key={period._id}
                  className="transition hover:bg-gray-50 dark:hover:bg-gray-800/50"
                >
                  <td className="px-5 py-4">
                    <div className="font-medium text-gray-900 dark:text-white">
                      {member?.name ?? "Member"}
                    </div>

                    <div className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                      {member?.memberCode ?? "—"}
                    </div>
                  </td>

                  <td className="px-5 py-4 font-medium text-gray-800 dark:text-gray-200">
                    {formatContributionPeriodLabel(period)}
                  </td>

                  <td className="px-5 py-4 capitalize text-gray-600 dark:text-gray-400">
                    {period.frequency.replace("_", "-")}
                  </td>

                  <td className="px-5 py-4 text-right tabular-nums text-gray-700 dark:text-gray-300">
                    {formatContributionMoney(period.expectedAmount)}
                  </td>

                  <td className="px-5 py-4 text-right font-medium tabular-nums text-green-700 dark:text-green-400">
                    {formatContributionMoney(period.paidAmount)}
                  </td>

                  <td className="px-5 py-4 text-right tabular-nums text-red-600 dark:text-red-400">
                    {formatContributionMoney(
                      Math.max(
                        0,
                        period.fineAmount - period.finePaidAmount
                      )
                    )}
                  </td>

                  <td className="px-5 py-4 text-right font-semibold tabular-nums text-gray-900 dark:text-white">
                    {formatContributionMoney(outstanding)}
                  </td>

                  <td className="px-5 py-4">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${statusClasses[status]}`}
                    >
                      {formatContributionPeriodStatus(status)}
                    </span>
                  </td>

                  {onView && (
                    <td className="px-5 py-4 text-right">
                      <button
                        type="button"
                        onClick={() => onView(period)}
                        className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 transition hover:bg-gray-100 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
                      >
                        View Details
                      </button>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="border-t border-gray-200 px-5 py-3 text-xs text-gray-500 dark:border-gray-800 dark:text-gray-400">
        Showing {periods.length} contribution period
        {periods.length !== 1 ? "s" : ""}
      </div>
    </div>
  );
}
