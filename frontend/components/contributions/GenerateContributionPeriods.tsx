
"use client";

import { useState } from "react";

import {
  generateContributionPeriods,
  type GeneratePeriodsResponse,
} from "@/lib/api/contributionPeriodApi";

interface GenerateContributionPeriodsProps {
  onSuccess?: (result: GeneratePeriodsResponse) => void;
}

export default function GenerateContributionPeriods({
  onSuccess,
}: GenerateContributionPeriodsProps) {
  const currentYear = new Date().getFullYear();

  const [year, setYear] = useState(String(currentYear));
  const [loading, setLoading] = useState(false);
  const [result, setResult] =
    useState<GeneratePeriodsResponse | null>(null);
  const [error, setError] = useState("");

  const handleGenerate = async () => {
    const selectedYear = Number(year);

    if (
      !Number.isInteger(selectedYear) ||
      selectedYear < 2021 ||
      selectedYear > 9999
    ) {
      setError("Please enter a valid year between 2021 and 9999.");
      setResult(null);
      return;
    }

    const confirmed = window.confirm(
      `Generate contribution periods for ${selectedYear}?\n\n` +
        "This will process all active members using their configured contribution plans. " +
        "Existing periods will not be overwritten."
    );

    if (!confirmed) return;

    try {
      setLoading(true);
      setError("");
      setResult(null);

      const response = await generateContributionPeriods({
        year: selectedYear,
      });

      setResult(response);
      onSuccess?.(response);
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : "Failed to generate contribution periods.";

      setError(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-gray-900">
      <div className="mb-5">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
          Generate Contribution Periods
        </h2>

        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          Generate contribution periods for all active members according
          to their configured contribution plans.
        </p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="w-full sm:max-w-xs">
          <label
            htmlFor="contribution-period-year"
            className="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-300"
          >
            Contribution year
          </label>

          <input
            id="contribution-period-year"
            type="number"
            min={2021}
            max={9999}
            step={1}
            value={year}
            onChange={(event) => {
              setYear(event.target.value);
              setError("");
              setResult(null);
            }}
            disabled={loading}
            placeholder="Enter year"
            className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-gray-700 dark:bg-gray-950 dark:text-white dark:focus:ring-blue-900"
          />
        </div>

        <button
          type="button"
          onClick={handleGenerate}
          disabled={loading || !year.trim()}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? (
            <>
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
              Generating...
            </>
          ) : (
            "Generate Periods"
          )}
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
        >
          {error}
        </div>
      )}

      {result && (
        <div className="mt-5 rounded-lg border border-green-200 bg-green-50 p-4 dark:border-green-900 dark:bg-green-950/30">
          <div className="flex items-start gap-2">
            <span className="mt-0.5 text-green-600 dark:text-green-400">
              ✓
            </span>

            <div>
              <h3 className="font-semibold text-green-800 dark:text-green-300">
                Generation completed
              </h3>

              <p className="mt-1 text-sm text-green-700 dark:text-green-400">
                {result.message}
              </p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <ResultItem
              label="Year"
              value={result.year ?? selectedYearFallback(year)}
            />

            <ResultItem
              label="Active members"
              value={result.totalMembers}
            />

            <ResultItem
              label="Generated"
              value={result.generatedCount}
            />

            <ResultItem
              label="Skipped"
              value={result.skippedCount}
            />
          </div>

          {result.errorCount > 0 && (
            <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 dark:border-amber-900 dark:bg-amber-950/30">
              <p className="text-sm font-semibold text-amber-800 dark:text-amber-300">
                {result.errorCount} member(s) could not be processed.
              </p>

              <div className="mt-2 space-y-2">
                {result.errors.map((item, index) => (
                  <div
                    key={`${item.memberId}-${index}`}
                    className="text-sm text-amber-700 dark:text-amber-400"
                  >
                    <span className="font-medium">
                      {item.memberName || item.memberId}:
                    </span>{" "}
                    {item.message}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      <p className="mt-4 text-xs text-gray-500 dark:text-gray-400">
        Existing contribution periods are preserved. The backend uses
        each member&apos;s current or pending contribution plan and
        skips periods that are not eligible.
      </p>
    </section>
  );
}

function selectedYearFallback(year: string): number {
  return Number(year);
}

function ResultItem({
  label,
  value,
}: {
  label: string;
  value: string | number;
}) {
  return (
    <div className="rounded-lg bg-white p-3 dark:bg-gray-900">
      <p className="text-xs text-gray-500 dark:text-gray-400">
        {label}
      </p>

      <p className="mt-1 text-xl font-semibold text-gray-900 dark:text-white">
        {value}
      </p>
    </div>
  );
}
