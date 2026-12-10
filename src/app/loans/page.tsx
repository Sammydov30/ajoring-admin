"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Landmark, CheckCircle2, XCircle, Banknote, CalendarClock, ChevronLeft, ChevronRight } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { AppShell } from "@/components/AppShell";
import { Alert, Badge, Button, Card, Field, IconChip, Select, Spinner, Textarea } from "@/components/ui";
import { staffApi, LOAN_STATUSES, type LoanResponse, type LoanStatus } from "@/lib/api";
import { toFormError } from "@/lib/errors";
import { naira, shortDate } from "@/lib/format";

function LoansBody() {
  const { authFetch } = useAuth();
  const [status, setStatus] = useState<LoanStatus | "">("APPLIED");
  const [loans, setLoans] = useState<LoanResponse[]>([]);
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const fetchPage = useCallback(
    (s: LoanStatus | "", p: number) => authFetch((t) => staffApi.listLoans(t, s || null, p)),
    [authFetch],
  );

  const go = useCallback(
    async (s: LoanStatus | "", p: number) => {
      setLoading(true);
      try {
        const res = await fetchPage(s, p);
        setLoans(res.content);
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
        const res = await fetchPage("APPLIED", 0);
        if (active) {
          setLoans(res.content);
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
          <h1 className="text-2xl font-extrabold tracking-tight text-fg">Loans</h1>
          <p className="mt-1 text-sm text-muted">Review applications, approve or reject, and disburse.</p>
        </div>
        <div className="w-48">
          <Field label="Filter by status" htmlFor="status">
            <Select
              id="status"
              value={status}
              onChange={(e) => void go(e.target.value as LoanStatus | "", 0)}
            >
              <option value="">All</option>
              {LOAN_STATUSES.map((s) => (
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
      ) : loans.length === 0 ? (
        <Card className="p-8 text-center">
          <IconChip icon={Landmark} tone="brand" className="mx-auto h-12 w-12" />
          <p className="mt-3 text-sm font-semibold text-fg">No loans{status ? ` that are ${status.toLowerCase()}` : ""}</p>
        </Card>
      ) : (
        <div className="space-y-3">
          {loans.map((l) => (
            <LoanRow
              key={l.id}
              loan={l}
              expanded={l.id === selectedId}
              onToggle={() => setSelectedId(l.id === selectedId ? null : l.id)}
              onChanged={reload}
            />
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

function LoanRow({
  loan,
  expanded,
  onToggle,
  onChanged,
}: {
  loan: LoanResponse;
  expanded: boolean;
  onToggle: () => void;
  onChanged: () => void;
}) {
  return (
    <Card className={expanded ? "border-brand-500/50 ring-1 ring-brand-500/30" : ""}>
      <button type="button" onClick={onToggle} className="flex w-full items-center gap-4 p-5 text-left">
        <IconChip icon={Landmark} tone="brand" className="h-11 w-11" />
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 text-sm font-bold text-fg">
            <span className="tabular">{loan.loanNo}</span>
            <Badge value={loan.status} />
          </p>
          <p className="mt-0.5 text-xs text-muted">
            Member #{loan.memberId} · {naira(loan.principal)} · {loan.termMonths} months
            {loan.purpose ? ` · ${loan.purpose}` : ""}
          </p>
        </div>
        <div className="text-right">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">Outstanding</p>
          <p className="tabular text-base font-bold text-fg">{naira(loan.totalOutstanding)}</p>
        </div>
      </button>
      {expanded && <LoanDetail loanId={loan.publicId} onChanged={onChanged} />}
    </Card>
  );
}

function LoanDetail({ loanId, onChanged }: { loanId: string; onChanged: () => void }) {
  const { authFetch, user } = useAuth();
  const roles = user?.roles ?? [];
  const canReview = roles.includes("LOAN_OFFICER") || roles.includes("ADMIN");
  const canDisburse = roles.includes("TELLER") || roles.includes("ADMIN");

  const [loan, setLoan] = useState<LoanResponse | null>(null);
  const [error, setError] = useState("");
  const [reason, setReason] = useState("");
  const [acting, setActing] = useState<"approve" | "reject" | "disburse" | null>(null);
  const [actionError, setActionError] = useState("");
  const idemRef = useRef<string | null>(null);

  const fetchLoan = useCallback(() => authFetch((t) => staffApi.getLoan(t, loanId)), [authFetch, loanId]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const l = await fetchLoan();
        if (active) {
          setLoan(l);
          setError("");
        }
      } catch {
        if (active) setError("Could not load the loan.");
      }
    })();
    return () => {
      active = false;
    };
  }, [fetchLoan]);

  async function act(kind: "approve" | "reject" | "disburse", e?: FormEvent) {
    e?.preventDefault();
    setActionError("");
    setActing(kind);
    try {
      let updated: LoanResponse;
      if (kind === "approve") {
        updated = await authFetch((t) => staffApi.approveLoan(t, loanId));
      } else if (kind === "reject") {
        updated = await authFetch((t) => staffApi.rejectLoan(t, loanId, reason));
      } else {
        if (!idemRef.current) idemRef.current = crypto.randomUUID();
        updated = await authFetch((t) => staffApi.disburseLoan(t, loanId, idemRef.current as string));
        idemRef.current = null;
      }
      setLoan(updated);
      setReason("");
      onChanged();
    } catch (err) {
      setActionError(toFormError(err).message);
    } finally {
      setActing(null);
    }
  }

  if (error) {
    return (
      <div className="border-t border-border p-5">
        <Alert tone="error">{error}</Alert>
      </div>
    );
  }
  if (!loan) {
    return (
      <div className="flex justify-center border-t border-border py-10">
        <Spinner className="h-6 w-6 text-brand-700" />
      </div>
    );
  }

  return (
    <div className="space-y-5 border-t border-border p-5">
      <div className="grid gap-3 sm:grid-cols-4">
        <Term label="Principal" value={naira(loan.principal)} />
        <Term label="Rate" value={`${loan.annualRatePercent}% /yr`} />
        <Term label="Interest" value={naira(loan.totalInterest)} />
        <Term label="Outstanding" value={naira(loan.totalOutstanding)} />
      </div>

      <p className="text-sm text-muted">
        Applicant:{" "}
        <Link href={`/members/${loan.memberId}`} className="font-semibold text-brand-700 hover:underline">
          member #{loan.memberId}
        </Link>
      </p>

      {loan.status === "REJECTED" && loan.rejectionReason && (
        <Alert tone="error">Rejected: {loan.rejectionReason}</Alert>
      )}

      {loan.schedule.length > 0 && <Schedule loan={loan} />}

      {actionError && <Alert tone="error">{actionError}</Alert>}

      {loan.status === "APPLIED" && canReview && (
        <form onSubmit={(e) => void act("reject", e)} className="space-y-3">
          <Field label="Rejection reason" htmlFor="reason" hint="Required to reject; shown to the member">
            <Textarea
              id="reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Insufficient savings history"
            />
          </Field>
          <div className="flex flex-wrap gap-3">
            <Button type="button" loading={acting === "approve"} disabled={acting !== null} onClick={() => void act("approve")}>
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              Approve
            </Button>
            <Button type="submit" variant="danger" loading={acting === "reject"} disabled={acting !== null || !reason.trim()}>
              <XCircle className="h-4 w-4" aria-hidden="true" />
              Reject
            </Button>
          </div>
        </form>
      )}

      {loan.status === "APPLIED" && !canReview && (
        <p className="text-sm text-muted">Only a loan officer or admin can decide this application.</p>
      )}

      {loan.status === "APPROVED" &&
        (canDisburse ? (
          <Button loading={acting === "disburse"} disabled={acting !== null} onClick={() => void act("disburse")}>
            <Banknote className="h-4 w-4" aria-hidden="true" />
            Disburse to member&apos;s savings
          </Button>
        ) : (
          <p className="text-sm text-muted">Awaiting disbursement by a teller or admin.</p>
        ))}

      {loan.status === "DISBURSED" && (
        <Alert tone="info">Disbursed. The member repays from their savings account.</Alert>
      )}
      {loan.status === "CLOSED" && <Alert tone="success">Fully repaid and closed.</Alert>}
    </div>
  );
}

function Term({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border bg-surface-2/50 p-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</p>
      <p className="tabular mt-1 text-sm font-bold text-fg">{value}</p>
    </div>
  );
}

function Schedule({ loan }: { loan: LoanResponse }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-border">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border bg-surface-2/50 text-left text-xs uppercase tracking-wide text-muted">
            <th className="px-3 py-2.5 font-semibold">#</th>
            <th className="px-3 py-2.5 font-semibold">Due</th>
            <th className="px-3 py-2.5 text-right font-semibold">Principal</th>
            <th className="px-3 py-2.5 text-right font-semibold">Interest</th>
            <th className="px-3 py-2.5 text-right font-semibold">Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {loan.schedule.map((i) => (
            <tr key={i.installmentNo}>
              <td className="tabular px-3 py-2.5 text-muted">{i.installmentNo}</td>
              <td className="px-3 py-2.5 text-fg">
                <span className="inline-flex items-center gap-1.5">
                  <CalendarClock className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
                  {shortDate(i.dueDate)}
                </span>
              </td>
              <td className="tabular px-3 py-2.5 text-right text-fg">{naira(i.principalDue)}</td>
              <td className="tabular px-3 py-2.5 text-right text-fg">{naira(i.interestDue)}</td>
              <td className="px-3 py-2.5 text-right">
                <Badge value={i.status} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function LoansPage() {
  return (
    <AppShell>
      <LoansBody />
    </AppShell>
  );
}
