
"use client";

import {
  type ContributionFrequency,
  type ContributionPeriodFilters as ContributionPeriodFiltersType,
  type ContributionPeriodStatus,
} from "@/services/contributionPeriodApi";

interface ContributionPeriodFiltersProps {
  filters: ContributionPeriodFiltersType;
  setFilters: React.Dispatch<
    React.SetStateAction<ContributionPeriodFiltersType>
  >;
}

const currentYear = new Date().getFullYear();

const years = Array.from(
  { length: 8 },
  (_, index) => currentYear - index
);

export default function ContributionPeriodFilters({
  filters,
  setFilters,
}: ContributionPeriodFiltersProps) {
  const updateFilter = (
    key: keyof ContributionPeriodFiltersType,
    value: string | number | undefined
  ) => {
    setFilters((previous) => ({
      ...previous,
      [key]: value,
    }));
  };

  return (
    <div className="grid grid-cols-1 gap-4 rounded-xl border border-gray-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-4 dark:border-gray-800 dark:bg-gray-900">
      {/* Frequency */}
      <div className="space-y-2">
        <label
          htmlFor="contribution-frequency"
          className="text-sm font-medium text-gray-700 dark:text-gray-300"
        >
          Contribution Frequency
        </label>

        <select
          id="contribution-frequency"
          value={filters.frequency ?? ""}
          onChange={(event) =>
            updateFilter(
              "frequency",
              event.target.value
                ? (event.target.value as ContributionFrequency)
                : undefined
            )
          }
          className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-gray-700 dark:bg-gray-950 dark:text-white"
        >
          <option value="">All Frequencies</option>
          <option value="monthly">Monthly</option>
          <option value="half_yearly">Half-Yearly</option>
          <option value="yearly">Yearly</option>
        </select>
      </div>

      {/* Status */}
      <div className="space-y-2">
        <label
          htmlFor="contribution-status"
          className="text-sm font-medium text-gray-700 dark:text-gray-300"
        >
          Payment Status
        </label>

        <select
          id="contribution-status"
          value={filters.status ?? ""}
          onChange={(event) =>
            updateFilter(
              "status",
              event.target.value
                ? (event.target.value as ContributionPeriodStatus)
                : undefined
            )
          }
          className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-gray-700 dark:bg-gray-950 dark:text-white"
        >
          <option value="">All Statuses</option>
          <option value="due">Due</option>
          <option value="partial">Partially Paid</option>
          <option value="paid">Paid</option>
        </select>
      </div>

      {/* Year */}
      <div className="space-y-2">
        <label
          htmlFor="contribution-year"
          className="text-sm font-medium text-gray-700 dark:text-gray-300"
        >
          Period Year
        </label>

        <select
          id="contribution-year"
          value={filters.year ?? ""}
          onChange={(event) =>
            updateFilter(
              "year",
              event.target.value
                ? Number(event.target.value)
                : undefined
            )
          }
          className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-gray-700 dark:bg-gray-950 dark:text-white"
        >
          <option value="">All Years</option>

          {years.map((year) => (
            <option key={year} value={year}>
              {year}
            </option>
          ))}
        </select>
      </div>

      {/* Reset */}
      <div className="flex items-end">
        <button
          type="button"
          onClick={() => setFilters({})}
          className="w-full rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-100 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
        >
          Reset Filters
        </button>
      </div>
    </div>
  );
}
