// Typed client for the AjoRing API, staff (admin-panel) surface. One place that
// knows the wire format: base URL, JSON shapes, and the RFC 9457 ProblemDetail
// error body with a stable `code`. UI code calls these functions, never fetch.

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8080/api/v1";

// --- Wire types (mirror the backend DTOs) ---

export interface TokenResponse {
  accessToken: string;
  tokenType: string;
  expiresIn: number;
  refreshToken: string;
}

export interface UserResponse {
  id: number;
  email: string;
  phone: string | null;
  status: string;
  roles: string[];
  createdAt: string;
}

export type KycStatus = "PENDING" | "APPROVED" | "REJECTED";
export const KYC_STATUSES: KycStatus[] = ["PENDING", "APPROVED", "REJECTED"];

export type KycDocumentType =
  | "NATIONAL_ID"
  | "PASSPORT"
  | "DRIVERS_LICENSE"
  | "UTILITY_BILL"
  | "PHOTO";

export interface MemberResponse {
  id: number;
  publicId: string;
  memberNo: string;
  userId: number;
  firstName: string;
  lastName: string;
  dateOfBirth: string | null;
  address: string | null;
  bvnMasked: string | null;
  kycStatus: KycStatus;
  rejectionReason: string | null;
  reviewedBy: number | null;
  reviewedAt: string | null;
  createdAt: string;
}

export interface KycDocumentResponse {
  id: number;
  type: KycDocumentType;
  originalName: string;
  contentType: string;
  sizeBytes: number;
  uploadedAt: string;
}

export interface PageResponse<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

/** Mirrors the backend error body. UI switches on `code`, never on `detail`. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly detail: string;
  readonly errors?: Record<string, string>;

  constructor(status: number, code: string, detail: string, errors?: Record<string, string>) {
    super(detail || code);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.detail = detail;
    this.errors = errors;
  }
}

interface RequestOptions {
  method?: string;
  body?: unknown;
  accessToken?: string | null;
  /** Sent as the Idempotency-Key header so a retried write runs exactly once. */
  idempotencyKey?: string;
}

async function parseError(response: Response, data: unknown): Promise<never> {
  const d = (data ?? {}) as { code?: string; detail?: string; errors?: Record<string, string> };
  throw new ApiError(response.status, d.code ?? "UNKNOWN", d.detail ?? response.statusText, d.errors);
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = "GET", body, accessToken, idempotencyKey } = options;

  const headers: Record<string, string> = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (accessToken) headers["Authorization"] = `Bearer ${accessToken}`;
  if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, "NETWORK_ERROR", "Could not reach the server. Is the API running?");
  }

  if (response.status === 204) return undefined as T;

  const text = await response.text();
  const data = text ? JSON.parse(text) : null;
  if (!response.ok) await parseError(response, data);
  return data as T;
}

export const authApi = {
  login: (email: string, password: string) =>
    request<TokenResponse>("/auth/login", { method: "POST", body: { email, password } }),

  refresh: (refreshToken: string) =>
    request<TokenResponse>("/auth/refresh", { method: "POST", body: { refreshToken } }),

  logout: (refreshToken: string) =>
    request<void>("/auth/logout", { method: "POST", body: { refreshToken } }),

  me: (accessToken: string) => request<UserResponse>("/auth/me", { accessToken }),

  changePassword: (accessToken: string, currentPassword: string, newPassword: string) =>
    request<void>("/auth/change-password", {
      method: "POST",
      accessToken,
      body: { currentPassword, newPassword },
    }),

  requestPasswordReset: (email: string) =>
    request<void>("/auth/password-reset/request", { method: "POST", body: { email } }),

  confirmPasswordReset: (token: string, newPassword: string) =>
    request<void>("/auth/password-reset/confirm", {
      method: "POST",
      body: { token, newPassword },
    }),
};

export const staffApi = {
  listMembers: (accessToken: string, status: KycStatus | null, page: number) => {
    const params = new URLSearchParams({ page: String(page), size: "20", sort: "createdAt,desc" });
    if (status) params.set("status", status);
    return request<PageResponse<MemberResponse>>(`/members?${params.toString()}`, { accessToken });
  },

  getMember: (accessToken: string, id: string) =>
    request<MemberResponse>(`/members/${id}`, { accessToken }),

  approve: (accessToken: string, id: string) =>
    request<MemberResponse>(`/members/${id}/approval`, { method: "POST", accessToken }),

  reject: (accessToken: string, id: string, reason: string) =>
    request<MemberResponse>(`/members/${id}/rejection`, {
      method: "POST",
      accessToken,
      body: { reason },
    }),

  listDocuments: (accessToken: string, memberId: string) =>
    request<KycDocumentResponse[]>(`/members/${memberId}/kyc-documents`, { accessToken }),

  downloadDocument: async (accessToken: string, memberId: string, documentId: number): Promise<Blob> => {
    let response: Response;
    try {
      response = await fetch(
        `${API_BASE_URL}/members/${memberId}/kyc-documents/${documentId}/content`,
        { headers: { Authorization: `Bearer ${accessToken}` } },
      );
    } catch {
      throw new ApiError(0, "NETWORK_ERROR", "Could not reach the server. Is the API running?");
    }
    if (!response.ok) {
      const text = await response.text();
      await parseError(response, text ? JSON.parse(text) : null);
    }
    return response.blob();
  },

  // --- accounts & teller (milestones 3-4) ---

  listMemberAccounts: (accessToken: string, memberId: string) =>
    request<PageResponse<AccountResponse>>(`/accounts/member/${memberId}`, { accessToken }),

  statement: (accessToken: string, accountId: string, page = 0, size = 10) =>
    request<PageResponse<StatementLine>>(`/accounts/${accountId}/statement?page=${page}&size=${size}`, {
      accessToken,
    }),

  deposit: (accessToken: string, accountId: string, amount: number, narration: string | null, idempotencyKey: string) =>
    request<TransactionReceipt>(`/accounts/${accountId}/deposit`, {
      method: "POST",
      accessToken,
      body: { amount, narration },
      idempotencyKey,
    }),

  withdraw: (accessToken: string, accountId: string, amount: number, narration: string | null, idempotencyKey: string) =>
    request<TransactionReceipt>(`/accounts/${accountId}/withdrawal`, {
      method: "POST",
      accessToken,
      body: { amount, narration },
      idempotencyKey,
    }),

  // --- loans (milestone 5) ---

  listLoans: (accessToken: string, status: LoanStatus | null, page: number) => {
    const params = new URLSearchParams({ page: String(page), size: "20" });
    if (status) params.set("status", status);
    return request<PageResponse<LoanResponse>>(`/loans/all?${params.toString()}`, { accessToken });
  },

  getLoan: (accessToken: string, id: string) =>
    request<LoanResponse>(`/loans/${id}`, { accessToken }),

  approveLoan: (accessToken: string, id: string) =>
    request<LoanResponse>(`/loans/${id}/approve`, { method: "POST", accessToken }),

  rejectLoan: (accessToken: string, id: string, reason: string) =>
    request<LoanResponse>(`/loans/${id}/reject`, { method: "POST", accessToken, body: { reason } }),

  disburseLoan: (accessToken: string, id: string, idempotencyKey: string) =>
    request<LoanResponse>(`/loans/${id}/disburse`, { method: "POST", accessToken, idempotencyKey }),

  // --- withdrawals (request & approval workflow) ---

  listWithdrawals: (accessToken: string, status: WithdrawalStatus | null, page: number) => {
    const params = new URLSearchParams({ page: String(page), size: "20" });
    if (status) params.set("status", status);
    return request<PageResponse<WithdrawalResponse>>(`/withdrawals/all?${params.toString()}`, { accessToken });
  },

  approveWithdrawal: (accessToken: string, id: number, idempotencyKey: string) =>
    request<WithdrawalResponse>(`/withdrawals/${id}/approve`, { method: "POST", accessToken, idempotencyKey }),

  rejectWithdrawal: (accessToken: string, id: number, reason: string) =>
    request<WithdrawalResponse>(`/withdrawals/${id}/reject`, { method: "POST", accessToken, body: { reason } }),

  // --- broadcasts (member messaging) ---

  listBroadcasts: (accessToken: string, page = 0) =>
    request<PageResponse<BroadcastResponse>>(`/broadcasts?page=${page}&size=20`, { accessToken }),

  sendBroadcast: (accessToken: string, input: CreateBroadcastInput) =>
    request<BroadcastResponse>("/broadcasts", { method: "POST", accessToken, body: input }),

  listScheduledBroadcasts: (accessToken: string) =>
    request<ScheduledBroadcastResponse[]>("/broadcasts/scheduled", { accessToken }),

  createScheduledBroadcast: (accessToken: string, input: CreateScheduledBroadcastInput) =>
    request<ScheduledBroadcastResponse>("/broadcasts/scheduled", { method: "POST", accessToken, body: input }),

  toggleScheduledBroadcast: (accessToken: string, id: number, active: boolean) =>
    request<ScheduledBroadcastResponse>(`/broadcasts/scheduled/${id}/toggle?active=${active}`, {
      method: "POST",
      accessToken,
    }),

  deleteScheduledBroadcast: (accessToken: string, id: number) =>
    request<void>(`/broadcasts/scheduled/${id}`, { method: "DELETE", accessToken }),

  // --- reports & audit (milestone 6) ---

  trialBalance: (accessToken: string) =>
    request<TrialBalanceResponse>("/reports/trial-balance", { accessToken }),

  memberPortfolio: (accessToken: string) =>
    request<MemberPortfolioReport>("/reports/members", { accessToken }),

  loanPortfolio: (accessToken: string) =>
    request<LoanPortfolioReport>("/reports/loans", { accessToken }),

  listAudit: (accessToken: string, filters: AuditFilters, page: number) => {
    const params = new URLSearchParams({ page: String(page), size: "20", sort: "createdAt,desc" });
    if (filters.action) params.set("action", filters.action);
    if (filters.entityType) params.set("entityType", filters.entityType);
    if (filters.actorUserId) params.set("actorUserId", String(filters.actorUserId));
    return request<PageResponse<AuditLogResponse>>(`/audit?${params.toString()}`, { accessToken });
  },

  // --- settings (runtime config) ---

  listSettings: (accessToken: string) => request<AppSetting[]>("/settings", { accessToken }),

  updateSetting: (accessToken: string, key: string, value: string) =>
    request<AppSetting>(`/settings/${encodeURIComponent(key)}`, {
      method: "PUT",
      accessToken,
      body: { value },
    }),

  /** Downloads a report as CSV (trial-balance, members or loans). */
  downloadReportCsv: async (accessToken: string, name: ReportCsv): Promise<Blob> => {
    let response: Response;
    try {
      response = await fetch(`${API_BASE_URL}/reports/${name}.csv`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
    } catch {
      throw new ApiError(0, "NETWORK_ERROR", "Could not reach the server. Is the API running?");
    }
    if (!response.ok) {
      const text = await response.text();
      await parseError(response, text ? JSON.parse(text) : null);
    }
    return response.blob();
  },
};

// --- Accounts & ledger wire types ---

export type AccountType = "SAVINGS" | "SHARES" | "LOAN";
export type AccountStatus = "ACTIVE" | "FROZEN" | "CLOSED";
export type LedgerDirection = "DEBIT" | "CREDIT";
export type TransferType =
  | "DEPOSIT"
  | "WITHDRAWAL"
  | "TRANSFER"
  | "LOAN_DISBURSEMENT"
  | "REPAYMENT"
  | "REVERSAL";

export interface AccountResponse {
  id: number;
  publicId: string;
  accountNo: string;
  type: AccountType;
  currency: string;
  balance: number;
  status: AccountStatus;
  createdAt: string;
}

export interface StatementLine {
  reference: string;
  type: TransferType;
  direction: LedgerDirection;
  amount: number;
  balanceAfter: number;
  narration: string | null;
  postedAt: string;
}

export interface TransactionReceipt {
  reference: string;
  type: TransferType;
  amount: number;
  balance: number;
  postedAt: string;
}

// --- Loan wire types ---

export type LoanStatus =
  | "APPLIED"
  | "APPROVED"
  | "REJECTED"
  | "CANCELLED"
  | "DISBURSED"
  | "CLOSED";
export const LOAN_STATUSES: LoanStatus[] = [
  "APPLIED",
  "APPROVED",
  "DISBURSED",
  "CLOSED",
  "REJECTED",
  "CANCELLED",
];
export type InstallmentStatus = "PENDING" | "PARTIAL" | "PAID";

export interface LoanInstallment {
  installmentNo: number;
  dueDate: string;
  principalDue: number;
  interestDue: number;
  principalPaid: number;
  interestPaid: number;
  status: InstallmentStatus;
}

export interface LoanResponse {
  id: number;
  publicId: string;
  loanNo: string;
  memberId: number;
  accountId: number | null;
  principal: number;
  annualRatePercent: number;
  termMonths: number;
  interestMethod: string;
  purpose: string | null;
  status: LoanStatus;
  totalInterest: number;
  outstandingPrincipal: number;
  outstandingInterest: number;
  totalOutstanding: number;
  rejectionReason: string | null;
  disbursedAt: string | null;
  closedAt: string | null;
  createdAt: string;
  schedule: LoanInstallment[];
}

// --- Withdrawal wire types ---

export type WithdrawalStatus = "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";
export const WITHDRAWAL_STATUSES: WithdrawalStatus[] = ["PENDING", "APPROVED", "REJECTED", "CANCELLED"];

export interface WithdrawalResponse {
  id: number;
  requestNo: string;
  memberId: number;
  accountId: number;
  accountNo: string | null;
  amount: number;
  narration: string | null;
  status: WithdrawalStatus;
  autoApproved: boolean;
  transferReference: string | null;
  rejectionReason: string | null;
  decidedBy: number | null;
  decidedAt: string | null;
  createdAt: string;
}

// --- Reports & audit wire types (milestone 6) ---

export interface TrialBalanceRow {
  account: string;
  generalLedger: boolean;
  debit: number;
  credit: number;
}

export interface TrialBalanceResponse {
  lines: TrialBalanceRow[];
  totalDebit: number;
  totalCredit: number;
  balanced: boolean;
  generatedAt: string;
}

export interface MemberPortfolioReport {
  totalMembers: number;
  pendingKyc: number;
  approvedKyc: number;
  rejectedKyc: number;
  totalSavings: number;
  totalShares: number;
  generatedAt: string;
}

export interface LoanStatusTotals {
  status: LoanStatus;
  count: number;
  outstandingPrincipal: number;
  outstandingInterest: number;
}

export interface LoanPortfolioReport {
  byStatus: LoanStatusTotals[];
  totalLoans: number;
  principalDisbursed: number;
  outstandingPrincipal: number;
  outstandingInterest: number;
  generatedAt: string;
}

export interface AuditLogResponse {
  id: number;
  actorUserId: number | null;
  actorEmail: string | null;
  action: string;
  entityType: string;
  entityId: number | null;
  beforeState: string | null;
  afterState: string | null;
  ip: string | null;
  requestId: string | null;
  createdAt: string;
}

export interface AuditFilters {
  action?: string;
  entityType?: string;
  actorUserId?: number;
}

export type ReportCsv = "trial-balance" | "members" | "loans";

// --- Broadcast wire types (member messaging) ---

export type NotificationCategory = "SYSTEM" | "ANNOUNCEMENT" | "ACCOUNT" | "TRANSACTION" | "LOAN";
export type BroadcastAudience = "ALL_MEMBERS" | "ALL_USERS";

export const BROADCAST_CATEGORIES: NotificationCategory[] = ["ANNOUNCEMENT", "SYSTEM"];
export const BROADCAST_AUDIENCES: BroadcastAudience[] = ["ALL_MEMBERS", "ALL_USERS"];

export interface CreateBroadcastInput {
  title: string;
  body: string;
  category: NotificationCategory;
  audience: BroadcastAudience;
}

export interface BroadcastResponse {
  id: number;
  title: string;
  body: string;
  category: NotificationCategory;
  audience: BroadcastAudience;
  recipientCount: number;
  createdAt: string;
}

export type ScheduleType = "ONCE" | "ANNUAL";

export const SCHEDULE_TYPES: ScheduleType[] = ["ONCE", "ANNUAL"];

export interface CreateScheduledBroadcastInput {
  title: string;
  body: string;
  category: NotificationCategory;
  audience: BroadcastAudience;
  scheduleType: ScheduleType;
  sendOn?: string; // for ONCE: ISO date (yyyy-MM-dd)
  month?: number; // for ANNUAL: 1-12
  day?: number; // for ANNUAL: 1-31
}

export interface ScheduledBroadcastResponse {
  id: number;
  title: string;
  body: string;
  category: NotificationCategory;
  audience: BroadcastAudience;
  scheduleType: ScheduleType;
  sendOn: string | null;
  sendMonth: number | null;
  sendDay: number | null;
  active: boolean;
  lastSentOn: string | null;
  createdAt: string;
}

// --- Settings wire types ---

export type SettingType = "STRING" | "BOOLEAN" | "INTEGER" | "DECIMAL";

export interface AppSetting {
  key: string;
  value: string;
  type: SettingType;
  description: string;
  allowedValues: string[];
}
