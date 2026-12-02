
"use client";

import { useEffect, useState } from "react";

import ContributionPeriodsPage from "@/components/contributions/ContributionPeriodsPage";

type UserRole = "admin" | "member";

interface StoredUser {
  role?: UserRole;
}

export default function ContributionPeriodsDashboardPage() {
  const [mode, setMode] = useState<UserRole | null>(null);

  useEffect(() => {
    try {
      const storedUser = localStorage.getItem("user");

      if (!storedUser) {
        setMode("member");
        return;
      }

      const user = JSON.parse(storedUser) as StoredUser;

      setMode(user.role === "admin" ? "admin" : "member");
    } catch (error) {
      console.error("Unable to determine dashboard user role:", error);
      setMode("member");
    }
  }, []);

  if (!mode) {
    return (
      <div
        role="status"
        className="flex min-h-[250px] items-center justify-center"
      >
        <div className="text-center">
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-4 border-gray-200 border-t-blue-600" />
          <p className="mt-3 text-sm text-gray-500">
            Loading contribution periods...
          </p>
        </div>
      </div>
    );
  }

  return <ContributionPeriodsPage mode={mode} />;
}
