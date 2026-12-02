
"use client";

import { useState } from "react";

import {
  type ContributionPeriod,
} from "@/lib/api/contributionPeriodApi";

import { useContributionPeriods } from "@/hooks/useContributionPeriods";

import ContributionPeriodFilters from "./ContributionPeriodFilters";
import ContributionPeriodStats from "./ContributionPeriodStats";
import ContributionPeriodTable from "./ContributionPeriodTable";
import ContributionPeriodDetails from "./ContributionPeriodDetails";
import GenerateContributionPeriods from "./GenerateContributionPeriods";

interface ContributionPeriodsPageProps {
  mode?: "admin" | "member";
}

export default function ContributionPeriodsPage({
  mode = "member",
}: ContributionPeriodsPageProps) {
  const [selectedPeriod, setSelectedPeriod] =
    useState<ContributionPeriod | null>(null);

  const {
    periods,
    loading,
    error,
    filters,
    setFilters,
    refresh,
  } = useContributionPeriods({
    mode,
  });

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-gray-900 dark:text-white">
            Contribution Periods
          </h1>

          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            Manage and monitor member contribution schedules and payments.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void refresh()}
          disabled={loading}
          className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-100 disabled:opacity-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
        >
          {loading ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      {/* Admin Generation */}
      {mode === "admin" && (
        <GenerateContributionPeriods
          onSuccess={() => void refresh()}
        />
      )}

      {/* Statistics */}
      <ContributionPeriodStats periods={periods} />

      {/* Filters */}
      <ContributionPeriodFilters
        filters={filters}
        setFilters={setFilters}
      />

      {/* Error */}
      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300"
        >
          {error}
        </div>
      )}

      {/* Contribution Table */}
      <ContributionPeriodTable
        periods={periods}
        loading={loading}
        onView={setSelectedPeriod}
      />

      {/* Period Details */}
      <ContributionPeriodDetails
        period={selectedPeriod}
        onClose={() => setSelectedPeriod(null)}
      />
    </div>
  );
}
