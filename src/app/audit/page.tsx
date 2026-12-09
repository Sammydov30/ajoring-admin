"use client";

import { Fragment, useCallback, useEffect, useState, type FormEvent } from "react";
import { ScrollText, ChevronLeft, ChevronRight, Search } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { AppShell } from "@/components/AppShell";
import { Alert, Button, Card, Field, IconChip, Input, Spinner } from "@/components/ui";
import { staffApi, type AuditFilters, type AuditLogResponse } from "@/lib/api";
import { toFormError } from "@/lib/errors";
import { dateTime } from "@/lib/format";

function AuditBody() {
  const { authFetch } = useAuth();
  const [action, setAction] = useState("");
  const [entityType, setEntityType] = useState("");
  const [filters, setFilters] = useState<AuditFilters>({});
  const [rows, setRows] = useState<AuditLogResponse[]>([]);
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const fetchPage = useCallback(
    (f: AuditFilters, p: number) => authFetch((t) => staffApi.listAudit(t, f, p)),
    [authFetch],
  );

  const go = useCallback(
    async (f: AuditFilters, p: number) => {
      setLoading(true);
      try {
        const res = await fetchPage(f, p);
        setRows(res.content);
        setTotalPages(Math.max(1, res.totalPages));
        setPage(p);
        setFilters(f);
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
        const res = await fetchPage({}, 0);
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

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void go({ action: action.trim() || undefined, entityType: entityType.trim() || undefined }, 0);
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-extrabold tracking-tight text-fg">Audit trail</h2>
        <p className="mt-1 text-sm text-muted">
          The append-only record of who changed what, newest first.
        </p>
      </div>

      <Card className="p-4">
        <form onSubmit={submit} className="flex flex-wrap items-end gap-3">
          <div className="min-w-44 flex-1">
            <Field label="Action" htmlFor="f-action">
              <Input
                id="f-action"
                value={action}
                onChange={(e) => setAction(e.target.value)}
                placeholder="e.g. KYC_APPROVED"
              />
            </Field>
          </div>
          <div className="min-w-44 flex-1">
            <Field label="Entity type" htmlFor="f-entity">
              <Input
                id="f-entity"
                value={entityType}
                onChange={(e) => setEntityType(e.target.value)}
                placeholder="e.g. Member"
              />
            </Field>
          </div>
          <Button type="submit" variant="secondary">
            <Search className="h-4 w-4" aria-hidden="true" />
            Filter
          </Button>
        </form>
      </Card>

      {error && <Alert tone="error">{error}</Alert>}

      {loading ? (
        <div className="flex justify-center py-16">
          <Spinner className="h-7 w-7 text-brand-500" />
        </div>
      ) : rows.length === 0 ? (
        <Card className="p-8 text-center">
          <IconChip icon={ScrollText} tone="brand" className="mx-auto h-12 w-12" />
          <p className="mt-3 text-sm font-semibold text-fg">No audit records</p>
          <p className="mt-1 text-sm text-muted">Nothing matches these filters.</p>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted">
                <th className="px-4 py-3 font-semibold">When</th>
                <th className="px-4 py-3 font-semibold">Action</th>
                <th className="px-4 py-3 font-semibold">Entity</th>
                <th className="px-4 py-3 font-semibold">Actor</th>
                <th className="px-4 py-3 font-semibold">IP</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const expanded = r.id === expandedId;
                const hasDetail = Boolean(r.beforeState || r.afterState);
                return (
                  <Fragment key={r.id}>
                    <tr
                      className={
                        hasDetail
                          ? "cursor-pointer border-b border-border/60 hover:bg-surface-2"
                          : "border-b border-border/60"
                      }
                      onClick={() => hasDetail && setExpandedId(expanded ? null : r.id)}
                    >
                      <td className="px-4 py-3 whitespace-nowrap text-muted">{dateTime(r.createdAt)}</td>
                      <td className="px-4 py-3 font-semibold text-fg">{r.action}</td>
                      <td className="px-4 py-3 text-muted">
                        {r.entityType}
                        {r.entityId != null && <span className="text-fg"> #{r.entityId}</span>}
                      </td>
                      <td className="px-4 py-3 text-muted">
                        {r.actorEmail ?? (r.actorUserId != null ? `User #${r.actorUserId}` : "System")}
                      </td>
                      <td className="px-4 py-3 tabular text-muted">{r.ip ?? "-"}</td>
                    </tr>
                    {expanded && (
                      <tr className="border-b border-border/60 bg-surface-2/40">
                        <td className="px-4 py-3" colSpan={5}>
                          <div className="grid gap-3 sm:grid-cols-2">
                            <JsonBlock label="Before" value={r.beforeState} />
                            <JsonBlock label="After" value={r.afterState} />
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
          <div className="flex items-center justify-between border-t border-border px-4 py-3 text-sm">
            <span className="text-muted">
              Page {page + 1} of {totalPages}
            </span>
            <div className="flex gap-2">
              <Button
                variant="secondary"
                disabled={page <= 0}
                onClick={() => void go(filters, page - 1)}
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                Prev
              </Button>
              <Button
                variant="secondary"
                disabled={page + 1 >= totalPages}
                onClick={() => void go(filters, page + 1)}
              >
                Next
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}

function JsonBlock({ label, value }: { label: string; value: string | null }) {
  if (!value) {
    return (
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</p>
        <p className="mt-1 text-sm text-muted">None</p>
      </div>
    );
  }
  let pretty = value;
  try {
    pretty = JSON.stringify(JSON.parse(value), null, 2);
  } catch {
    // leave as-is if not valid JSON
  }
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</p>
      <pre className="mt-1 max-h-60 overflow-auto rounded-lg bg-surface p-3 text-xs text-fg">{pretty}</pre>
    </div>
  );
}

export default function AuditPage() {
  return (
    <AppShell>
      <AuditBody />
    </AppShell>
  );
}
