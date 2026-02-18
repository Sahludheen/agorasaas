const API_BASE = process.env.NEXT_PUBLIC_API_URL || '/api';

interface ApiResponse<T = unknown> {
  success: boolean;
  message: string;
  data: T;
  pagination?: {
    total: number;
    page: number;
    per_page: number;
    total_pages: number;
  };
}

class ApiError extends Error {
  status: number;
  errors?: string[];

  constructor(message: string, status: number, errors?: string[]) {
    super(message);
    this.status = status;
    this.errors = errors;
  }
}

function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('access_token');
}

async function request<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<ApiResponse<T>> {
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers,
  });

  const data = await res.json();

  if (!res.ok) {
    if (res.status === 401) {
      // Try refresh token
      const refreshed = await refreshToken();
      if (refreshed) {
        headers['Authorization'] = `Bearer ${getToken()}`;
        const retry = await fetch(`${API_BASE}${endpoint}`, { ...options, headers });
        const retryData = await retry.json();
        if (!retry.ok) throw new ApiError(retryData.message, retry.status, retryData.errors);
        return retryData;
      }
      // Redirect to login
      if (typeof window !== 'undefined') {
        localStorage.removeItem('access_token');
        localStorage.removeItem('refresh_token');
        localStorage.removeItem('user');
        window.location.href = '/login';
      }
    }
    throw new ApiError(data.message, res.status, data.errors);
  }

  return data;
}

async function refreshToken(): Promise<boolean> {
  const refresh = localStorage.getItem('refresh_token');
  if (!refresh) return false;

  try {
    const res = await fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: refresh }),
    });

    if (!res.ok) return false;

    const data = await res.json();
    localStorage.setItem('access_token', data.data.access_token);
    localStorage.setItem('refresh_token', data.data.refresh_token);
    return true;
  } catch {
    return false;
  }
}

// Auth API
export const authApi = {
  login: (email: string, password: string) =>
    request<{
      access_token: string;
      refresh_token: string;
      user: User;
    }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  me: () => request<User>('/auth/me'),

  updateProfile: (data: Partial<User & { current_password?: string; new_password?: string }>) =>
    request('/auth/profile', {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  logout: () => {
    const refresh = localStorage.getItem('refresh_token');
    return request('/auth/logout', {
      method: 'POST',
      body: JSON.stringify({ refresh_token: refresh }),
    });
  },
};

// Users API
export const usersApi = {
  list: (params?: Record<string, string>) => {
    const qs = params ? '?' + new URLSearchParams(params).toString() : '';
    return request<User[]>(`/users${qs}`);
  },
  get: (id: number) => request<User>(`/users/${id}`),
  create: (data: CreateUserData) =>
    request<User>('/users', { method: 'POST', body: JSON.stringify(data) }),
  update: (id: number, data: Partial<User & { password?: string }>) =>
    request<User>(`/users/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  delete: (id: number) =>
    request(`/users/${id}`, { method: 'DELETE' }),
};

// Companies API
export const companiesApi = {
  list: (params?: Record<string, string>) => {
    const qs = params ? '?' + new URLSearchParams(params).toString() : '';
    return request<Company[]>(`/companies${qs}`);
  },
  get: (id: number) => request<Company>(`/companies/${id}`),
  create: (data: Partial<Company>) =>
    request<Company>('/companies', { method: 'POST', body: JSON.stringify(data) }),
  update: (id: number, data: Partial<Company>) =>
    request<Company>(`/companies/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  delete: (id: number) =>
    request(`/companies/${id}`, { method: 'DELETE' }),
};

// Services API
export const servicesApi = {
  list: (params?: Record<string, string>) => {
    const qs = params ? '?' + new URLSearchParams(params).toString() : '';
    return request<Service[]>(`/services${qs}`);
  },
  get: (id: number) => request<Service>(`/services/${id}`),
  create: (data: Partial<Service>) =>
    request<Service>('/services', { method: 'POST', body: JSON.stringify(data) }),
  update: (id: number, data: Partial<Service>) =>
    request<Service>(`/services/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  delete: (id: number) =>
    request(`/services/${id}`, { method: 'DELETE' }),
};

// Categories API
export const categoriesApi = {
  list: () => request<Category[]>('/categories'),
  create: (data: { name: string; description?: string }) =>
    request<Category>('/categories', { method: 'POST', body: JSON.stringify(data) }),
};

// Assignments API
export const assignmentsApi = {
  list: (params?: Record<string, string>) => {
    const qs = params ? '?' + new URLSearchParams(params).toString() : '';
    return request<Assignment[]>(`/assignments${qs}`);
  },
  create: (data: { staff_id: number; company_id: number }) =>
    request('/assignments', { method: 'POST', body: JSON.stringify(data) }),
  delete: (id: number) =>
    request(`/assignments/${id}`, { method: 'DELETE' }),
};

// Dashboard API
export const dashboardApi = {
  get: () => request<DashboardData>('/dashboard'),
  reports: (type: string, params?: Record<string, string>) => {
    const qs = new URLSearchParams({ type, ...params }).toString();
    return request<unknown[]>(`/reports?${qs}`);
  },
};

// Types
export interface User {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  company_id: number | null;
  company_name: string | null;
  phone: string | null;
  avatar_url: string | null;
  status: string;
  last_login: string | null;
  created_at: string;
}

export type UserRole = 'super_admin' | 'admin' | 'our_staff' | 'client_admin' | 'client_staff';

export interface CreateUserData {
  name: string;
  email: string;
  password: string;
  role: UserRole;
  company_id?: number;
  phone?: string;
}

export interface Company {
  id: number;
  name: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  logo_url: string | null;
  status: string;
  subscription_plan: string | null;
  subscription_start: string | null;
  subscription_end: string | null;
  user_count?: number;
  service_count?: number;
  created_at: string;
}

export interface Service {
  id: number;
  company_id: number;
  company_name: string;
  category_id: number | null;
  category_name: string | null;
  name: string;
  description: string | null;
  status: string;
  start_date: string | null;
  expiry_date: string | null;
  renewal_date: string | null;
  cost: number | null;
  notes: string | null;
  created_by: number | null;
  created_by_name: string | null;
  created_at: string;
}

export interface Category {
  id: number;
  name: string;
  description: string | null;
  status: string;
}

export interface Assignment {
  id: number;
  staff_id: number;
  company_id: number;
  staff_name: string;
  staff_email: string;
  company_name: string;
  assigned_by_name: string;
  assigned_at: string;
}

export interface DashboardData {
  total_companies?: number;
  active_companies?: number;
  total_users?: number;
  total_services?: number;
  active_services?: number;
  expiring_soon?: number;
  assigned_companies?: number;
  client_users?: number;
  staff_count?: number;
  users_by_role?: { role: string; count: number }[];
  recent_activity?: {
    id: number;
    user_name: string;
    action: string;
    entity_type: string;
    created_at: string;
  }[];
}

export { ApiError };
