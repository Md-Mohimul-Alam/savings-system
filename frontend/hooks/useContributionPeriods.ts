
"use client";

import {
  useCallback,
  useEffect,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";

import {
  getAllContributionPeriods,
  getMyContributionPeriods,
  type ContributionFrequency,
  type ContributionPeriod,
  type ContributionPeriodFilters,
  type ContributionPeriodStatus,
} from "@/services/contributionPeriodApi";

interface UseContributionPeriodsOptions {
  mode?: "admin" | "member";
  initialFilters?: ContributionPeriodFilters;
  enabled?: boolean;
}

interface UseContributionPeriodsReturn {
  periods: ContributionPeriod[];
  loading: boolean;
  error: string | null;
  filters: ContributionPeriodFilters;
  setFilters: Dispatch<SetStateAction<ContributionPeriodFilters>>;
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
    useState<ContributionPeriodFilters>(initialFilters);

  const fetchPeriods = useCallback(async (): Promise<void> => {
    if (!enabled) {
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);

      if (mode === "admin") {
        const response = await getAllContributionPeriods(filters);
        setPeriods(response.periods ?? []);
        return;
      }

      // The member endpoint supports year filtering only.
      const response = await getMyContributionPeriods({
        year: filters.year,
      });

      // Apply frequency and status filters locally for members.
      const memberPeriods = response.periods ?? [];

      const filteredPeriods = memberPeriods.filter((period) => {
        const matchesFrequency =
          !filters.frequency ||
          period.frequency === filters.frequency;

        const matchesStatus =
          !filters.status ||
          period.status === filters.status;

        return matchesFrequency && matchesStatus;
      });

      setPeriods(filteredPeriods);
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
      setFilters((previous) => ({
        ...previous,
        frequency,
      }));
    },
    []
  );

  const setStatus = useCallback(
    (status?: ContributionPeriodStatus): void => {
      setFilters((previous) => ({
        ...previous,
        status,
      }));
    },
    []
  );

  const setYear = useCallback((year?: number): void => {
    setFilters((previous) => ({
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
