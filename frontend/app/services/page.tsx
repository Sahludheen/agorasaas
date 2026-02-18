"use client";

import { useEffect, useState, useCallback } from "react";
import DashboardLayout from "@/components/DashboardLayout";
import DataTable from "@/components/DataTable";
import Modal from "@/components/Modal";
import {
  servicesApi,
  companiesApi,
  categoriesApi,
  Service,
  Company,
  Category,
  ApiError,
} from "@/lib/api";
import { getCurrentUser, STATUS_COLORS, hasMinRole } from "@/lib/auth";
import toast from "react-hot-toast";

export default function ServicesPage() {
  const currentUser = getCurrentUser();
  const [services, setServices] = useState<Service[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [companyFilter, setCompanyFilter] = useState("");
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editService, setEditService] = useState<Service | null>(null);

  const loadServices = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, string> = { page: String(page) };
      if (search) params.search = search;
      if (statusFilter) params.status = statusFilter;
      if (companyFilter) params.company_id = companyFilter;
      const res = await servicesApi.list(params);
      setServices(res.data);
      if (res.pagination) setTotalPages(res.pagination.total_pages);
    } catch {
      toast.error("Failed to load services");
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter, companyFilter]);

  useEffect(() => {
    loadServices();
  }, [loadServices]);

  useEffect(() => {
    companiesApi.list().then((r) => setCompanies(r.data)).catch(() => {});
    categoriesApi.list().then((r) => setCategories(r.data)).catch(() => {});
  }, []);

  const canCreate = currentUser && hasMinRole(currentUser, "our_staff");
  const canDelete = currentUser && hasMinRole(currentUser, "admin");

  const columns = [
    {
      key: "name",
      label: "Service",
      render: (s: Service) => (
        <div>
          <p className="font-medium text-gray-900">{s.name}</p>
          {s.category_name && (
            <p className="text-xs text-gray-500">{s.category_name}</p>
          )}
        </div>
      ),
    },
    {
      key: "company_name",
      label: "Company",
    },
    {
      key: "status",
      label: "Status",
      render: (s: Service) => (
        <span className={`badge ${STATUS_COLORS[s.status] || ""}`}>
          {s.status}
        </span>
      ),
    },
    {
      key: "expiry_date",
      label: "Expiry Date",
      render: (s: Service) => {
        if (!s.expiry_date) return "—";
        const d = new Date(s.expiry_date);
        const now = new Date();
        const daysLeft = Math.ceil(
          (d.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)
        );
        let cls = "";
        if (daysLeft < 0) cls = "text-red-600 font-medium";
        else if (daysLeft <= 30) cls = "text-orange-600 font-medium";
        return (
          <span className={cls}>
            {d.toLocaleDateString()}
            {daysLeft < 0 && " (Expired)"}
            {daysLeft >= 0 && daysLeft <= 30 && ` (${daysLeft}d left)`}
          </span>
        );
      },
    },
    {
      key: "cost",
      label: "Cost",
      render: (s: Service) =>
        s.cost != null ? `$${Number(s.cost).toFixed(2)}` : "—",
    },
    {
      key: "actions",
      label: "Actions",
      render: (s: Service) => (
        <div className="flex gap-2">
          <button
            className="btn-secondary btn-sm"
            onClick={(e) => {
              e.stopPropagation();
              setEditService(s);
            }}
          >
            Edit
          </button>
          {canDelete && (
            <button
              className="btn-sm text-red-600 hover:bg-red-50 rounded-lg px-2"
              onClick={(e) => {
                e.stopPropagation();
                handleDelete(s);
              }}
            >
              Delete
            </button>
          )}
        </div>
      ),
    },
  ];

  async function handleDelete(s: Service) {
    if (!confirm(`Delete service "${s.name}"?`)) return;
    try {
      await servicesApi.delete(s.id);
      toast.success("Service deleted");
      loadServices();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to delete");
    }
  }

  return (
    <DashboardLayout>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Services</h1>
          <p className="text-gray-500 text-sm mt-1">
            Track subscriptions, AMCs, and service records
          </p>
        </div>
        {canCreate && (
          <button
            className="btn-primary"
            onClick={() => setShowCreateModal(true)}
          >
            + Add Service
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3 mb-4">
        <input
          className="input max-w-xs"
          placeholder="Search services..."
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
        <select
          className="input max-w-[160px]"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All Status</option>
          <option value="active">Active</option>
          <option value="expired">Expired</option>
          <option value="suspended">Suspended</option>
          <option value="pending">Pending</option>
        </select>
        {currentUser && hasMinRole(currentUser, "our_staff") && (
          <select
            className="input max-w-[200px]"
            value={companyFilter}
            onChange={(e) => {
              setCompanyFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Companies</option>
            {companies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        )}
      </div>

      <DataTable
        columns={columns}
        data={services}
        loading={loading}
        emptyMessage="No services found"
        pagination={{ page, totalPages, onPageChange: setPage }}
      />

      {showCreateModal && (
        <ServiceFormModal
          companies={companies}
          categories={categories}
          onClose={() => setShowCreateModal(false)}
          onSuccess={() => {
            setShowCreateModal(false);
            loadServices();
          }}
        />
      )}

      {editService && (
        <ServiceFormModal
          service={editService}
          companies={companies}
          categories={categories}
          currentUser={currentUser}
          onClose={() => setEditService(null)}
          onSuccess={() => {
            setEditService(null);
            loadServices();
          }}
        />
      )}
    </DashboardLayout>
  );
}

function ServiceFormModal({
  service,
  companies,
  categories,
  currentUser,
  onClose,
  onSuccess,
}: {
  service?: Service;
  companies: Company[];
  categories: Category[];
  currentUser?: ReturnType<typeof getCurrentUser>;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const isEdit = !!service;
  const isClientStaff = currentUser?.role === "client_staff";

  const [form, setForm] = useState({
    name: service?.name || "",
    company_id: service?.company_id?.toString() || "",
    category_id: service?.category_id?.toString() || "",
    description: service?.description || "",
    status: service?.status || "active",
    start_date: service?.start_date || "",
    expiry_date: service?.expiry_date || "",
    renewal_date: service?.renewal_date || "",
    cost: service?.cost?.toString() || "",
    notes: service?.notes || "",
  });
  const [saving, setSaving] = useState(false);

  // Pre-set service categories for AGORA ERP
  const serviceTypes = [
    "Antivirus Subscription",
    "Microsoft Email Subscription",
    "Hostinger Email Hosting",
    "Web Hosting",
    "IT AMC Contract",
    "Office 365 Subscription",
    "Website AMC",
    "Vehicle Insurance",
    "Vehicle Registration",
  ];

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const data: Record<string, unknown> = {};
      if (isClientStaff) {
        // Client staff can only update notes
        data.notes = form.notes;
      } else {
        Object.assign(data, {
          ...form,
          company_id: form.company_id ? parseInt(form.company_id) : undefined,
          category_id: form.category_id ? parseInt(form.category_id) : undefined,
          cost: form.cost ? parseFloat(form.cost) : undefined,
        });
      }

      if (isEdit) {
        await servicesApi.update(service!.id, data as Partial<Service>);
        toast.success("Service updated");
      } else {
        await servicesApi.create(data as Partial<Service>);
        toast.success("Service created");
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
      title={isEdit ? `Edit: ${service!.name}` : "Add New Service"}
      size="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {!isClientStaff && (
            <>
              <div>
                <label className="label">Service Name</label>
                <input
                  className="input"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  list="service-types"
                />
                <datalist id="service-types">
                  {serviceTypes.map((s) => (
                    <option key={s} value={s} />
                  ))}
                </datalist>
              </div>
              {!isEdit && (
                <div>
                  <label className="label">Company</label>
                  <select
                    className="input"
                    required
                    value={form.company_id}
                    onChange={(e) =>
                      setForm({ ...form, company_id: e.target.value })
                    }
                  >
                    <option value="">Select company...</option>
                    {companies.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="label">Category</label>
                <select
                  className="input"
                  value={form.category_id}
                  onChange={(e) =>
                    setForm({ ...form, category_id: e.target.value })
                  }
                >
                  <option value="">No category</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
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
                  <option value="pending">Pending</option>
                  <option value="expired">Expired</option>
                  <option value="suspended">Suspended</option>
                </select>
              </div>
              <div>
                <label className="label">Start Date</label>
                <input
                  className="input"
                  type="date"
                  value={form.start_date}
                  onChange={(e) =>
                    setForm({ ...form, start_date: e.target.value })
                  }
                />
              </div>
              <div>
                <label className="label">Expiry Date</label>
                <input
                  className="input"
                  type="date"
                  value={form.expiry_date}
                  onChange={(e) =>
                    setForm({ ...form, expiry_date: e.target.value })
                  }
                />
              </div>
              <div>
                <label className="label">Renewal Date</label>
                <input
                  className="input"
                  type="date"
                  value={form.renewal_date}
                  onChange={(e) =>
                    setForm({ ...form, renewal_date: e.target.value })
                  }
                />
              </div>
              <div>
                <label className="label">Cost</label>
                <input
                  className="input"
                  type="number"
                  step="0.01"
                  min="0"
                  value={form.cost}
                  onChange={(e) => setForm({ ...form, cost: e.target.value })}
                  placeholder="0.00"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="label">Description</label>
                <textarea
                  className="input"
                  rows={2}
                  value={form.description}
                  onChange={(e) =>
                    setForm({ ...form, description: e.target.value })
                  }
                />
              </div>
            </>
          )}
          <div className="sm:col-span-2">
            <label className="label">Notes</label>
            <textarea
              className="input"
              rows={3}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Add any notes..."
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
              ? "Update Service"
              : "Add Service"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
