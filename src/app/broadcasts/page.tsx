"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Megaphone, Send, Users, Globe, CalendarClock, Gift, Trash2, Pause, Play } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { AppShell } from "@/components/AppShell";
import { Alert, Badge, Button, Card, Field, IconChip, Input, Select, Spinner, Textarea } from "@/components/ui";
import {
  staffApi,
  BROADCAST_CATEGORIES,
  BROADCAST_AUDIENCES,
  SCHEDULE_TYPES,
  type BroadcastResponse,
  type BroadcastAudience,
  type NotificationCategory,
  type ScheduledBroadcastResponse,
  type ScheduleType,
} from "@/lib/api";
import { toFormError } from "@/lib/errors";
import { dateTime, shortDate } from "@/lib/format";

const AUDIENCE_LABEL: Record<BroadcastAudience, string> = {
  ALL_MEMBERS: "All members",
  ALL_USERS: "Everyone (all users)",
};

const SCHEDULE_LABEL: Record<ScheduleType, string> = {
  ONCE: "Once, on a date",
  ANNUAL: "Every year",
};

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function titleCase(s: string): string {
  return s.charAt(0) + s.slice(1).toLowerCase();
}

function scheduleSummary(b: ScheduledBroadcastResponse): string {
  if (b.scheduleType === "ANNUAL" && b.sendMonth && b.sendDay) {
    return `Every year on ${MONTHS[b.sendMonth - 1]} ${b.sendDay}`;
  }
  if (b.scheduleType === "ONCE" && b.sendOn) {
    return `Once on ${shortDate(b.sendOn)}`;
  }
  return SCHEDULE_LABEL[b.scheduleType];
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

      <ScheduledSection canManage={canSend} />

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

function ScheduledSection({ canManage }: { canManage: boolean }) {
  const { authFetch } = useAuth();
  const [items, setItems] = useState<ScheduledBroadcastResponse[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = useCallback(async () => {
    const list = await authFetch((t) => staffApi.listScheduledBroadcasts(t));
    setItems(list);
    setError("");
  }, [authFetch]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const list = await authFetch((t) => staffApi.listScheduledBroadcasts(t));
        if (active) {
          setItems(list);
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

  const toggle = async (b: ScheduledBroadcastResponse) => {
    setBusyId(b.id);
    try {
      await authFetch((t) => staffApi.toggleScheduledBroadcast(t, b.id, !b.active));
      await load();
    } catch (err) {
      setError(toFormError(err).message);
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (b: ScheduledBroadcastResponse) => {
    if (!window.confirm(`Delete the scheduled broadcast "${b.title}"? This cannot be undone.`)) return;
    setBusyId(b.id);
    try {
      await authFetch((t) => staffApi.deleteScheduledBroadcast(t, b.id));
      await load();
    } catch (err) {
      setError(toFormError(err).message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      {canManage && <ScheduleCompose onSaved={() => void load()} />}

      <Card className="overflow-hidden">
        <div className="flex items-center gap-2 border-b border-border px-5 py-4">
          <IconChip icon={CalendarClock} tone="slate" className="h-9 w-9" />
          <div>
            <h2 className="text-base font-bold text-fg">Scheduled &amp; automatic</h2>
            <p className="text-xs text-muted">
              Set once and left to run. Birthday greetings are configured under Settings.
            </p>
          </div>
        </div>
        {error && (
          <div className="px-5 pt-4">
            <Alert tone="error">{error}</Alert>
          </div>
        )}
        {!loaded ? (
          <div className="flex justify-center py-12">
            <Spinner className="h-7 w-7 text-brand-700" />
          </div>
        ) : items.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-muted">Nothing scheduled yet.</p>
        ) : (
          <ul className="divide-y divide-border">
            {items.map((b) => (
              <li key={b.id} className="px-5 py-4">
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-fg">{b.title}</p>
                      <Badge value={b.active ? "Active" : "Paused"} />
                    </div>
                    <p className="mt-0.5 text-sm text-muted">{b.body}</p>
                    <p className="mt-1.5 text-xs text-muted">
                      {scheduleSummary(b)} · {AUDIENCE_LABEL[b.audience]}
                      {b.lastSentOn ? ` · last sent ${shortDate(b.lastSentOn)}` : " · not sent yet"}
                    </p>
                  </div>
                  {canManage && (
                    <div className="flex shrink-0 items-center gap-2">
                      <Button
                        variant="secondary"
                        className="cursor-pointer"
                        loading={busyId === b.id}
                        onClick={() => void toggle(b)}
                        title={b.active ? "Pause" : "Resume"}
                      >
                        {b.active ? (
                          <Pause className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Play className="h-4 w-4" aria-hidden="true" />
                        )}
                        {b.active ? "Pause" : "Resume"}
                      </Button>
                      <Button
                        variant="danger"
                        className="cursor-pointer"
                        disabled={busyId === b.id}
                        onClick={() => void remove(b)}
                        title="Delete"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

function ScheduleCompose({ onSaved }: { onSaved: () => void }) {
  const { authFetch } = useAuth();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [category, setCategory] = useState<NotificationCategory>("ANNOUNCEMENT");
  const [audience, setAudience] = useState<BroadcastAudience>("ALL_MEMBERS");
  const [scheduleType, setScheduleType] = useState<ScheduleType>("ONCE");
  const [sendOn, setSendOn] = useState("");
  const [month, setMonth] = useState(1);
  const [day, setDay] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    setSaved(null);
    try {
      await authFetch((t) =>
        staffApi.createScheduledBroadcast(t, {
          title,
          body,
          category,
          audience,
          scheduleType,
          ...(scheduleType === "ONCE" ? { sendOn } : { month, day }),
        }),
      );
      setSaved(
        scheduleType === "ONCE"
          ? `Scheduled to send on ${shortDate(sendOn)}.`
          : `Scheduled every year on ${MONTHS[month - 1]} ${day}.`,
      );
      setTitle("");
      setBody("");
      setSendOn("");
      onSaved();
    } catch (err) {
      setError(toFormError(err).message);
    } finally {
      setBusy(false);
    }
  };

  const canSubmit = title.trim() && body.trim() && (scheduleType === "ONCE" ? !!sendOn : true);

  return (
    <Card className="p-6">
      <div className="flex items-center gap-2">
        <IconChip icon={Gift} tone="brand" className="h-9 w-9" />
        <h2 className="text-base font-bold text-fg">Schedule a broadcast</h2>
      </div>
      <p className="mt-1 text-sm text-muted">
        Set an announcement to send itself — once on a date, or every year (public holidays,
        anniversaries). Pause or delete it any time.
      </p>
      <form onSubmit={(e) => void submit(e)} className="mt-4 space-y-4">
        <Field label="Title" htmlFor="s-title">
          <Input
            id="s-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Happy Independence Day"
            maxLength={120}
            required
          />
        </Field>
        <Field label="Message" htmlFor="s-body">
          <Textarea
            id="s-body"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="e.g. Wishing all our members a joyful celebration."
            maxLength={1000}
            required
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Category" htmlFor="s-cat">
            <Select id="s-cat" value={category} onChange={(e) => setCategory(e.target.value as NotificationCategory)}>
              {BROADCAST_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {titleCase(c)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Audience" htmlFor="s-aud">
            <Select id="s-aud" value={audience} onChange={(e) => setAudience(e.target.value as BroadcastAudience)}>
              {BROADCAST_AUDIENCES.map((a) => (
                <option key={a} value={a}>
                  {AUDIENCE_LABEL[a]}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="When" htmlFor="s-type">
            <Select id="s-type" value={scheduleType} onChange={(e) => setScheduleType(e.target.value as ScheduleType)}>
              {SCHEDULE_TYPES.map((s) => (
                <option key={s} value={s}>
                  {SCHEDULE_LABEL[s]}
                </option>
              ))}
            </Select>
          </Field>
          {scheduleType === "ONCE" ? (
            <Field label="Send on" htmlFor="s-date">
              <Input id="s-date" type="date" value={sendOn} onChange={(e) => setSendOn(e.target.value)} required />
            </Field>
          ) : (
            <Field label="Every year on" htmlFor="s-month">
              <div className="flex gap-2">
                <Select id="s-month" value={month} onChange={(e) => setMonth(Number(e.target.value))}>
                  {MONTHS.map((m, i) => (
                    <option key={m} value={i + 1}>
                      {m}
                    </option>
                  ))}
                </Select>
                <Select
                  aria-label="Day"
                  value={day}
                  onChange={(e) => setDay(Number(e.target.value))}
                  className="w-24"
                >
                  {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </Select>
              </div>
            </Field>
          )}
        </div>
        {error && <Alert tone="error">{error}</Alert>}
        {saved && <Alert tone="success">{saved}</Alert>}
        <Button type="submit" className="cursor-pointer" loading={busy} disabled={!canSubmit}>
          <CalendarClock className="h-4 w-4" aria-hidden="true" />
          Schedule broadcast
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
