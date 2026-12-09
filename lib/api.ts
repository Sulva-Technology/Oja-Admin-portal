/**
 * Oja Admin Portal — API client.
 *
 * Talks directly to the Oja backend (NEXT_PUBLIC_API_URL). Every call carries the admin's
 * short-lived access token; on a 401 the client transparently rotates the refresh token once
 * (single-flight, so parallel requests share one refresh) and replays the request. If the refresh
 * fails the session is cleared and the UI returns to the sign-in screen.
 *
 * Storage note: tokens live in localStorage. The portal ships a strict CSP (see next.config.ts) to
 * keep that safe; moving to httpOnly cookies behind a BFF is the next hardening step.
 */

export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/api/v1').replace(/\/+$/, '');

const ACCESS_KEY = 'oja_admin_access';
const REFRESH_KEY = 'oja_admin_refresh';
export const LOGOUT_EVENT = 'oja:admin-logout';

export class ApiError extends Error {
  constructor(message: string, public status: number, public code?: string) {
    super(message);
  }
}

const isBrowser = () => typeof window !== 'undefined';
const getAccess = () => (isBrowser() ? localStorage.getItem(ACCESS_KEY) : null);
const getRefresh = () => (isBrowser() ? localStorage.getItem(REFRESH_KEY) : null);

export function setTokens(access: string, refresh: string) {
  localStorage.setItem(ACCESS_KEY, access);
  localStorage.setItem(REFRESH_KEY, refresh);
}
export function clearTokens() {
  if (!isBrowser()) return;
  localStorage.removeItem(ACCESS_KEY);
  localStorage.removeItem(REFRESH_KEY);
}
export const hasSession = () => !!getRefresh();

let refreshing: Promise<boolean> | null = null;

async function rotateTokens(): Promise<boolean> {
  const refreshToken = getRefresh();
  if (!refreshToken) return false;
  try {
    const res = await fetch(`${API_URL}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });
    if (!res.ok) return false;
    const data = await res.json();
    setTokens(data.accessToken, data.refreshToken);
    return true;
  } catch {
    return false;
  }
}

function refreshOnce(): Promise<boolean> {
  if (!refreshing) refreshing = rotateTokens().finally(() => { refreshing = null; });
  return refreshing;
}

async function parseError(res: Response): Promise<ApiError> {
  const body = await res.json().catch(() => null);
  const rawMsg = body?.message;
  const message = Array.isArray(rawMsg) ? rawMsg.join(', ') : rawMsg ?? res.statusText ?? 'Request failed';
  return new ApiError(message, res.status, body?.code);
}

type Init = Omit<RequestInit, 'body'> & { json?: unknown };

async function raw(path: string, init: Init = {}, retry = true): Promise<Response> {
  const headers = new Headers(init.headers);
  const token = getAccess();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  let body: string | undefined;
  if (init.json !== undefined) {
    headers.set('Content-Type', 'application/json');
    body = JSON.stringify(init.json);
  }
  const res = await fetch(`${API_URL}${path}`, { ...init, headers, body, cache: 'no-store' });
  if (res.status === 401 && retry && getRefresh() && !path.startsWith('/auth/')) {
    if (await refreshOnce()) return raw(path, init, false);
    clearTokens();
    if (isBrowser()) window.dispatchEvent(new Event(LOGOUT_EVENT));
  }
  return res;
}

async function request<T>(path: string, init: Init = {}): Promise<T> {
  const res = await raw(path, init);
  if (!res.ok) throw await parseError(res);
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

const qs = (params: Record<string, string | number | undefined>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : '';
};

// ─── Types ───────────────────────────────────────────────────────────────────

export type AdminTier = 'super_admin' | 'finance' | 'moderator' | 'support_agent';

export interface Me {
  id: string;
  email: string;
  name: string | null;
  role: 'buyer' | 'worker' | 'admin';
  twoFactorEnabled: boolean;
  adminProfile: { permissionTier: AdminTier } | null;
}

export interface Paged<T> { items: T[]; total: number; page: number; pageSize: number }

export interface Overview {
  totalUsers: number;
  totalWorkers: number;
  totalBuyers: number;
  totalBookings: number;
  completedBookings: number;
  gmv: number;
  totalRevenue: number;
  escrowHeld: number;
  escrowHeldCount: number;
  bookingsByStatus: Record<string, number>;
  pendingVerifications: number;
  openDisputes: number;
  openReports: number;
  failedMoneyMovements: number;
}

export interface Analytics {
  days: number;
  series: { day: string; newUsers: number; bookings: number; gmv: number; revenue: number }[];
  byCategory: { name: string; bookings: number; gmv: number }[];
}

export interface AdminUser {
  id: string;
  email: string;
  name: string | null;
  phone: string | null;
  role: 'buyer' | 'worker' | 'admin';
  suspendedAt: string | null;
  suspendedReason: string | null;
  deletedAt: string | null;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface Verification {
  id: string;
  workerId: string;
  workerName: string;
  email: string;
  phone: string | null;
  skills: string[];
  location: string | null;
  categories: string[];
  status: 'pending' | 'approved' | 'rejected';
  rejectionReason: string | null;
  submittedDate: string | null;
  verifiedAt: string | null;
  hasDocument: boolean;
  documentType: string | null;
}

export interface Party { id: string; name: string | null; email?: string }

export interface AdminTransaction {
  id: string;
  bookingId: string;
  type: 'charge' | 'payout' | 'refund';
  amount: number;
  commission: number;
  status: 'pending' | 'success' | 'failed';
  payoutStatus: string;
  reference: string;
  gatewayRef: string | null;
  failureReason: string | null;
  createdAt: string;
  booking: {
    id: string;
    status: string;
    escrowStatus: string;
    price: number;
    service: { name: string } | null;
    buyer: Party;
    worker: Party;
  };
}

export interface AdminDispute {
  id: string;
  bookingId: string;
  reason: string;
  status: 'open' | 'resolved';
  resolution: 'release' | 'refund' | null;
  resolutionNote: string | null;
  createdAt: string;
  resolvedAt: string | null;
  openedBy: Party & { role: string };
  booking: {
    id: string;
    price: number;
    commission: number;
    status: string;
    escrowStatus: string;
    scheduledDate: string | null;
    service: { name: string } | null;
    buyer: Party;
    worker: Party;
  };
}

export interface AdminReport {
  id: string;
  reason: string;
  context: string;
  status: 'pending' | 'reviewed' | 'dismissed';
  createdAt: string;
  reporter: Party;
  reportedUser: Party & { role: string; suspendedAt: string | null };
}

export interface AdminCategory {
  id: string;
  name: string;
  description: string | null;
  icon: string | null;
  commissionRate: number; // fraction: 0.1 = 10%
  active: boolean;
}

export interface AuditEntry {
  id: string;
  action: string;
  targetType: string;
  targetId: string;
  metadata: Record<string, unknown> | null;
  createdAt: string;
  actor: { name: string | null; email: string };
}

// ─── Auth ────────────────────────────────────────────────────────────────────

export async function login(email: string, password: string, code?: string) {
  const res = await fetch(`${API_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, ...(code ? { code } : {}) }),
  });
  if (!res.ok) throw await parseError(res);
  const data = await res.json();
  if (data.role !== 'admin') {
    // A valid buyer/worker credential must never open the admin console; drop the session we just made.
    await fetch(`${API_URL}/auth/logout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: data.refreshToken }),
    }).catch(() => undefined);
    throw new ApiError('This console is for Oja administrators only.', 403);
  }
  setTokens(data.accessToken, data.refreshToken);
}

export async function logout() {
  const refreshToken = getRefresh();
  try {
    if (refreshToken) await raw('/auth/logout', { method: 'POST', json: { refreshToken } }, false);
  } catch {
    /* the local session is cleared regardless */
  } finally {
    clearTokens();
  }
}

export const getMe = () => request<Me>('/users/me');
export const changePassword = (currentPassword: string, newPassword: string) =>
  request<{ message: string }>('/auth/change-password', { method: 'POST', json: { currentPassword, newPassword } });
export const startTwoFactor = () => request<{ secret: string; otpauthUrl: string; qrCodeDataUrl: string }>('/auth/2fa/enable', { method: 'POST' });
export const confirmTwoFactor = (code: string) => request<{ message: string }>('/auth/2fa/verify', { method: 'POST', json: { code } });
export const disableTwoFactor = (code: string) => request<{ message: string }>('/auth/2fa/disable', { method: 'POST', json: { code } });

// ─── Admin endpoints ─────────────────────────────────────────────────────────

export const getOverview = () => request<Overview>('/admin/overview');
export const getAnalytics = (days = 30) => request<Analytics>(`/admin/analytics${qs({ days })}`);

export const getUsers = (p: { role?: string; status?: string; q?: string; page?: number; limit?: number }) =>
  request<Paged<AdminUser>>(`/admin/users${qs(p)}`);
export const setUserSuspended = (id: string, suspended: boolean, reason?: string) =>
  request<AdminUser>(`/admin/users/${id}/status`, { method: 'PATCH', json: { suspended, reason } });
export const createAdmin = (dto: { email: string; name: string; password: string; tier: AdminTier }) =>
  request<AdminUser>('/admin/admins', { method: 'POST', json: dto });

export const getVerifications = (status: string) => request<Verification[]>(`/admin/verifications${qs({ status })}`);
export const reviewVerification = (userId: string, status: 'approved' | 'rejected', reason?: string) =>
  request<{ id: string; status: string }>(`/admin/verifications/${userId}`, { method: 'PATCH', json: { status, reason } });
/** The KYC document needs the Bearer header, so it is fetched as a blob and shown via an object URL. */
export async function getVerificationDocument(userId: string): Promise<{ url: string; type: string }> {
  const res = await raw(`/admin/verifications/${userId}/document`);
  if (!res.ok) throw await parseError(res);
  const blob = await res.blob();
  return { url: URL.createObjectURL(blob), type: blob.type };
}

export const getTransactions = (p: { type?: string; status?: string; page?: number; limit?: number }) =>
  request<Paged<AdminTransaction>>(`/admin/transactions${qs(p)}`);
export const retryTransaction = (id: string) => request<AdminTransaction>(`/admin/transactions/${id}/retry`, { method: 'POST' });

export const getDisputes = (status?: string) => request<AdminDispute[]>(`/admin/disputes${qs({ status })}`);
export const resolveDispute = (id: string, resolution: 'release' | 'refund', note: string) =>
  request<AdminDispute>(`/admin/disputes/${id}/resolve`, { method: 'PATCH', json: { resolution, note } });

export const getReports = (status?: string) => request<AdminReport[]>(`/admin/reports${qs({ status })}`);
export const reviewReport = (id: string, status: 'reviewed' | 'dismissed') =>
  request<{ id: string; status: string }>(`/admin/reports/${id}`, { method: 'PATCH', json: { status } });

export const getCategories = () => request<AdminCategory[]>('/admin/categories');
export const createCategory = (dto: { name: string; description?: string; commissionRate?: number }) =>
  request<AdminCategory>('/admin/categories', { method: 'POST', json: dto });
export const updateCategory = (id: string, dto: Partial<Pick<AdminCategory, 'name' | 'description' | 'commissionRate' | 'active'>>) =>
  request<AdminCategory>(`/admin/categories/${id}`, { method: 'PATCH', json: dto });
export const deleteCategory = (id: string) => request<{ deactivated: boolean }>(`/admin/categories/${id}`, { method: 'DELETE' });

export const getAuditLog = (page = 1) => request<Paged<AuditEntry>>(`/admin/audit-log${qs({ page, limit: 25 })}`);
