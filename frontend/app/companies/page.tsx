"use client";

import { useEffect, useState, useCallback } from "react";
import DashboardLayout from "@/components/DashboardLayout";
import DataTable from "@/components/DataTable";
import Modal from "@/components/Modal";
import { companiesApi, Company, ApiError } from "@/lib/api";
import { getCurrentUser, STATUS_COLORS, hasMinRole } from "@/lib/auth";
import toast from "react-hot-toast";

export default function CompaniesPage() {
  const currentUser = getCurrentUser();
  const [companies, setCompanies] = useState<Company[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState("");
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editCompany, setEditCompany] = useState<Company | null>(null);

  const loadCompanies = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, string> = { page: String(page) };
      if (search) params.search = search;
      const res = await companiesApi.list(params);
      setCompanies(res.data);
      if (res.pagination) setTotalPages(res.pagination.total_pages);
    } catch {
      toast.error("Failed to load companies");
    } finally {
      setLoading(false);
    }
  }, [page, search]);

  useEffect(() => {
    loadCompanies();
  }, [loadCompanies]);

  const canCreate = currentUser && hasMinRole(currentUser, "admin");
  const canDelete = currentUser?.role === "super_admin";

  const columns = [
    {
      key: "name",
      label: "Company",
      render: (c: Company) => (
        <div>
          <p className="font-medium text-gray-900">{c.name}</p>
          {c.email && <p className="text-xs text-gray-500">{c.email}</p>}
        </div>
      ),
    },
    {
      key: "status",
      label: "Status",
      render: (c: Company) => (
        <span className={`badge ${STATUS_COLORS[c.status] || ""}`}>
          {c.status}
        </span>
      ),
    },
    {
      key: "subscription_plan",
      label: "Plan",
      render: (c: Company) => c.subscription_plan || "—",
    },
    {
      key: "subscription_end",
      label: "Subscription End",
      render: (c: Company) => {
        if (!c.subscription_end) return "—";
        const d = new Date(c.subscription_end);
        const isExpired = d < new Date();
        return (
          <span className={isExpired ? "text-red-600 font-medium" : ""}>
            {d.toLocaleDateString()}
            {isExpired && " (Expired)"}
          </span>
        );
      },
    },
    {
      key: "user_count",
      label: "Users",
    },
    {
      key: "service_count",
      label: "Services",
    },
    {
      key: "actions",
      label: "Actions",
      render: (c: Company) => (
        <div className="flex gap-2">
          <button
            className="btn-secondary btn-sm"
            onClick={(e) => {
              e.stopPropagation();
              setEditCompany(c);
            }}
          >
            Edit
          </button>
          {canDelete && (
            <button
              className="btn-sm text-red-600 hover:bg-red-50 rounded-lg px-2"
              onClick={(e) => {
                e.stopPropagation();
                handleDelete(c);
              }}
            >
              Delete
            </button>
          )}
        </div>
      ),
    },
  ];

  async function handleDelete(c: Company) {
    if (
      !confirm(
        `Delete company "${c.name}"? All associated services and users will be affected.`
      )
    )
      return;
    try {
      await companiesApi.delete(c.id);
      toast.success("Company deleted");
      loadCompanies();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to delete");
    }
  }

  return (
    <DashboardLayout>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Companies</h1>
          <p className="text-gray-500 text-sm mt-1">
            Manage client companies and subscriptions
          </p>
        </div>
        {canCreate && (
          <button
            className="btn-primary"
            onClick={() => setShowCreateModal(true)}
          >
            + Add Company
          </button>
        )}
      </div>

      <div className="mb-4">
        <input
          className="input max-w-xs"
          placeholder="Search companies..."
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
      </div>

      <DataTable
        columns={columns}
        data={companies}
        loading={loading}
        emptyMessage="No companies found"
        pagination={{ page, totalPages, onPageChange: setPage }}
      />

      {showCreateModal && (
        <CompanyFormModal
          onClose={() => setShowCreateModal(false)}
          onSuccess={() => {
            setShowCreateModal(false);
            loadCompanies();
          }}
        />
      )}

      {editCompany && (
        <CompanyFormModal
          company={editCompany}
          currentUser={currentUser}
          onClose={() => setEditCompany(null)}
          onSuccess={() => {
            setEditCompany(null);
            loadCompanies();
          }}
        />
      )}
    </DashboardLayout>
  );
}

function CompanyFormModal({
  company,
  currentUser,
  onClose,
  onSuccess,
}: {
  company?: Company;
  currentUser?: ReturnType<typeof getCurrentUser>;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const isEdit = !!company;
  const [form, setForm] = useState({
    name: company?.name || "",
    email: company?.email || "",
    phone: company?.phone || "",
    address: company?.address || "",
    status: company?.status || "active",
    subscription_plan: company?.subscription_plan || "",
    subscription_start: company?.subscription_start || "",
    subscription_end: company?.subscription_end || "",
  });
  const [saving, setSaving] = useState(false);

  // Client admin has limited edit permissions
  const isClientAdmin = currentUser?.role === "client_admin";

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      if (isEdit) {
        await companiesApi.update(company!.id, form);
        toast.success("Company updated");
      } else {
        await companiesApi.create(form);
        toast.success("Company created");
      }
      onSuccess();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to save");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={isEdit ? `Edit: ${company!.name}` : "Create New Company"}
      size="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="label">Company Name</label>
            <input
              className="input"
              required
              disabled={isClientAdmin}
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </div>
          <div>
            <label className="label">Email</label>
            <input
              className="input"
              type="email"
              disabled={isClientAdmin}
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </div>
          <div>
            <label className="label">Phone</label>
            <input
              className="input"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />
          </div>
          {!isClientAdmin && (
            <>
              <div>
                <label className="label">Status</label>
                <select
                  className="input"
                  value={form.status}
                  onChange={(e) =>
                    setForm({ ...form, status: e.target.value })
                  }
                >
                  <option value="active">Active</option>
                  <option value="suspended">Suspended</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>
              <div>
                <label className="label">Subscription Plan</label>
                <input
                  className="input"
                  value={form.subscription_plan}
                  onChange={(e) =>
                    setForm({ ...form, subscription_plan: e.target.value })
                  }
                  placeholder="e.g., Basic, Pro, Enterprise"
                />
              </div>
              <div>
                <label className="label">Subscription Start</label>
                <input
                  className="input"
                  type="date"
                  value={form.subscription_start}
                  onChange={(e) =>
                    setForm({ ...form, subscription_start: e.target.value })
                  }
                />
              </div>
              <div>
                <label className="label">Subscription End</label>
                <input
                  className="input"
                  type="date"
                  value={form.subscription_end}
                  onChange={(e) =>
                    setForm({ ...form, subscription_end: e.target.value })
                  }
                />
              </div>
            </>
          )}
          <div className="sm:col-span-2">
            <label className="label">Address</label>
            <textarea
              className="input"
              rows={2}
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
            />
          </div>
        </div>

        <div className="flex justify-end gap-3 pt-4 border-t">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving
              ? "Saving..."
              : isEdit
              ? "Update Company"
              : "Create Company"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
