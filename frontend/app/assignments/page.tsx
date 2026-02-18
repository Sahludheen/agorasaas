"use client";

import { useEffect, useState, useCallback } from "react";
import DashboardLayout from "@/components/DashboardLayout";
import DataTable from "@/components/DataTable";
import Modal from "@/components/Modal";
import {
  assignmentsApi,
  usersApi,
  companiesApi,
  Assignment,
  User,
  Company,
  ApiError,
} from "@/lib/api";
import toast from "react-hot-toast";

export default function AssignmentsPage() {
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [staff, setStaff] = useState<User[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);

  const loadAssignments = useCallback(async () => {
    setLoading(true);
    try {
      const res = await assignmentsApi.list();
      setAssignments(res.data);
    } catch {
      toast.error("Failed to load assignments");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAssignments();
    usersApi
      .list({ role: "our_staff" })
      .then((r) => setStaff(r.data))
      .catch(() => {});
    companiesApi
      .list()
      .then((r) => setCompanies(r.data))
      .catch(() => {});
  }, [loadAssignments]);

  const columns = [
    {
      key: "staff_name",
      label: "Staff Member",
      render: (a: Assignment) => (
        <div>
          <p className="font-medium text-gray-900">{a.staff_name}</p>
          <p className="text-xs text-gray-500">{a.staff_email}</p>
        </div>
      ),
    },
    {
      key: "company_name",
      label: "Assigned Company",
    },
    {
      key: "assigned_by_name",
      label: "Assigned By",
    },
    {
      key: "assigned_at",
      label: "Date",
      render: (a: Assignment) => new Date(a.assigned_at).toLocaleDateString(),
    },
    {
      key: "actions",
      label: "Actions",
      render: (a: Assignment) => (
        <button
          className="btn-sm text-red-600 hover:bg-red-50 rounded-lg px-2"
          onClick={(e) => {
            e.stopPropagation();
            handleRemove(a);
          }}
        >
          Remove
        </button>
      ),
    },
  ];

  async function handleRemove(a: Assignment) {
    if (
      !confirm(
        `Remove ${a.staff_name} from ${a.company_name}?`
      )
    )
      return;
    try {
      await assignmentsApi.delete(a.id);
      toast.success("Assignment removed");
      loadAssignments();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to remove");
    }
  }

  return (
    <DashboardLayout>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            Staff Assignments
          </h1>
          <p className="text-gray-500 text-sm mt-1">
            Assign internal staff to manage client companies
          </p>
        </div>
        <button
          className="btn-primary"
          onClick={() => setShowCreateModal(true)}
        >
          + Assign Staff
        </button>
      </div>

      <DataTable
        columns={columns}
        data={assignments}
        loading={loading}
        emptyMessage="No assignments yet. Assign staff to companies to get started."
      />

      {showCreateModal && (
        <Modal
          isOpen
          onClose={() => setShowCreateModal(false)}
          title="Assign Staff to Company"
        >
          <AssignmentForm
            staff={staff}
            companies={companies}
            existingAssignments={assignments}
            onSuccess={() => {
              setShowCreateModal(false);
              loadAssignments();
            }}
          />
        </Modal>
      )}
    </DashboardLayout>
  );
}

function AssignmentForm({
  staff,
  companies,
  existingAssignments,
  onSuccess,
}: {
  staff: User[];
  companies: Company[];
  existingAssignments: Assignment[];
  onSuccess: () => void;
}) {
  const [staffId, setStaffId] = useState("");
  const [companyId, setCompanyId] = useState("");
  const [saving, setSaving] = useState(false);

  // Filter out already-assigned combinations
  const isAssigned = (sid: number, cid: number) =>
    existingAssignments.some(
      (a) => a.staff_id === sid && a.company_id === cid
    );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isAssigned(parseInt(staffId), parseInt(companyId))) {
      toast.error("This staff member is already assigned to this company");
      return;
    }

    setSaving(true);
    try {
      await assignmentsApi.create({
        staff_id: parseInt(staffId),
        company_id: parseInt(companyId),
      });
      toast.success("Staff assigned successfully");
      onSuccess();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to assign");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label className="label">Staff Member</label>
        <select
          className="input"
          required
          value={staffId}
          onChange={(e) => setStaffId(e.target.value)}
        >
          <option value="">Select staff member...</option>
          {staff.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name} ({s.email})
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="label">Company</label>
        <select
          className="input"
          required
          value={companyId}
          onChange={(e) => setCompanyId(e.target.value)}
        >
          <option value="">Select company...</option>
          {companies.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>
      <div className="flex justify-end gap-3 pt-4 border-t">
        <button type="submit" className="btn-primary" disabled={saving}>
          {saving ? "Assigning..." : "Assign Staff"}
        </button>
      </div>
    </form>
  );
}
