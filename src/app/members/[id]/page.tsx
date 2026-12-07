"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState, type FormEvent } from "react";
import {
  staffApi,
  type KycDocumentResponse,
  type KycDocumentType,
  type MemberResponse,
} from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { toFormError } from "@/lib/errors";
import { AppShell } from "@/components/AppShell";
import { Alert, Badge, Button, Card, Field, PageLoader, Spinner, Textarea } from "@/components/ui";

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
      <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className="mt-0.5 text-sm font-medium text-slate-900">{value || "—"}</dd>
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
          <h1 className="text-2xl font-bold text-slate-900">
            {member.firstName} {member.lastName}
          </h1>
          <p className="mt-1 text-sm text-slate-500">{member.memberNo}</p>
        </div>
        <Badge value={member.kycStatus} />
      </div>

      {member.kycStatus === "REJECTED" && member.rejectionReason && (
        <Alert tone="error">Rejected: {member.rejectionReason}</Alert>
      )}

      <Card className="p-6">
        <h2 className="text-base font-semibold text-slate-900">Profile</h2>
        <dl className="mt-4 grid gap-4 sm:grid-cols-2">
          <Detail label="Date of birth" value={member.dateOfBirth} />
          <Detail label="BVN" value={member.bvnMasked} />
          <Detail label="Address" value={member.address} />
          <Detail label="Joined" value={new Date(member.createdAt).toLocaleString()} />
        </dl>
      </Card>

      <Card className="p-6">
        <h2 className="text-base font-semibold text-slate-900">Documents</h2>
        {docs.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500">No documents uploaded.</p>
        ) : (
          <ul className="mt-4 divide-y divide-slate-100">
            {docs.map((doc) => (
              <li key={doc.id} className="flex items-center justify-between gap-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-900">
                    {TYPE_LABELS[doc.type]} ·{" "}
                    <span className="font-normal text-slate-600">{doc.originalName}</span>
                  </p>
                  <p className="text-xs text-slate-500">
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

      <Card className="p-6">
        <h2 className="text-base font-semibold text-slate-900">KYC decision</h2>
        {actionError && (
          <div className="mt-4">
            <Alert tone="error">{actionError}</Alert>
          </div>
        )}
        {!pending ? (
          <p className="mt-4 text-sm text-slate-500">
            This member&apos;s KYC has already been {member.kycStatus.toLowerCase()}.
          </p>
        ) : !isAdmin ? (
          <p className="mt-4 text-sm text-slate-500">Only an administrator can decide KYC.</p>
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

function MemberDetailRoute() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  return Number.isFinite(id) ? <MemberDetailBody id={id} /> : <Alert tone="error">Invalid member id.</Alert>;
}

// The Suspense boundary wraps everything that reads runtime URL data — both the
// AppShell (usePathname) and the route (useParams) — so this dynamic route can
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
