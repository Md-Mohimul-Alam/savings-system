
"use client";

import type { ContributionPeriod } from "@/services/contributionPeriodApi";

interface ContributionPeriodStatsProps {
  periods: ContributionPeriod[];
}

const formatBDT = (amount: number) =>
  new Intl.NumberFormat("en-BD", {
    style: "currency",
    currency: "BDT",
    maximumFractionDigits: 2,
  }).format(amount || 0);

export default function ContributionPeriodStats({
  periods,
}: ContributionPeriodStatsProps) {
  const stats = periods.reduce(
    (acc, period) => {
      acc.expected += Number(period.expectedAmount || 0);
      acc.collected += Number(period.paidAmount || 0);
      acc.outstanding += Math.max(
        0,
        Number(
          period.remainingAmount ??
            period.expectedAmount - period.paidAmount
        )
      );
      acc.fines += Math.max(
        0,
        Number(
          period.remainingFine ??
            period.fineAmount - period.finePaidAmount
        )
      );

      return acc;
    },
    {
      expected: 0,
      collected: 0,
      outstanding: 0,
      fines: 0,
    }
  );

  const cards = [
    {
      title: "Total Periods",
      value: periods.length.toString(),
      description: "Generated contribution periods",
      color: "blue",
    },
    {
      title: "Expected Contributions",
      value: formatBDT(stats.expected),
      description: "Total scheduled contributions",
      color: "indigo",
    },
    {
      title: "Collected Contributions",
      value: formatBDT(stats.collected),
      description: "Regular contributions received",
      color: "green",
    },
    {
      title: "Outstanding Contributions",
      value: formatBDT(stats.outstanding),
      description: "Remaining contribution balance",
      color: "amber",
    },
    {
      title: "Unpaid Fines",
      value: formatBDT(stats.fines),
      description: "Outstanding fine balance",
      color: "red",
    },
  ];

  const colorClasses: Record<string, string> = {
    blue: "bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300",
    indigo:
      "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300",
    green:
      "bg-green-50 text-green-700 dark:bg-green-950/40 dark:text-green-300",
    amber:
      "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300",
    red: "bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300",
  };

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
      {cards.map((card) => (
        <div
          key={card.title}
          className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-gray-900"
        >
          <div
            className={`mb-3 inline-flex rounded-lg px-3 py-1.5 text-xs font-semibold ${colorClasses[card.color]}`}
          >
            {card.title}
          </div>

          <p className="break-words text-xl font-bold tracking-tight text-gray-900 dark:text-white">
            {card.value}
          </p>

          <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
            {card.description}
          </p>
        </div>
      ))}
    </div>
  );
}
