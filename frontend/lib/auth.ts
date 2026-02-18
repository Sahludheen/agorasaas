import { User, UserRole } from './api';

export function getCurrentUser(): User | null {
  if (typeof window === 'undefined') return null;
  const stored = localStorage.getItem('user');
  if (!stored) return null;
  try {
    return JSON.parse(stored);
  } catch {
    return null;
  }
}

export function isLoggedIn(): boolean {
  return !!localStorage.getItem('access_token');
}

export function logout(): void {
  localStorage.removeItem('access_token');
  localStorage.removeItem('refresh_token');
  localStorage.removeItem('user');
  window.location.href = '/login';
}

export function setAuthData(accessToken: string, refreshToken: string, user: User): void {
  localStorage.setItem('access_token', accessToken);
  localStorage.setItem('refresh_token', refreshToken);
  localStorage.setItem('user', JSON.stringify(user));
}

// Role display names
export const ROLE_LABELS: Record<UserRole, string> = {
  super_admin: 'Super Admin',
  admin: 'Admin',
  our_staff: 'Our Staff',
  client_admin: 'Client Admin',
  client_staff: 'Client Staff',
};

// Role hierarchy level
export const ROLE_LEVEL: Record<UserRole, number> = {
  client_staff: 1,
  client_admin: 2,
  our_staff: 3,
  admin: 4,
  super_admin: 5,
};

// Role badge colors
export const ROLE_COLORS: Record<UserRole, string> = {
  super_admin: 'bg-purple-100 text-purple-800',
  admin: 'bg-blue-100 text-blue-800',
  our_staff: 'bg-green-100 text-green-800',
  client_admin: 'bg-orange-100 text-orange-800',
  client_staff: 'bg-gray-100 text-gray-800',
};

// Check if user has a minimum role level
export function hasMinRole(user: User | null, minRole: UserRole): boolean {
  if (!user) return false;
  return ROLE_LEVEL[user.role] >= ROLE_LEVEL[minRole];
}

// Check if user is an internal (AGORA) user
export function isInternalUser(user: User | null): boolean {
  if (!user) return false;
  return ['super_admin', 'admin', 'our_staff'].includes(user.role);
}

// Get roles the current user can create
export function getCreatableRoles(role: UserRole): UserRole[] {
  switch (role) {
    case 'super_admin':
      return ['admin', 'our_staff', 'client_admin', 'client_staff'];
    case 'admin':
      return ['our_staff', 'client_admin', 'client_staff'];
    case 'our_staff':
      return ['client_admin', 'client_staff'];
    case 'client_admin':
      return ['client_staff'];
    default:
      return [];
  }
}

// Status badge colors
export const STATUS_COLORS: Record<string, string> = {
  active: 'bg-green-100 text-green-800',
  suspended: 'bg-red-100 text-red-800',
  inactive: 'bg-gray-100 text-gray-800',
  expired: 'bg-red-100 text-red-800',
  pending: 'bg-yellow-100 text-yellow-800',
};
