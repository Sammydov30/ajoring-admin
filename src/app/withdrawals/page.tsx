"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Banknote, CheckCircle2, XCircle, ChevronLeft, ChevronRight } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { AppShell } from "@/components/AppShell";
import { Alert, Badge, Button, Card, Field, IconChip, Select, Spinner, Textarea } from "@/components/ui";
import {
  staffApi,
  WITHDRAWAL_STATUSES,
  type WithdrawalResponse,
  type WithdrawalStatus,
} from "@/lib/api";
import { toFormError } from "@/lib/errors";
import { naira, shortDate } from "@/lib/format";

function WithdrawalsBody() {
  const { authFetch } = useAuth();
  const [status, setStatus] = useState<WithdrawalStatus | "">("PENDING");
  const [rows, setRows] = useState<WithdrawalResponse[]>([]);
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchPage = useCallback(
    (s: WithdrawalStatus | "", p: number) => authFetch((t) => staffApi.listWithdrawals(t, s || null, p)),
    [authFetch],
  );

  const go = useCallback(
    async (s: WithdrawalStatus | "", p: number) => {
      setLoading(true);
      try {
        const res = await fetchPage(s, p);
        setRows(res.content);
        setTotalPages(Math.max(1, res.totalPages));
        setPage(p);
        setStatus(s);
        setError("");
      } catch (err) {
        setError(toFormError(err).message);
      } finally {
        setLoading(false);
      }
    },
    [fetchPage],
  );

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetchPage("PENDING", 0);
        if (active) {
          setRows(res.content);
          setTotalPages(Math.max(1, res.totalPages));
          setError("");
        }
      } catch (err) {
        if (active) setError(toFormError(err).message);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [fetchPage]);

  const reload = useCallback(() => go(status, page), [go, status, page]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-fg">Withdrawals</h1>
          <p className="mt-1 text-sm text-muted">Review and settle member withdrawal requests.</p>
        </div>
        <div className="w-48">
          <Field label="Filter by status" htmlFor="status">
            <Select id="status" value={status} onChange={(e) => void go(e.target.value as WithdrawalStatus | "", 0)}>
              <option value="">All</option>
              {WITHDRAWAL_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s.charAt(0) + s.slice(1).toLowerCase()}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </div>

      {error && <Alert tone="error">{error}</Alert>}

      {loading ? (
        <div className="flex justify-center py-16">
          <Spinner className="h-7 w-7 text-brand-700" />
        </div>
      ) : rows.length === 0 ? (
        <Card className="p-8 text-center">
          <IconChip icon={Banknote} tone="brand" className="mx-auto h-12 w-12" />
          <p className="mt-3 text-sm font-semibold text-fg">
            No withdrawals{status ? ` that are ${status.toLowerCase()}` : ""}
          </p>
        </Card>
      ) : (
        <div className="space-y-3">
          {rows.map((w) => (
            <WithdrawalRow key={w.id} withdrawal={w} onChanged={reload} />
          ))}
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <Button variant="ghost" disabled={page === 0 || loading} onClick={() => void go(status, page - 1)}>
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            Prev
          </Button>
          <span className="text-xs text-muted">
            Page {page + 1} of {totalPages}
          </span>
          <Button variant="ghost" disabled={page >= totalPages - 1 || loading} onClick={() => void go(status, page + 1)}>
            Next
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      )}
    </div>
  );
}

function WithdrawalRow({ withdrawal, onChanged }: { withdrawal: WithdrawalResponse; onChanged: () => void }) {
  const { authFetch, user } = useAuth();
  const roles = user?.roles ?? [];
  const canAct = roles.includes("TELLER") || roles.includes("ADMIN");

  const [reason, setReason] = useState("");
  const [showReject, setShowReject] = useState(false);
  const [acting, setActing] = useState<"approve" | "reject" | null>(null);
  const [error, setError] = useState("");
  const idemRef = useRef<string | null>(null);

  async function approve() {
    setError("");
    setActing("approve");
    try {
      if (!idemRef.current) idemRef.current = crypto.randomUUID();
      await authFetch((t) => staffApi.approveWithdrawal(t, withdrawal.id, idemRef.current as string));
      idemRef.current = null;
      onChanged();
    } catch (err) {
      setError(toFormError(err).message);
    } finally {
      setActing(null);
    }
  }

  async function reject(e: FormEvent) {
    e.preventDefault();
    setError("");
    setActing("reject");
    try {
      await authFetch((t) => staffApi.rejectWithdrawal(t, withdrawal.id, reason));
      setReason("");
      onChanged();
    } catch (err) {
      setError(toFormError(err).message);
    } finally {
      setActing(null);
    }
  }

  const pending = withdrawal.status === "PENDING";

  return (
    <Card className={pending ? "border-brand-500/40" : ""}>
      <div className="flex items-center gap-4 p-5">
        <IconChip icon={Banknote} tone="brand" className="h-11 w-11" />
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 text-sm font-bold text-fg">
            <span className="tabular">{withdrawal.requestNo}</span>
            <Badge value={withdrawal.status} />
            {withdrawal.autoApproved && <span className="text-xs font-medium text-muted">(auto)</span>}
          </p>
          <p className="mt-0.5 text-xs text-muted">
            <Link href={`/members/${withdrawal.memberId}`} className="font-semibold text-brand-700 hover:underline">
              Member #{withdrawal.memberId}
            </Link>{" "}
            · {withdrawal.accountNo ?? "account"} · {shortDate(withdrawal.createdAt)}
            {withdrawal.narration ? ` · ${withdrawal.narration}` : ""}
            {withdrawal.status === "REJECTED" && withdrawal.rejectionReason ? ` · ${withdrawal.rejectionReason}` : ""}
          </p>
        </div>
        <div className="text-right">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">Amount</p>
          <p className="tabular text-base font-bold text-fg">{naira(withdrawal.amount)}</p>
        </div>
      </div>

      {pending && canAct && (
        <div className="space-y-3 border-t border-border p-5">
          {error && <Alert tone="error">{error}</Alert>}
          <div className="flex flex-wrap gap-3">
            <Button loading={acting === "approve"} disabled={acting !== null} onClick={() => void approve()}>
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              Approve &amp; pay
            </Button>
            <Button variant="secondary" disabled={acting !== null} onClick={() => setShowReject((v) => !v)}>
              <XCircle className="h-4 w-4" aria-hidden="true" />
              Reject
            </Button>
          </div>
          {showReject && (
            <form onSubmit={(e) => void reject(e)} className="space-y-3">
              <Field label="Rejection reason" htmlFor={`reason-${withdrawal.id}`} hint="Shown to the member">
                <Textarea
                  id={`reason-${withdrawal.id}`}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g. Please visit a branch for this amount"
                />
              </Field>
              <Button type="submit" variant="danger" loading={acting === "reject"} disabled={acting !== null || !reason.trim()}>
                Confirm rejection
              </Button>
            </form>
          )}
        </div>
      )}

      {pending && !canAct && (
        <div className="border-t border-border p-5">
          <p className="text-sm text-muted">Only a teller or admin can settle this request.</p>
        </div>
      )}
    </Card>
  );
}

export default function WithdrawalsPage() {
  return (
    <AppShell>
      <WithdrawalsBody />
    </AppShell>
  );
}
