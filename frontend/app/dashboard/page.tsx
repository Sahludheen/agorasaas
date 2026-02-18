"use client";

import { useEffect, useState } from "react";
import DashboardLayout from "@/components/DashboardLayout";
import { dashboardApi, DashboardData } from "@/lib/api";
import { getCurrentUser, ROLE_LABELS, hasMinRole, isInternalUser } from "@/lib/auth";
import toast from "react-hot-toast";

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const user = getCurrentUser();

  useEffect(() => {
    loadDashboard();
  }, []);

  async function loadDashboard() {
    try {
      const res = await dashboardApi.get();
      setData(res.data);
    } catch {
      toast.error("Failed to load dashboard");
    } finally {
      setLoading(false);
    }
  }

  return (
    <DashboardLayout>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
        <p className="text-gray-500 mt-1">
          Welcome back, {user?.name}
          {user && (
            <span className="text-gray-400"> ({ROLE_LABELS[user.role]})</span>
          )}
        </p>
      </div>

      {loading ? (
        <div className="flex justify-center py-20">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div>
        </div>
      ) : data ? (
        <div className="space-y-6">
          {/* Stats Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Super Admin / Admin stats */}
            {user && hasMinRole(user, "admin") && (
              <>
                <StatCard
                  label="Total Companies"
                  value={data.total_companies ?? 0}
                  sub={`${data.active_companies ?? 0} active`}
                  color="blue"
                />
                <StatCard
                  label="Total Users"
                  value={data.total_users ?? 0}
                  color="purple"
                />
                <StatCard
                  label="Total Services"
                  value={data.total_services ?? 0}
                  sub={`${data.active_services ?? 0} active`}
                  color="green"
                />
                <StatCard
                  label="Expiring Soon"
                  value={data.expiring_soon ?? 0}
                  sub="Next 30 days"
                  color="red"
                />
              </>
            )}

            {/* Our Staff stats */}
            {user?.role === "our_staff" && (
              <>
                <StatCard
                  label="Assigned Companies"
                  value={data.assigned_companies ?? 0}
                  color="blue"
                />
                <StatCard
                  label="Client Users"
                  value={data.client_users ?? 0}
                  color="purple"
                />
                <StatCard
                  label="Total Services"
                  value={data.total_services ?? 0}
                  color="green"
                />
                <StatCard
                  label="Expiring Soon"
                  value={data.expiring_soon ?? 0}
                  sub="Next 30 days"
                  color="red"
                />
              </>
            )}

            {/* Client Admin stats */}
            {user?.role === "client_admin" && (
              <>
                <StatCard
                  label="Staff Members"
                  value={data.staff_count ?? 0}
                  color="purple"
                />
                <StatCard
                  label="Total Services"
                  value={data.total_services ?? 0}
                  sub={`${data.active_services ?? 0} active`}
                  color="green"
                />
                <StatCard
                  label="Expiring Soon"
                  value={data.expiring_soon ?? 0}
                  sub="Next 30 days"
                  color="red"
                />
              </>
            )}

            {/* Client Staff stats */}
            {user?.role === "client_staff" && (
              <>
                <StatCard
                  label="Total Services"
                  value={data.total_services ?? 0}
                  color="green"
                />
                <StatCard
                  label="Active Services"
                  value={data.active_services ?? 0}
                  color="blue"
                />
              </>
            )}
          </div>

          {/* Users by Role (Admin+) */}
          {data.users_by_role && data.users_by_role.length > 0 && (
            <div className="card">
              <h2 className="text-lg font-semibold mb-4">Users by Role</h2>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                {data.users_by_role.map((r) => (
                  <div
                    key={r.role}
                    className="text-center p-3 bg-gray-50 rounded-lg"
                  >
                    <p className="text-2xl font-bold text-gray-900">
                      {r.count}
                    </p>
                    <p className="text-xs text-gray-500 mt-1">
                      {ROLE_LABELS[r.role as keyof typeof ROLE_LABELS] ??
                        r.role}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Recent Activity (Admin+) */}
          {data.recent_activity && data.recent_activity.length > 0 && (
            <div className="card">
              <h2 className="text-lg font-semibold mb-4">Recent Activity</h2>
              <div className="space-y-3">
                {data.recent_activity.map((a) => (
                  <div
                    key={a.id}
                    className="flex items-center justify-between py-2 border-b border-gray-50 last:border-0"
                  >
                    <div>
                      <span className="font-medium text-sm">
                        {a.user_name}
                      </span>
                      <span className="text-sm text-gray-500 ml-2">
                        {a.action.replace(/_/g, " ")} ({a.entity_type})
                      </span>
                    </div>
                    <span className="text-xs text-gray-400">
                      {new Date(a.created_at).toLocaleDateString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Quick Info for internal users */}
          {user && isInternalUser(user) && (
            <div className="card bg-primary-50 border-primary-200">
              <h3 className="font-semibold text-primary-800 mb-2">
                Service Categories Managed
              </h3>
              <div className="flex flex-wrap gap-2">
                {[
                  "Antivirus",
                  "Microsoft Email",
                  "Hostinger Email",
                  "Web Hosting",
                  "IT AMC",
                  "Office 365",
                  "Website AMC",
                  "Vehicle Insurance",
                  "Vehicle Registration",
                ].map((s) => (
                  <span
                    key={s}
                    className="badge bg-white text-primary-700 border border-primary-200"
                  >
                    {s}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="card text-center py-12 text-gray-500">
          Failed to load dashboard data
        </div>
      )}
    </DashboardLayout>
  );
}

function StatCard({
  label,
  value,
  sub,
  color,
}: {
  label: string;
  value: number;
  sub?: string;
  color: "blue" | "green" | "red" | "purple";
}) {
  const colors = {
    blue: "bg-blue-50 text-blue-700",
    green: "bg-green-50 text-green-700",
    red: "bg-red-50 text-red-700",
    purple: "bg-purple-50 text-purple-700",
  };

  return (
    <div className="card">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-gray-600">{label}</p>
        <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${colors[color]}`}>
          <span className="text-sm font-bold">#</span>
        </div>
      </div>
      <p className="text-3xl font-bold text-gray-900 mt-2">{value}</p>
      {sub && <p className="text-xs text-gray-500 mt-1">{sub}</p>}
    </div>
  );
}
