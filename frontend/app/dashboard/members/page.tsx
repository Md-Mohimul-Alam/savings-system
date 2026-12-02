
"use client";

import { useEffect, useState } from "react";

import {
  getMembers,
  getPendingUsers,
  approveUser,
  updateMember,
  type ContributionFrequency,
} from "@/services/memberApi";

import { useDemoMode } from "@/hooks/useDemoMode";

interface PendingUser {
  _id: string;
  name: string;
  email: string;
  status: string;
}

interface Member {
  _id: string;
  memberCode: string;
  name?: string;
  phone?: string;
  address?: string;
  monthlyContribution: number;
  totalContribution: number;
  membershipStatus: string;
  contributionFrequency?: ContributionFrequency;
  contributionPlanEffectiveFrom?: string;
  pendingContributionFrequency?: ContributionFrequency;
  pendingContributionEffectiveFrom?: string;
  joinDate?: string;

  user?: {
    _id: string;
    name: string;
    email: string;
    role: string;
    status: string;
  } | null;
}

interface MemberForm {
  name: string;
  phone: string;
  address: string;
  monthlyContribution: string;
  contributionFrequency: ContributionFrequency;
  contributionPlanEffectiveFrom: string;
  pendingContributionFrequency: ContributionFrequency | "";
  pendingContributionEffectiveFrom: string;
}

const FREQUENCIES: {
  value: ContributionFrequency;
  label: string;
}[] = [
  { value: "monthly", label: "Monthly" },
  { value: "half_yearly", label: "Half-yearly" },
  { value: "yearly", label: "Yearly" },
];

const formatDateInput = (value?: string) => {
  if (!value) return "";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "";

  return date.toISOString().slice(0, 10);
};

const formatDate = (value?: string) => {
  if (!value) return "Not set";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "Not set";

  return date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
};

const formatFrequency = (
  frequency?: ContributionFrequency
) => {
  return (
    FREQUENCIES.find((item) => item.value === frequency)
      ?.label || "Monthly"
  );
};

const getErrorMessage = (
  error: any,
  fallback: string
) =>
  error?.response?.data?.message ||
  error?.message ||
  fallback;

export default function MembersPage() {
  const isDemo = useDemoMode();

  const [members, setMembers] = useState<Member[]>([]);
  const [pendingUsers, setPendingUsers] = useState<PendingUser[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [statusUpdatingId, setStatusUpdatingId] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<MemberForm | null>(null);

  // --------------------------------------------------
  // LOAD DATA
  // --------------------------------------------------

  const loadData = async () => {
    try {
      setLoading(true);
      setError("");

      const [membersData, pendingData] = await Promise.all([
        getMembers(),
        getPendingUsers(),
      ]);

      setMembers(membersData.members || []);
      setPendingUsers(pendingData.users || []);
    } catch (error: any) {
      setError(
        getErrorMessage(error, "Failed to load members")
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // --------------------------------------------------
  // FORM HELPERS
  // --------------------------------------------------

  const startEditing = (member: Member) => {
    setError("");
    setSuccess("");

    setEditingId(member._id);

    setForm({
      name: member.name || member.user?.name || "",
      phone: member.phone || "",
      address: member.address || "",
      monthlyContribution: String(
        member.monthlyContribution ?? 1000
      ),
      contributionFrequency:
        member.contributionFrequency || "monthly",
      contributionPlanEffectiveFrom: formatDateInput(
        member.contributionPlanEffectiveFrom ||
          member.joinDate ||
          new Date().toISOString()
      ),
      pendingContributionFrequency:
        member.pendingContributionFrequency || "",
      pendingContributionEffectiveFrom: formatDateInput(
        member.pendingContributionEffectiveFrom
      ),
    });
  };

  const closeEditor = () => {
    setEditingId(null);
    setForm(null);
  };

  const updateForm = <K extends keyof MemberForm>(
    field: K,
    value: MemberForm[K]
  ) => {
    setForm((previous) =>
      previous
        ? {
            ...previous,
            [field]: value,
          }
        : previous
    );
  };

  // --------------------------------------------------
  // APPROVE USER
  // --------------------------------------------------

  const handleApprove = async (userId: string) => {
    if (isDemo) {
      setError(
        "Demo Mode is read-only. Approving users is disabled."
      );
      return;
    }

    try {
      setError("");
      setSuccess("");
      setApprovingId(userId);

      await approveUser(userId, {});

      setSuccess("User approved successfully.");
      await loadData();
    } catch (error: any) {
      setError(
        getErrorMessage(error, "Failed to approve user")
      );
    } finally {
      setApprovingId(null);
    }
  };

  // --------------------------------------------------
  // SAVE MEMBER
  // --------------------------------------------------

  const handleSaveMember = async (memberId: string) => {
    if (isDemo || !form) {
      if (isDemo) {
        setError("Demo Mode is read-only.");
      }
      return;
    }

    const monthlyContribution = Number(
      form.monthlyContribution
    );

    if (
      !form.name.trim() ||
      !form.contributionPlanEffectiveFrom ||
      !Number.isFinite(monthlyContribution) ||
      monthlyContribution < 0
    ) {
      setError(
        "Enter a valid name, monthly contribution, and plan effective date."
      );
      return;
    }

    if (
      (form.pendingContributionFrequency &&
        !form.pendingContributionEffectiveFrom) ||
      (!form.pendingContributionFrequency &&
        form.pendingContributionEffectiveFrom)
    ) {
      setError(
        "Select both a pending frequency and its effective date, or clear both."
      );
      return;
    }

    try {
      setError("");
      setSuccess("");
      setSavingId(memberId);

      await updateMember(memberId, {
        name: form.name.trim(),
        phone: form.phone.trim(),
        address: form.address.trim(),
        monthlyContribution,
        contributionFrequency: form.contributionFrequency,
        contributionPlanEffectiveFrom:
          form.contributionPlanEffectiveFrom,

        pendingContributionFrequency:
          form.pendingContributionFrequency || null,

        pendingContributionEffectiveFrom:
          form.pendingContributionEffectiveFrom || null,
      });

      closeEditor();
      setSuccess("Member and contribution plan updated successfully.");

      await loadData();
    } catch (error: any) {
      setError(
        getErrorMessage(error, "Failed to update member")
      );
    } finally {
      setSavingId(null);
    }
  };

  // --------------------------------------------------
  // ACTIVATE / DEACTIVATE MEMBER
  // --------------------------------------------------

  const handleStatusToggle = async (member: Member) => {
    if (isDemo) {
      setError("Demo Mode is read-only.");
      return;
    }

    if (member.membershipStatus === "exited") {
      setError(
        "Exited members cannot be reactivated through this action."
      );
      return;
    }

    const nextStatus =
      member.membershipStatus === "active"
        ? "inactive"
        : "active";

    const confirmed = window.confirm(
      `Are you sure you want to ${
        nextStatus === "inactive" ? "deactivate" : "activate"
      } ${member.name || member.user?.name || member.memberCode}?`
    );

    if (!confirmed) return;

    try {
      setError("");
      setSuccess("");
      setStatusUpdatingId(member._id);

      await updateMember(member._id, {
        membershipStatus: nextStatus,
      });

      setSuccess(
        `Member ${nextStatus === "active" ? "activated" : "deactivated"} successfully.`
      );

      await loadData();
    } catch (error: any) {
      setError(
        getErrorMessage(error, "Failed to update membership status")
      );
    } finally {
      setStatusUpdatingId(null);
    }
  };

  // --------------------------------------------------
  // SUMMARY
  // --------------------------------------------------

  const activeCount = members.filter(
    (member) => member.membershipStatus === "active"
  ).length;

  const inactiveCount = members.filter(
    (member) => member.membershipStatus === "inactive"
  ).length;

  const totalSaved = members.reduce(
    (sum, member) =>
      sum + Number(member.totalContribution || 0),
    0
  );

  // --------------------------------------------------
  // LOADING
  // --------------------------------------------------

  if (loading) {
    return (
      <div className="flex min-h-40 items-center justify-center">
        <p className="text-gray-500">Loading members...</p>
      </div>
    );
  }

  // --------------------------------------------------
  // UI
  // --------------------------------------------------

  return (
    <div className="space-y-8">
      {/* Header */}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">
            Members
          </h1>

          <p className="mt-2 text-gray-500">
            Manage members, contribution plans, and pending registrations.
          </p>
        </div>

        {isDemo && (
          <span className="w-fit rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
            Demo Mode · Read Only
          </span>
        )}
      </div>

      {/* Demo Notice */}

      {isDemo && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
          <p className="font-semibold text-amber-900">
            Demo Mode
          </p>

          <p className="mt-1 text-sm text-amber-700">
            You can review sample members and pending users, but
            approval, editing, and membership changes are disabled.
          </p>
        </div>
      )}

      {/* Error */}

      {error && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          <span>{error}</span>

          <button
            type="button"
            onClick={() => setError("")}
            className="font-semibold"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Success */}

      {success && (
        <div
          role="status"
          className="flex items-start justify-between gap-3 rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-700"
        >
          <span>{success}</span>

          <button
            type="button"
            onClick={() => setSuccess("")}
            className="font-semibold"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Summary */}

      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-gray-200 bg-white p-6">
          <p className="text-sm text-gray-500">Total Members</p>
          <h2 className="mt-2 text-2xl font-bold text-gray-900">
            {members.length}
          </h2>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-6">
          <p className="text-sm text-gray-500">Active Members</p>
          <h2 className="mt-2 text-2xl font-bold text-green-700">
            {activeCount}
          </h2>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-6">
          <p className="text-sm text-gray-500">Inactive Members</p>
          <h2 className="mt-2 text-2xl font-bold text-gray-900">
            {inactiveCount}
          </h2>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-6">
          <p className="text-sm text-gray-500">Total Saved</p>
          <h2 className="mt-2 text-2xl font-bold text-gray-900">
            ৳{totalSaved.toLocaleString("en-BD")}
          </h2>
        </div>
      </div>

      {/* Pending Users */}

      <section>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-xl font-semibold text-gray-900">
              Pending Users
            </h2>
            <p className="mt-1 text-sm text-gray-500">
              Review and approve new member registrations.
            </p>
          </div>

          <span className="rounded-full bg-amber-50 px-3 py-1 text-sm font-medium text-amber-700">
            {pendingUsers.length} Pending
          </span>
        </div>

        {pendingUsers.length === 0 ? (
          <div className="rounded-xl border border-gray-200 bg-white p-6 text-gray-500">
            No pending users.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
            <table className="w-full min-w-[650px] text-left">
              <thead className="border-b border-gray-200 bg-gray-50">
                <tr>
                  <th className="px-5 py-3 text-sm font-medium text-gray-600">
                    Name
                  </th>
                  <th className="px-5 py-3 text-sm font-medium text-gray-600">
                    Email
                  </th>
                  <th className="px-5 py-3 text-sm font-medium text-gray-600">
                    Status
                  </th>
                  <th className="px-5 py-3 text-sm font-medium text-gray-600">
                    Action
                  </th>
                </tr>
              </thead>

              <tbody>
                {pendingUsers.map((user) => (
                  <tr
                    key={user._id}
                    className="border-b border-gray-100 last:border-0"
                  >
                    <td className="px-5 py-4 font-medium text-gray-900">
                      {user.name}
                    </td>

                    <td className="px-5 py-4 text-sm text-gray-600">
                      {user.email}
                    </td>

                    <td className="px-5 py-4">
                      <span className="rounded-full bg-amber-50 px-3 py-1 text-sm capitalize text-amber-700">
                        {user.status}
                      </span>
                    </td>

                    <td className="px-5 py-4">
                      <button
                        type="button"
                        onClick={() => handleApprove(user._id)}
                        disabled={
                          isDemo || approvingId === user._id
                        }
                        className="rounded-lg bg-black px-4 py-2 text-sm font-medium text-white transition hover:bg-gray-800 disabled:cursor-not-allowed disabled:bg-gray-400"
                      >
                        {isDemo
                          ? "Read Only"
                          : approvingId === user._id
                            ? "Approving..."
                            : "Approve"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Member Directory */}

      <section>
        <div className="mb-4">
          <h2 className="text-xl font-semibold text-gray-900">
            Member Directory
          </h2>

          <p className="mt-1 text-sm text-gray-500">
            View member details and manage their contribution plans.
          </p>
        </div>

        {members.length === 0 ? (
          <div className="rounded-xl border border-gray-200 bg-white p-6 text-gray-500">
            No members found.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
            <table className="min-w-[1150px] w-full text-left">
              <thead className="border-b border-gray-200 bg-gray-50">
                <tr>
                  <th className="px-5 py-3 text-sm font-medium text-gray-600">
                    Code
                  </th>
                  <th className="px-5 py-3 text-sm font-medium text-gray-600">
                    Member
                  </th>
                  <th className="px-5 py-3 text-sm font-medium text-gray-600">
                    Contribution
                  </th>
                  <th className="px-5 py-3 text-sm font-medium text-gray-600">
                    Frequency
                  </th>
                  <th className="px-5 py-3 text-sm font-medium text-gray-600">
                    Total Saved
                  </th>
                  <th className="px-5 py-3 text-sm font-medium text-gray-600">
                    Status
                  </th>
                  <th className="px-5 py-3 text-sm font-medium text-gray-600">
                    Actions
                  </th>
                </tr>
              </thead>

              <tbody>
                {members.map((member) => (
                  <tr
                    key={member._id}
                    className="border-b border-gray-100 last:border-0"
                  >
                    <td className="px-5 py-4 font-medium text-gray-900">
                      {member.memberCode}
                    </td>

                    <td className="px-5 py-4">
                      <p className="font-medium text-gray-900">
                        {member.name || member.user?.name || "-"}
                      </p>
                      <p className="text-sm text-gray-500">
                        {member.user?.email || "No login account"}
                      </p>
                    </td>

                    <td className="px-5 py-4">
                      ৳{Number(
                        member.monthlyContribution || 0
                      ).toLocaleString("en-BD")}
                      <p className="text-xs text-gray-400">
                        Monthly base
                      </p>
                    </td>

                    <td className="px-5 py-4">
                      <p className="text-sm font-medium text-gray-900">
                        {formatFrequency(member.contributionFrequency)}
                      </p>
                      <p className="text-xs text-gray-500">
                        From{" "}
                        {formatDate(
                          member.contributionPlanEffectiveFrom ||
                            member.joinDate
                        )}
                      </p>

                      {member.pendingContributionFrequency && (
                        <p className="mt-1 text-xs font-medium text-blue-700">
                          Next:{" "}
                          {formatFrequency(
                            member.pendingContributionFrequency
                          )}{" "}
                          from{" "}
                          {formatDate(
                            member.pendingContributionEffectiveFrom
                          )}
                        </p>
                      )}
                    </td>

                    <td className="px-5 py-4 font-medium text-gray-900">
                      ৳{Number(
                        member.totalContribution || 0
                      ).toLocaleString("en-BD")}
                    </td>

                    <td className="px-5 py-4">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-medium capitalize ${
                          member.membershipStatus === "active"
                            ? "bg-green-50 text-green-700"
                            : member.membershipStatus === "inactive"
                              ? "bg-gray-100 text-gray-700"
                              : "bg-red-50 text-red-700"
                        }`}
                      >
                        {member.membershipStatus}
                      </span>
                    </td>

                    <td className="px-5 py-4">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => startEditing(member)}
                          disabled={isDemo}
                          className="rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          Edit
                        </button>

                        <button
                          type="button"
                          onClick={() => handleStatusToggle(member)}
                          disabled={
                            isDemo ||
                            member.membershipStatus === "exited" ||
                            statusUpdatingId === member._id
                          }
                          className={`rounded-lg px-3 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:bg-gray-400 ${
                            member.membershipStatus === "active"
                              ? "bg-amber-600 hover:bg-amber-700"
                              : "bg-green-700 hover:bg-green-800"
                          }`}
                        >
                          {statusUpdatingId === member._id
                            ? "Updating..."
                            : member.membershipStatus === "active"
                              ? "Deactivate"
                              : member.membershipStatus === "exited"
                                ? "Exited"
                                : "Activate"}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Edit Member Panel */}

      {editingId && form && (
        <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-7">
          <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h2 className="text-xl font-bold text-gray-900">
                Edit Member
              </h2>
              <p className="mt-1 text-sm text-gray-500">
                Update personal details and contribution plan.
              </p>
            </div>

            <button
              type="button"
              onClick={closeEditor}
              className="w-fit rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              Close
            </button>
          </div>

          <div className="space-y-7">
            {/* Personal Information */}

            <div>
              <h3 className="mb-4 font-semibold text-gray-900">
                Personal Information
              </h3>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-gray-700">
                    Full Name
                  </span>
                  <input
                    type="text"
                    value={form.name}
                    onChange={(event) =>
                      updateForm("name", event.target.value)
                    }
                    className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm outline-none focus:border-black"
                  />
                </label>

                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-gray-700">
                    Phone
                  </span>
                  <input
                    type="text"
                    value={form.phone}
                    onChange={(event) =>
                      updateForm("phone", event.target.value)
                    }
                    className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm outline-none focus:border-black"
                  />
                </label>

                <label className="block sm:col-span-2">
                  <span className="mb-1 block text-sm font-medium text-gray-700">
                    Address
                  </span>
                  <textarea
                    rows={2}
                    value={form.address}
                    onChange={(event) =>
                      updateForm("address", event.target.value)
                    }
                    className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm outline-none focus:border-black"
                  />
                </label>
              </div>
            </div>

            <div className="border-t border-gray-100" />

            {/* Current Contribution Plan */}

            <div>
              <h3 className="mb-1 font-semibold text-gray-900">
                Current Contribution Plan
              </h3>

              <p className="mb-4 text-sm text-gray-500">
                Set the member's current monthly base and plan frequency.
              </p>

              <div className="grid gap-4 sm:grid-cols-3">
                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-gray-700">
                    Monthly Base Amount (৳)
                  </span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.monthlyContribution}
                    onChange={(event) =>
                      updateForm(
                        "monthlyContribution",
                        event.target.value
                      )
                    }
                    className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm outline-none focus:border-black"
                  />
                </label>

                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-gray-700">
                    Frequency
                  </span>
                  <select
                    value={form.contributionFrequency}
                    onChange={(event) =>
                      updateForm(
                        "contributionFrequency",
                        event.target.value as ContributionFrequency
                      )
                    }
                    className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-black"
                  >
                    {FREQUENCIES.map((frequency) => (
                      <option
                        key={frequency.value}
                        value={frequency.value}
                      >
                        {frequency.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-gray-700">
                    Effective From
                  </span>
                  <input
                    type="date"
                    value={form.contributionPlanEffectiveFrom}
                    onChange={(event) =>
                      updateForm(
                        "contributionPlanEffectiveFrom",
                        event.target.value
                      )
                    }
                    className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm outline-none focus:border-black"
                  />
                </label>
              </div>

              <p className="mt-3 rounded-lg bg-blue-50 p-3 text-xs leading-5 text-blue-800">
                The monthly base amount is used to calculate the expected
                contribution: monthly × 1, half-yearly × 6, and yearly × 12.
                Changing a plan does not rewrite existing payment records.
              </p>
            </div>

            <div className="border-t border-gray-100" />

            {/* Pending Contribution Plan */}

            <div>
              <h3 className="mb-1 font-semibold text-gray-900">
                Schedule a Future Plan Change
              </h3>

              <p className="mb-4 text-sm text-gray-500">
                Leave both fields empty if there is no scheduled change.
              </p>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-gray-700">
                    New Frequency
                  </span>

                  <select
                    value={form.pendingContributionFrequency}
                    onChange={(event) =>
                      updateForm(
                        "pendingContributionFrequency",
                        event.target.value as
                          | ContributionFrequency
                          | ""
                      )
                    }
                    className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-black"
                  >
                    <option value="">No scheduled change</option>

                    {FREQUENCIES.map((frequency) => (
                      <option
                        key={frequency.value}
                        value={frequency.value}
                      >
                        {frequency.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-gray-700">
                    Change Effective From
                  </span>

                  <input
                    type="date"
                    value={form.pendingContributionEffectiveFrom}
                    disabled={!form.pendingContributionFrequency}
                    onChange={(event) =>
                      updateForm(
                        "pendingContributionEffectiveFrom",
                        event.target.value
                      )
                    }
                    className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm outline-none focus:border-black disabled:cursor-not-allowed disabled:bg-gray-100"
                  />
                </label>
              </div>

              {form.pendingContributionFrequency && (
                <p className="mt-3 rounded-lg bg-amber-50 p-3 text-xs leading-5 text-amber-800">
                  The scheduled change must take effect after the current
                  plan's effective date. Both pending fields will be cleared
                  if you select "No scheduled change".
                </p>
              )}
            </div>

            {/* Actions */}

            <div className="flex flex-col-reverse gap-3 border-t border-gray-100 pt-5 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={closeEditor}
                className="rounded-lg border border-gray-300 px-5 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={() => handleSaveMember(editingId)}
                disabled={savingId === editingId || isDemo}
                className="rounded-lg bg-black px-5 py-2.5 text-sm font-semibold text-white hover:bg-gray-800 disabled:cursor-not-allowed disabled:bg-gray-400"
              >
                {savingId === editingId
                  ? "Saving Changes..."
                  : "Save Member"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
