"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Megaphone, Send, Users, Globe } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { AppShell } from "@/components/AppShell";
import { Alert, Badge, Button, Card, Field, IconChip, Input, Select, Spinner, Textarea } from "@/components/ui";
import {
  staffApi,
  BROADCAST_CATEGORIES,
  BROADCAST_AUDIENCES,
  type BroadcastResponse,
  type BroadcastAudience,
  type NotificationCategory,
} from "@/lib/api";
import { toFormError } from "@/lib/errors";
import { dateTime } from "@/lib/format";

const AUDIENCE_LABEL: Record<BroadcastAudience, string> = {
  ALL_MEMBERS: "All members",
  ALL_USERS: "Everyone (all users)",
};

function titleCase(s: string): string {
  return s.charAt(0) + s.slice(1).toLowerCase();
}

function BroadcastsBody() {
  const { authFetch, user } = useAuth();
  const canSend = (user?.roles ?? []).includes("ADMIN");

  const [history, setHistory] = useState<BroadcastResponse[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const page = await authFetch((t) => staffApi.listBroadcasts(t));
    setHistory(page.content);
    setError("");
  }, [authFetch]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const page = await authFetch((t) => staffApi.listBroadcasts(t));
        if (active) {
          setHistory(page.content);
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
  }, [authFetch]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-fg">Broadcasts</h1>
        <p className="mt-1 text-sm text-muted">
          Send an announcement to members — downtime notices, holiday wishes, public events. It lands in
          each recipient&apos;s in-app feed and pushes to their devices.
        </p>
      </div>

      {error && <Alert tone="error">{error}</Alert>}

      {canSend ? (
        <Compose onSent={() => void load()} />
      ) : (
        <Alert tone="info">Only an admin can send broadcasts. You can review the history below.</Alert>
      )}

      <Card className="overflow-hidden">
        <div className="flex items-center gap-2 border-b border-border px-5 py-4">
          <IconChip icon={Megaphone} tone="slate" className="h-9 w-9" />
          <h2 className="text-base font-bold text-fg">History</h2>
        </div>
        {!loaded ? (
          <div className="flex justify-center py-12">
            <Spinner className="h-7 w-7 text-brand-700" />
          </div>
        ) : history.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-muted">No broadcasts sent yet.</p>
        ) : (
          <ul className="divide-y divide-border">
            {history.map((b) => (
              <li key={b.id} className="px-5 py-4">
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-fg">{b.title}</p>
                    <p className="mt-0.5 text-sm text-muted">{b.body}</p>
                    <p className="tabular mt-1.5 text-xs text-muted">
                      {dateTime(b.createdAt)} · {AUDIENCE_LABEL[b.audience]} · {b.recipientCount}{" "}
                      recipient{b.recipientCount === 1 ? "" : "s"}
                    </p>
                  </div>
                  <Badge value={b.category} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

function Compose({ onSent }: { onSent: () => void }) {
  const { authFetch } = useAuth();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [category, setCategory] = useState<NotificationCategory>("ANNOUNCEMENT");
  const [audience, setAudience] = useState<BroadcastAudience>("ALL_MEMBERS");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    setSent(null);
    try {
      const res = await authFetch((t) => staffApi.sendBroadcast(t, { title, body, category, audience }));
      setSent(`Sent to ${res.recipientCount} recipient${res.recipientCount === 1 ? "" : "s"}.`);
      setTitle("");
      setBody("");
      onSent();
    } catch (err) {
      setError(toFormError(err).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="p-6">
      <div className="flex items-center gap-2">
        <IconChip icon={Megaphone} tone="brand" className="h-9 w-9" />
        <h2 className="text-base font-bold text-fg">Compose a broadcast</h2>
      </div>
      <form onSubmit={(e) => void submit(e)} className="mt-4 space-y-4">
        <Field label="Title" htmlFor="b-title">
          <Input
            id="b-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Scheduled maintenance tonight"
            maxLength={120}
            required
          />
        </Field>
        <Field label="Message" htmlFor="b-body">
          <Textarea
            id="b-body"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="e.g. Online banking will be unavailable from 2-3am for maintenance."
            maxLength={1000}
            required
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Category" htmlFor="b-cat">
            <Select id="b-cat" value={category} onChange={(e) => setCategory(e.target.value as NotificationCategory)}>
              {BROADCAST_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {titleCase(c)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Audience" htmlFor="b-aud">
            <Select id="b-aud" value={audience} onChange={(e) => setAudience(e.target.value as BroadcastAudience)}>
              {BROADCAST_AUDIENCES.map((a) => (
                <option key={a} value={a}>
                  {AUDIENCE_LABEL[a]}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <div className="flex items-center gap-2 text-xs text-muted">
          {audience === "ALL_MEMBERS" ? (
            <Users className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Globe className="h-4 w-4" aria-hidden="true" />
          )}
          {audience === "ALL_MEMBERS"
            ? "Reaches everyone with a member profile."
            : "Reaches every registered account, staff included."}
        </div>
        {error && <Alert tone="error">{error}</Alert>}
        {sent && <Alert tone="success">{sent}</Alert>}
        <Button type="submit" loading={busy} disabled={!title.trim() || !body.trim()}>
          <Send className="h-4 w-4" aria-hidden="true" />
          Send broadcast
        </Button>
      </form>
    </Card>
  );
}

export default function BroadcastsPage() {
  return (
    <AppShell>
      <BroadcastsBody />
    </AppShell>
  );
}
