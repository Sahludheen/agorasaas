"use client";

import { useEffect, useState, useCallback } from "react";
import DashboardLayout from "@/components/DashboardLayout";
import DataTable from "@/components/DataTable";
import Modal from "@/components/Modal";
import {
  usersApi,
  companiesApi,
  User,
  Company,
  CreateUserData,
  UserRole,
  ApiError,
} from "@/lib/api";
import {
  getCurrentUser,
  ROLE_LABELS,
  ROLE_COLORS,
  STATUS_COLORS,
  getCreatableRoles,
} from "@/lib/auth";
import toast from "react-hot-toast";

export default function UsersPage() {
  const currentUser = getCurrentUser();
  const [users, setUsers] = useState<User[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editUser, setEditUser] = useState<User | null>(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, string> = { page: String(page) };
      if (search) params.search = search;
      if (roleFilter) params.role = roleFilter;
      const res = await usersApi.list(params);
      setUsers(res.data);
      if (res.pagination) setTotalPages(res.pagination.total_pages);
    } catch {
      toast.error("Failed to load users");
    } finally {
      setLoading(false);
    }
  }, [page, search, roleFilter]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  useEffect(() => {
    companiesApi.list().then((r) => setCompanies(r.data)).catch(() => {});
  }, []);

  const creatableRoles = currentUser ? getCreatableRoles(currentUser.role) : [];

  const columns = [
    {
      key: "name",
      label: "Name",
      render: (u: User) => (
        <div>
          <p className="font-medium text-gray-900">{u.name}</p>
          <p className="text-xs text-gray-500">{u.email}</p>
        </div>
      ),
    },
    {
      key: "role",
      label: "Role",
      render: (u: User) => (
        <span className={`badge ${ROLE_COLORS[u.role]}`}>
          {ROLE_LABELS[u.role]}
        </span>
      ),
    },
    {
      key: "company_name",
      label: "Company",
      render: (u: User) => u.company_name || "—",
    },
    {
      key: "status",
      label: "Status",
      render: (u: User) => (
        <span className={`badge ${STATUS_COLORS[u.status] || ""}`}>
          {u.status}
        </span>
      ),
    },
    {
      key: "last_login",
      label: "Last Login",
      render: (u: User) =>
        u.last_login ? new Date(u.last_login).toLocaleDateString() : "Never",
    },
    {
      key: "actions",
      label: "Actions",
      render: (u: User) => (
        <div className="flex gap-2">
          <button
            className="btn-secondary btn-sm"
            onClick={(e) => {
              e.stopPropagation();
              setEditUser(u);
            }}
          >
            Edit
          </button>
          {currentUser && u.id !== currentUser.id && (
            <button
              className="btn-sm text-red-600 hover:bg-red-50 rounded-lg px-2"
              onClick={(e) => {
                e.stopPropagation();
                handleDelete(u);
              }}
            >
              Delete
            </button>
          )}
        </div>
      ),
    },
  ];

  async function handleDelete(u: User) {
    if (!confirm(`Delete user "${u.name}"? This cannot be undone.`)) return;
    try {
      await usersApi.delete(u.id);
      toast.success("User deleted");
      loadUsers();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to delete");
    }
  }

  return (
    <DashboardLayout>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Users</h1>
          <p className="text-gray-500 text-sm mt-1">
            Manage user accounts and permissions
          </p>
        </div>
        {creatableRoles.length > 0 && (
          <button
            className="btn-primary"
            onClick={() => setShowCreateModal(true)}
          >
            + Add User
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3 mb-4">
        <input
          className="input max-w-xs"
          placeholder="Search by name or email..."
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
        <select
          className="input max-w-[180px]"
          value={roleFilter}
          onChange={(e) => {
            setRoleFilter(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All Roles</option>
          {Object.entries(ROLE_LABELS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </div>

      <DataTable
        columns={columns}
        data={users}
        loading={loading}
        emptyMessage="No users found"
        pagination={{ page, totalPages, onPageChange: setPage }}
      />

      {/* Create User Modal */}
      {showCreateModal && (
        <UserFormModal
          companies={companies}
          creatableRoles={creatableRoles}
          currentUser={currentUser}
          onClose={() => setShowCreateModal(false)}
          onSuccess={() => {
            setShowCreateModal(false);
            loadUsers();
          }}
        />
      )}

      {/* Edit User Modal */}
      {editUser && (
        <UserFormModal
          user={editUser}
          companies={companies}
          creatableRoles={creatableRoles}
          currentUser={currentUser}
          onClose={() => setEditUser(null)}
          onSuccess={() => {
            setEditUser(null);
            loadUsers();
          }}
        />
      )}
    </DashboardLayout>
  );
}

function UserFormModal({
  user,
  companies,
  creatableRoles,
  currentUser,
  onClose,
  onSuccess,
}: {
  user?: User;
  companies: Company[];
  creatableRoles: UserRole[];
  currentUser: User | null;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const isEdit = !!user;
  const [form, setForm] = useState({
    name: user?.name || "",
    email: user?.email || "",
    password: "",
    role: user?.role || creatableRoles[0] || "client_staff",
    company_id: user?.company_id?.toString() || "",
    phone: user?.phone || "",
    status: user?.status || "active",
  });
  const [saving, setSaving] = useState(false);

  const needsCompany = ["client_admin", "client_staff"].includes(form.role);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);

    try {
      if (isEdit) {
        const data: Record<string, unknown> = {
          name: form.name,
          phone: form.phone,
          status: form.status,
        };
        if (form.password) data.password = form.password;
        if (currentUser && ["super_admin", "admin"].includes(currentUser.role)) {
          data.role = form.role;
          data.company_id = form.company_id ? parseInt(form.company_id) : null;
        }
        await usersApi.update(user!.id, data as Partial<User & { password: string }>);
        toast.success("User updated");
      } else {
        const data: CreateUserData = {
          name: form.name,
          email: form.email,
          password: form.password,
          role: form.role as UserRole,
          phone: form.phone,
        };
        if (needsCompany && form.company_id) {
          data.company_id = parseInt(form.company_id);
        }
        await usersApi.create(data);
        toast.success("User created");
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
      title={isEdit ? `Edit User: ${user!.name}` : "Create New User"}
      size="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="label">Full Name</label>
            <input
              className="input"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </div>
          <div>
            <label className="label">Email</label>
            <input
              className="input"
              type="email"
              required
              disabled={isEdit}
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </div>
          <div>
            <label className="label">
              {isEdit ? "New Password (leave blank to keep)" : "Password"}
            </label>
            <input
              className="input"
              type="password"
              required={!isEdit}
              minLength={8}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              placeholder={isEdit ? "Leave blank to keep" : "Min 8 characters"}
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
          <div>
            <label className="label">Role</label>
            <select
              className="input"
              value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value as UserRole })}
            >
              {isEdit && (
                <option value={user!.role}>{ROLE_LABELS[user!.role]}</option>
              )}
              {creatableRoles.map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABELS[r]}
                </option>
              ))}
            </select>
          </div>
          {needsCompany && (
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
          {isEdit && (
            <div>
              <label className="label">Status</label>
              <select
                className="input"
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
              >
                <option value="active">Active</option>
                <option value="suspended">Suspended</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
          )}
        </div>

        <div className="flex justify-end gap-3 pt-4 border-t">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving ? "Saving..." : isEdit ? "Update User" : "Create User"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
