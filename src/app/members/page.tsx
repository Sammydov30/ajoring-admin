"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { KYC_STATUSES, staffApi, type KycStatus, type MemberResponse, type PageResponse } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { toFormError } from "@/lib/errors";
import { AppShell } from "@/components/AppShell";
import { Alert, Badge, Button, Card, Spinner } from "@/components/ui";

const FILTERS: Array<{ value: KycStatus | null; label: string }> = [
  { value: null, label: "All" },
  ...KYC_STATUSES.map((s) => ({ value: s, label: s.charAt(0) + s.slice(1).toLowerCase() })),
];

function MembersBody() {
  const { authFetch } = useAuth();
  const router = useRouter();
  const [status, setStatus] = useState<KycStatus | null>("PENDING");
  const [page, setPage] = useState(0);
  const [data, setData] = useState<PageResponse<MemberResponse> | null>(null);
  const [error, setError] = useState("");

  const fetchPage = useCallback(
    () => authFetch((t) => staffApi.listMembers(t, status, page)),
    [authFetch, status, page],
  );

  // Loading is derived: data is null (cleared by the handlers below, and on
  // first mount) until a result arrives. No setState runs in the effect body.
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetchPage();
        if (active) {
          setData(res);
          setError("");
        }
      } catch (err) {
        if (active) setError(toFormError(err).message);
      }
    })();
    return () => {
      active = false;
    };
  }, [fetchPage]);

  function changeFilter(next: KycStatus | null) {
    setData(null);
    setError("");
    setStatus(next);
    setPage(0);
  }

  function goToPage(next: number) {
    setData(null);
    setError("");
    setPage(next);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-fg">Members</h1>
        <p className="mt-1 text-sm text-muted">Review member profiles and KYC submissions.</p>
      </div>

      <div className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.label}
            onClick={() => changeFilter(f.value)}
            className={
              status === f.value
                ? "rounded-full bg-brand-700 px-4 py-1.5 text-sm font-semibold text-white"
                : "rounded-full border border-border bg-surface px-4 py-1.5 text-sm font-medium text-fg hover:bg-surface-2"
            }
          >
            {f.label}
          </button>
        ))}
      </div>

      {error && <Alert tone="error">{error}</Alert>}

      <Card className="overflow-hidden">
        {!data && !error ? (
          <div className="flex justify-center py-12">
            <Spinner className="h-7 w-7 text-brand-700" />
          </div>
        ) : !data || data.content.length === 0 ? (
          <p className="px-6 py-12 text-center text-sm text-muted">No members match this filter.</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border bg-surface-2 text-xs uppercase tracking-wide text-muted">
              <tr>
                <th className="px-6 py-3 font-semibold">Member</th>
                <th className="px-6 py-3 font-semibold">Member no.</th>
                <th className="px-6 py-3 font-semibold">KYC</th>
                <th className="px-6 py-3 font-semibold">Joined</th>
                <th className="px-6 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {data.content.map((m) => (
                <tr
                  key={m.id}
                  className="cursor-pointer hover:bg-surface-2"
                  onClick={() => router.push(`/members/${m.publicId}`)}
                >
                  <td className="px-6 py-3 font-medium text-fg">
                    {m.firstName} {m.lastName}
                  </td>
                  <td className="px-6 py-3 text-muted">{m.memberNo}</td>
                  <td className="px-6 py-3">
                    <Badge value={m.kycStatus} />
                  </td>
                  <td className="px-6 py-3 text-muted">{new Date(m.createdAt).toLocaleDateString()}</td>
                  <td className="px-6 py-3 text-right">
                    <Link
                      href={`/members/${m.publicId}`}
                      onClick={(e) => e.stopPropagation()}
                      className="font-semibold text-brand-700 hover:underline"
                    >
                      Review
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      {data && data.totalPages > 1 && (
        <div className="flex items-center justify-between text-sm">
          <span className="text-muted">
            Page {data.page + 1} of {data.totalPages} · {data.totalElements} members
          </span>
          <div className="flex gap-2">
            <Button variant="secondary" disabled={data.page === 0} onClick={() => goToPage(data.page - 1)}>
              Previous
            </Button>
            <Button
              variant="secondary"
              disabled={data.page >= data.totalPages - 1}
              onClick={() => goToPage(data.page + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function MembersPage() {
  return (
    <AppShell>
      <MembersBody />
    </AppShell>
  );
}
