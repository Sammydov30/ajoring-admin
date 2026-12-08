"use client";

import { useCallback, useEffect, useState } from "react";
import { Users, Landmark, Scale, Download, CheckCircle2, AlertTriangle } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { AppShell } from "@/components/AppShell";
import { Alert, Badge, Button, Card, IconChip, Spinner, StatTile } from "@/components/ui";
import {
  staffApi,
  type LoanPortfolioReport,
  type MemberPortfolioReport,
  type ReportCsv,
  type TrialBalanceResponse,
} from "@/lib/api";
import { toFormError } from "@/lib/errors";
import { naira, dateTime } from "@/lib/format";

function ReportsBody() {
  const { authFetch } = useAuth();
  const [members, setMembers] = useState<MemberPortfolioReport | null>(null);
  const [loans, setLoans] = useState<LoanPortfolioReport | null>(null);
  const [trial, setTrial] = useState<TrialBalanceResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [downloading, setDownloading] = useState<ReportCsv | "">("");

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [m, l, t] = await Promise.all([
          authFetch((tok) => staffApi.memberPortfolio(tok)),
          authFetch((tok) => staffApi.loanPortfolio(tok)),
          authFetch((tok) => staffApi.trialBalance(tok)),
        ]);
        if (active) {
          setMembers(m);
          setLoans(l);
          setTrial(t);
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
  }, [authFetch]);

  const download = useCallback(
    async (name: ReportCsv) => {
      setDownloading(name);
      try {
        const blob = await authFetch((t) => staffApi.downloadReportCsv(t, name));
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `${name}-${new Date().toISOString().slice(0, 10)}.csv`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);
      } catch (err) {
        setError(toFormError(err).message);
      } finally {
        setDownloading("");
      }
    },
    [authFetch],
  );

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <Spinner className="h-7 w-7 text-brand-500" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-extrabold tracking-tight text-fg">Reports</h2>
        <p className="mt-1 text-sm text-muted">Portfolio summaries, the trial balance, and CSV exports.</p>
      </div>

      {error && <Alert tone="error">{error}</Alert>}

      {members && (
        <section className="space-y-3">
          <ReportHeader
            icon={Users}
            title="Member portfolio"
            generatedAt={members.generatedAt}
            onExport={() => download("members")}
            exporting={downloading === "members"}
            exportLabel="Member list CSV"
          />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatTile icon={Users} label="Total members" tone="brand">
              {members.totalMembers}
            </StatTile>
            <StatTile icon={CheckCircle2} label="KYC approved" tone="emerald">
              {members.approvedKyc}
            </StatTile>
            <StatTile icon={AlertTriangle} label="KYC pending" tone="amber">
              {members.pendingKyc}
            </StatTile>
            <StatTile icon={AlertTriangle} label="KYC rejected" tone="red">
              {members.rejectedKyc}
            </StatTile>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <StatTile icon={Landmark} label="Total savings" tone="brand">
              <span className="tabular">{naira(members.totalSavings)}</span>
            </StatTile>
            <StatTile icon={Landmark} label="Total shares" tone="brand">
              <span className="tabular">{naira(members.totalShares)}</span>
            </StatTile>
          </div>
        </section>
      )}

      {loans && (
        <section className="space-y-3">
          <ReportHeader
            icon={Landmark}
            title="Loan portfolio"
            generatedAt={loans.generatedAt}
            onExport={() => download("loans")}
            exporting={downloading === "loans"}
            exportLabel="Loan list CSV"
          />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatTile icon={Landmark} label="Total loans" tone="brand">
              {loans.totalLoans}
            </StatTile>
            <StatTile icon={Landmark} label="Principal disbursed" tone="brand">
              <span className="tabular">{naira(loans.principalDisbursed)}</span>
            </StatTile>
            <StatTile icon={Landmark} label="Outstanding principal" tone="amber">
              <span className="tabular">{naira(loans.outstandingPrincipal)}</span>
            </StatTile>
            <StatTile icon={Landmark} label="Outstanding interest" tone="amber">
              <span className="tabular">{naira(loans.outstandingInterest)}</span>
            </StatTile>
          </div>
          <Card className="overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted">
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 text-right font-semibold">Count</th>
                  <th className="px-4 py-3 text-right font-semibold">Outstanding principal</th>
                  <th className="px-4 py-3 text-right font-semibold">Outstanding interest</th>
                </tr>
              </thead>
              <tbody>
                {loans.byStatus.length === 0 ? (
                  <tr>
                    <td className="px-4 py-6 text-center text-muted" colSpan={4}>
                      No loans yet.
                    </td>
                  </tr>
                ) : (
                  loans.byStatus.map((row) => (
                    <tr key={row.status} className="border-b border-border/60 last:border-0">
                      <td className="px-4 py-3">
                        <Badge value={row.status} />
                      </td>
                      <td className="px-4 py-3 text-right tabular">{row.count}</td>
                      <td className="px-4 py-3 text-right tabular">{naira(row.outstandingPrincipal)}</td>
                      <td className="px-4 py-3 text-right tabular">{naira(row.outstandingInterest)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </Card>
        </section>
      )}

      {trial && (
        <section className="space-y-3">
          <ReportHeader
            icon={Scale}
            title="Trial balance"
            generatedAt={trial.generatedAt}
            onExport={() => download("trial-balance")}
            exporting={downloading === "trial-balance"}
            exportLabel="Trial balance CSV"
          />
          {trial.balanced ? (
            <Alert tone="success">
              Books balanced: total debits equal total credits across every ledger entry.
            </Alert>
          ) : (
            <Alert tone="error">
              Out of balance: total debits do not equal total credits. Investigate the ledger.
            </Alert>
          )}
          <Card className="overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted">
                  <th className="px-4 py-3 font-semibold">Account</th>
                  <th className="px-4 py-3 text-right font-semibold">Debit</th>
                  <th className="px-4 py-3 text-right font-semibold">Credit</th>
                </tr>
              </thead>
              <tbody>
                {trial.lines.map((line) => (
                  <tr key={line.account} className="border-b border-border/60">
                    <td className="px-4 py-3">
                      <span className="text-fg">{line.account}</span>
                      {line.generalLedger && (
                        <span className="ml-2 rounded-md bg-surface-2 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-muted">
                          GL
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right tabular">
                      {line.debit > 0 ? naira(line.debit) : "-"}
                    </td>
                    <td className="px-4 py-3 text-right tabular">
                      {line.credit > 0 ? naira(line.credit) : "-"}
                    </td>
                  </tr>
                ))}
                <tr className="font-bold text-fg">
                  <td className="px-4 py-3">Total</td>
                  <td className="px-4 py-3 text-right tabular">{naira(trial.totalDebit)}</td>
                  <td className="px-4 py-3 text-right tabular">{naira(trial.totalCredit)}</td>
                </tr>
              </tbody>
            </table>
          </Card>
        </section>
      )}
    </div>
  );
}

function ReportHeader({
  icon: Icon,
  title,
  generatedAt,
  onExport,
  exporting,
  exportLabel,
}: {
  icon: typeof Users;
  title: string;
  generatedAt: string;
  onExport: () => void;
  exporting: boolean;
  exportLabel: string;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        <IconChip icon={Icon} tone="brand" className="h-10 w-10" />
        <div>
          <h3 className="text-base font-bold text-fg">{title}</h3>
          <p className="text-xs text-muted">As of {dateTime(generatedAt)}</p>
        </div>
      </div>
      <Button variant="secondary" onClick={onExport} loading={exporting}>
        <Download className="h-4 w-4" aria-hidden="true" />
        {exportLabel}
      </Button>
    </div>
  );
}

export default function ReportsPage() {
  return (
    <AppShell>
      <ReportsBody />
    </AppShell>
  );
}
