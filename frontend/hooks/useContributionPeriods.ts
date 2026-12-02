
"use client";

import {
  useCallback,
  useEffect,
  useState,
} from "react";

import {
  getAllContributionPeriods,
  getMyContributionPeriods,
  type ContributionFrequency,
  type ContributionPeriod,
  type ContributionPeriodQuery,
  type ContributionPeriodStatus,
} from "@/lib/api/contributionPeriodApi";

interface UseContributionPeriodsOptions {
  mode?: "admin" | "member";
  initialFilters?: ContributionPeriodQuery;
  enabled?: boolean;
}

interface UseContributionPeriodsReturn {
  periods: ContributionPeriod[];
  loading: boolean;
  error: string | null;
  filters: ContributionPeriodQuery;
  setFilters: React.Dispatch<
    React.SetStateAction<ContributionPeriodQuery>
  >;
  refresh: () => Promise<void>;
  setFrequency: (frequency?: ContributionFrequency) => void;
  setStatus: (status?: ContributionPeriodStatus) => void;
  setYear: (year?: number) => void;
}

export function useContributionPeriods({
  mode = "member",
  initialFilters = {},
  enabled = true,
}: UseContributionPeriodsOptions = {}): UseContributionPeriodsReturn {
  const [periods, setPeriods] = useState<ContributionPeriod[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [filters, setFilters] =
    useState<ContributionPeriodQuery>(initialFilters);

  const fetchPeriods = useCallback(async (): Promise<void> => {
    if (!enabled) {
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);

      const response =
        mode === "admin"
          ? await getAllContributionPeriods(filters)
          : await getMyContributionPeriods({
              year: filters.year,
            });

      setPeriods(response.periods ?? []);
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : "Failed to load contribution periods.";

      setError(message);
      setPeriods([]);
    } finally {
      setLoading(false);
    }
  }, [enabled, mode, filters]);

  useEffect(() => {
    void fetchPeriods();
  }, [fetchPeriods]);

  const setFrequency = useCallback(
    (frequency?: ContributionFrequency): void => {
      setFilters((previous: ContributionPeriodQuery) => ({
        ...previous,
        frequency,
      }));
    },
    []
  );

  const setStatus = useCallback(
    (status?: ContributionPeriodStatus): void => {
      setFilters((previous: ContributionPeriodQuery) => ({
        ...previous,
        status,
      }));
    },
    []
  );

  const setYear = useCallback((year?: number): void => {
    setFilters((previous: ContributionPeriodQuery) => ({
      ...previous,
      year,
    }));
  }, []);

  return {
    periods,
    loading,
    error,
    filters,
    setFilters,
    refresh: fetchPeriods,
    setFrequency,
    setStatus,
    setYear,
  };
}
