"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  PiggyBank,
  Wallet,
  Landmark,
  ReceiptText,
} from "lucide-react";
import {
  staffApi,
  type AccountResponse,
  type AccountType,
  type KycDocumentResponse,
  type KycDocumentType,
  type MemberResponse,
  type StatementLine,
  type TransactionReceipt,
} from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { toFormError } from "@/lib/errors";
import { AppShell } from "@/components/AppShell";
import { Alert, Badge, Button, Card, Field, IconChip, Input, PageLoader, Spinner, Textarea } from "@/components/ui";
import { accountNo as fmtNo, dateTime, naira } from "@/lib/format";

const TYPE_LABELS: Record<KycDocumentType, string> = {
  NATIONAL_ID: "National ID",
  PASSPORT: "Passport",
  DRIVERS_LICENSE: "Driver's licence",
  UTILITY_BILL: "Utility bill",
  PHOTO: "Photograph",
};

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function Detail({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-muted">{label}</dt>
      <dd className="mt-0.5 text-sm font-medium text-fg">{value || "-"}</dd>
    </div>
  );
}

function MemberDetailBody({ id }: { id: number }) {
  const { authFetch, user } = useAuth();
  const isAdmin = !!user?.roles.includes("ADMIN");

  const [member, setMember] = useState<MemberResponse | null>(null);
  const [docs, setDocs] = useState<KycDocumentResponse[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");

  const [reason, setReason] = useState("");
  const [actionError, setActionError] = useState("");
  const [acting, setActing] = useState<"approve" | "reject" | null>(null);
  const [busyDocId, setBusyDocId] = useState<number | null>(null);

  const load = useCallback(async () => {
    const [m, d] = await Promise.all([
      authFetch((t) => staffApi.getMember(t, id)),
      authFetch((t) => staffApi.listDocuments(t, id)),
    ]);
    return { m, d };
  }, [authFetch, id]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const { m, d } = await load();
        if (active) {
          setMember(m);
          setDocs(d);
          setError("");
        }
      } catch (err) {
        if (active) setError(toFormError(err).message);
      } finally {
        if (active) setLoaded(true);
      }
    })();
    return () => {
      active = false;
    };
  }, [load]);

  async function decide(kind: "approve" | "reject", e?: FormEvent) {
    e?.preventDefault();
    setActionError("");
    setActing(kind);
    try {
      const updated =
        kind === "approve"
          ? await authFetch((t) => staffApi.approve(t, id))
          : await authFetch((t) => staffApi.reject(t, id, reason));
      setMember(updated);
      setReason("");
    } catch (err) {
      setActionError(toFormError(err).message);
    } finally {
      setActing(null);
    }
  }

  async function viewDoc(doc: KycDocumentResponse) {
    setBusyDocId(doc.id);
    try {
      const blob = await authFetch((t) => staffApi.downloadDocument(t, id, doc.id));
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank", "noopener");
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (err) {
      setActionError(toFormError(err).message);
    } finally {
      setBusyDocId(null);
    }
  }

  if (!loaded) {
    return (
      <div className="flex justify-center py-12">
        <Spinner className="h-7 w-7 text-brand-700" />
      </div>
    );
  }

  if (error || !member) {
    return (
      <div className="space-y-4">
        <Link href="/members" className="text-sm font-medium text-brand-700 hover:underline">
          ← Back to members
        </Link>
        <Alert tone="error">{error || "Member not found."}</Alert>
      </div>
    );
  }

  const pending = member.kycStatus === "PENDING";

  return (
    <div className="space-y-6">
      <Link href="/members" className="text-sm font-medium text-brand-700 hover:underline">
        ← Back to members
      </Link>

      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-fg">
            {member.firstName} {member.lastName}
          </h1>
          <p className="mt-1 text-sm text-muted">{member.memberNo}</p>
        </div>
        <Badge value={member.kycStatus} />
      </div>

      {member.kycStatus === "REJECTED" && member.rejectionReason && (
        <Alert tone="error">Rejected: {member.rejectionReason}</Alert>
      )}

      <Card className="p-6">
        <h2 className="text-base font-semibold text-fg">Profile</h2>
        <dl className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-muted">Reference</dt>
            <dd className="tabular mt-0.5 text-sm font-medium text-fg select-all" title={member.publicId}>
              {member.publicId}
            </dd>
          </div>
          <Detail label="Date of birth" value={member.dateOfBirth} />
          <Detail label="BVN" value={member.bvnMasked} />
          <Detail label="Address" value={member.address} />
          <Detail label="Joined" value={new Date(member.createdAt).toLocaleString()} />
          {member.reviewedAt && (
            <Detail
              label={`KYC ${member.kycStatus.toLowerCase()}`}
              value={new Date(member.reviewedAt).toLocaleString()}
            />
          )}
        </dl>
      </Card>

      <Card className="p-6">
        <h2 className="text-base font-semibold text-fg">Documents</h2>
        {docs.length === 0 ? (
          <p className="mt-4 text-sm text-muted">No documents uploaded.</p>
        ) : (
          <ul className="mt-4 divide-y divide-border">
            {docs.map((doc) => (
              <li key={doc.id} className="flex items-center justify-between gap-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-fg">
                    {TYPE_LABELS[doc.type]} ·{" "}
                    <span className="font-normal text-muted">{doc.originalName}</span>
                  </p>
                  <p className="text-xs text-muted">
                    {formatSize(doc.sizeBytes)} · {new Date(doc.uploadedAt).toLocaleString()}
                  </p>
                </div>
                <Button variant="secondary" loading={busyDocId === doc.id} onClick={() => void viewDoc(doc)}>
                  View
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <MemberAccounts memberId={id} />

      <Card className="p-6">
        <h2 className="text-base font-semibold text-fg">KYC decision</h2>
        {actionError && (
          <div className="mt-4">
            <Alert tone="error">{actionError}</Alert>
          </div>
        )}
        {!pending ? (
          <p className="mt-4 text-sm text-muted">
            This member&apos;s KYC has already been {member.kycStatus.toLowerCase()}.
          </p>
        ) : !isAdmin ? (
          <p className="mt-4 text-sm text-muted">Only an administrator can decide KYC.</p>
        ) : (
          <div className="mt-4 space-y-5">
            <form onSubmit={(e) => decide("reject", e)} className="space-y-3">
              <Field label="Rejection reason" htmlFor="reason" hint="Required to reject; shared with the member">
                <Textarea
                  id="reason"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g. Utility bill is older than 3 months"
                />
              </Field>
              <div className="flex flex-wrap gap-3">
                <Button
                  type="button"
                  loading={acting === "approve"}
                  disabled={acting !== null}
                  onClick={() => void decide("approve")}
                >
                  Approve KYC
                </Button>
                <Button type="submit" variant="danger" loading={acting === "reject"} disabled={acting !== null || !reason.trim()}>
                  Reject KYC
                </Button>
              </div>
            </form>
          </div>
        )}
      </Card>
    </div>
  );
}

const TYPE_ICON: Record<AccountType, typeof Wallet> = {
  SAVINGS: PiggyBank,
  SHARES: Wallet,
  LOAN: Landmark,
};

/** Teller view of a member's accounts: balances, deposit/withdraw and statement. */
function MemberAccounts({ memberId }: { memberId: number }) {
  const { authFetch, user } = useAuth();
  const canTransact = !!user?.roles.some((r) => r === "TELLER" || r === "ADMIN");
  const [accounts, setAccounts] = useState<AccountResponse[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");

  const fetchAccounts = useCallback(
    () => authFetch((t) => staffApi.listMemberAccounts(t, memberId)),
    [authFetch, memberId],
  );

  const reload = useCallback(async () => {
    try {
      const page = await fetchAccounts();
      setAccounts(page.content);
      setError("");
    } catch (err) {
      setError(toFormError(err).message);
    } finally {
      setLoaded(true);
    }
  }, [fetchAccounts]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const page = await fetchAccounts();
        if (active) {
          setAccounts(page.content);
          setError("");
        }
      } catch (err) {
        if (active) setError(toFormError(err).message);
      } finally {
        if (active) setLoaded(true);
      }
    })();
    return () => {
      active = false;
    };
  }, [fetchAccounts]);

  return (
    <Card className="p-6">
      <h2 className="text-base font-semibold text-fg">Accounts</h2>
      {!loaded ? (
        <div className="flex justify-center py-8">
          <Spinner className="h-6 w-6 text-brand-700" />
        </div>
      ) : error ? (
        <div className="mt-4">
          <Alert tone="error">{error}</Alert>
        </div>
      ) : accounts.length === 0 ? (
        <p className="mt-4 text-sm text-muted">This member has no accounts yet.</p>
      ) : (
        <div className="mt-4 space-y-3">
          {accounts.map((a) => (
            <AccountManager key={a.id} account={a} canTransact={canTransact} onChanged={reload} />
          ))}
        </div>
      )}
    </Card>
  );
}

function AccountManager({
  account,
  canTransact,
  onChanged,
}: {
  account: AccountResponse;
  canTransact: boolean;
  onChanged: () => Promise<void>;
}) {
  const Icon = TYPE_ICON[account.type];
  const [open, setOpen] = useState<"deposit" | "withdrawal" | "statement" | null>(null);
  const tellable = canTransact && account.type !== "LOAN" && account.status === "ACTIVE";

  return (
    <div className="rounded-xl border border-border bg-surface-2/40 p-4">
      <div className="flex items-center gap-3">
        <IconChip icon={Icon} tone="brand" className="h-10 w-10" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-fg">
            {account.type.charAt(0) + account.type.slice(1).toLowerCase()}{" "}
            <span className="tabular font-normal text-muted">· {fmtNo(account.accountNo)}</span>
          </p>
          <p className="tabular text-lg font-extrabold text-fg">{naira(account.balance)}</p>
        </div>
        <Badge value={account.status} />
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {tellable && (
          <>
            <Button
              variant="secondary"
              onClick={() => setOpen(open === "deposit" ? null : "deposit")}
            >
              <ArrowDownLeft className="h-4 w-4" aria-hidden="true" />
              Deposit
            </Button>
            <Button
              variant="secondary"
              onClick={() => setOpen(open === "withdrawal" ? null : "withdrawal")}
            >
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              Withdraw
            </Button>
          </>
        )}
        <Button variant="ghost" onClick={() => setOpen(open === "statement" ? null : "statement")}>
          <ReceiptText className="h-4 w-4" aria-hidden="true" />
          Statement
        </Button>
      </div>
      {(open === "deposit" || open === "withdrawal") && (
        <TellerForm
          kind={open}
          accountId={account.id}
          onDone={async () => {
            setOpen(null);
            await onChanged();
          }}
        />
      )}
      {open === "statement" && <MiniStatement accountId={account.id} />}
    </div>
  );
}

function TellerForm({
  kind,
  accountId,
  onDone,
}: {
  kind: "deposit" | "withdrawal";
  accountId: number;
  onDone: () => Promise<void>;
}) {
  const { authFetch } = useAuth();
  const [amount, setAmount] = useState("");
  const [narration, setNarration] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState<TransactionReceipt | null>(null);
  const idemRef = useRef<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setReceipt(null);
    if (!idemRef.current) idemRef.current = crypto.randomUUID();
    try {
      const amt = Number(amount);
      const narr = narration.trim() || null;
      const key = idemRef.current;
      const r =
        kind === "deposit"
          ? await authFetch((t) => staffApi.deposit(t, accountId, amt, narr, key))
          : await authFetch((t) => staffApi.withdraw(t, accountId, amt, narr, key));
      setReceipt(r);
      idemRef.current = null;
      setAmount("");
      setNarration("");
      await onDone();
    } catch (err) {
      setError(toFormError(err).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-3 flex flex-wrap items-end gap-3 border-t border-border pt-3">
      <div className="min-w-32 flex-1">
        <Field label={`${kind === "deposit" ? "Deposit" : "Withdraw"} amount (₦)`} htmlFor={`amt-${accountId}-${kind}`}>
          <Input
            id={`amt-${accountId}-${kind}`}
            type="number"
            min="0.01"
            step="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0.00"
            required
          />
        </Field>
      </div>
      <div className="min-w-40 flex-[2]">
        <Field label="Narration (optional)" htmlFor={`narr-${accountId}-${kind}`}>
          <Input
            id={`narr-${accountId}-${kind}`}
            value={narration}
            onChange={(e) => setNarration(e.target.value)}
            maxLength={255}
          />
        </Field>
      </div>
      <Button type="submit" variant={kind === "withdrawal" ? "danger" : "primary"} loading={busy}>
        {kind === "deposit" ? "Deposit" : "Withdraw"}
      </Button>
      {error && (
        <div className="w-full">
          <Alert tone="error">{error}</Alert>
        </div>
      )}
      {receipt && (
        <div className="w-full">
          <Alert tone="success">
            {kind === "deposit" ? "Deposited" : "Withdrew"} {naira(receipt.amount)}. New balance{" "}
            {naira(receipt.balance)} · ref <span className="tabular font-semibold">{receipt.reference}</span>.
          </Alert>
        </div>
      )}
    </form>
  );
}

function MiniStatement({ accountId }: { accountId: number }) {
  const { authFetch } = useAuth();
  const [lines, setLines] = useState<StatementLine[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchLines = useCallback(
    () => authFetch((t) => staffApi.statement(t, accountId, 0, 10)),
    [authFetch, accountId],
  );

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetchLines();
        if (active) {
          setLines(res.content);
          setError("");
        }
      } catch {
        if (active) setError("Could not load the statement.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [fetchLines]);

  if (loading) {
    return (
      <div className="flex justify-center border-t border-border py-6">
        <Spinner className="h-5 w-5 text-brand-700" />
      </div>
    );
  }
  if (error) {
    return (
      <div className="mt-3 border-t border-border pt-3">
        <Alert tone="error">{error}</Alert>
      </div>
    );
  }
  if (lines.length === 0) {
    return <p className="mt-3 border-t border-border pt-3 text-sm text-muted">No transactions yet.</p>;
  }
  return (
    <ul className="mt-3 divide-y divide-border border-t border-border">
      {lines.map((l) => {
        const credit = l.direction === "CREDIT";
        return (
          <li key={l.reference} className="flex items-center gap-3 py-2.5">
            <IconChip
              icon={credit ? ArrowDownLeft : ArrowUpRight}
              tone={credit ? "emerald" : "red"}
              className="h-8 w-8"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-fg">
                {l.narration || l.type.charAt(0) + l.type.slice(1).toLowerCase()}
              </p>
              <p className="tabular text-xs text-muted">{dateTime(l.postedAt)}</p>
            </div>
            <p className={`tabular text-sm font-bold ${credit ? "text-emerald-600 dark:text-emerald-400" : "text-fg"}`}>
              {credit ? "+" : "-"}
              {naira(l.amount)}
            </p>
          </li>
        );
      })}
    </ul>
  );
}

function MemberDetailRoute() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  return Number.isFinite(id) ? <MemberDetailBody id={id} /> : <Alert tone="error">Invalid member id.</Alert>;
}

// The Suspense boundary wraps everything that reads runtime URL data - both the
// AppShell (usePathname) and the route (useParams) - so this dynamic route can
// still be built; the shell and content stream in at request time.
export default function MemberDetailPage() {
  return (
    <Suspense fallback={<PageLoader />}>
      <AppShell>
        <MemberDetailRoute />
      </AppShell>
    </Suspense>
  );
}
