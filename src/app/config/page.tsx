"use client";

import { useCallback, useEffect, useState } from "react";
import { SlidersHorizontal, Check } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { AppShell } from "@/components/AppShell";
import { Alert, Button, Card, IconChip, Input, Select, Spinner } from "@/components/ui";
import { staffApi, type AppSetting } from "@/lib/api";
import { toFormError } from "@/lib/errors";

function titleForKey(key: string): string {
  const last = key.split(".").pop() ?? key;
  return last.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function ConfigBody() {
  const { authFetch } = useAuth();
  const [settings, setSettings] = useState<AppSetting[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await authFetch((t) => staffApi.listSettings(t));
        if (active) {
          setSettings(res);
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

  const onSaved = useCallback((saved: AppSetting) => {
    setSettings((prev) => prev.map((s) => (s.key === saved.key ? saved : s)));
  }, []);

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <Spinner className="h-7 w-7 text-brand-500" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <IconChip icon={SlidersHorizontal} tone="brand" className="h-10 w-10" />
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-fg">Configuration</h2>
          <p className="mt-1 text-sm text-muted">Runtime settings that steer how the app behaves.</p>
        </div>
      </div>

      {error && <Alert tone="error">{error}</Alert>}

      <div className="space-y-3">
        {settings.map((s) => (
          <SettingRow key={s.key} setting={s} onSaved={onSaved} />
        ))}
      </div>
    </div>
  );
}

function SettingRow({ setting, onSaved }: { setting: AppSetting; onSaved: (s: AppSetting) => void }) {
  const { authFetch } = useAuth();
  const [value, setValue] = useState(setting.value);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  const dirty = value !== setting.value;

  const save = async () => {
    setSaving(true);
    setError("");
    try {
      const res = await authFetch((t) => staffApi.updateSetting(t, setting.key, value));
      onSaved(res);
      setSaved(true);
      setTimeout(() => setSaved(false), 1800);
    } catch (err) {
      setError(toFormError(err).message);
      setValue(setting.value);
    } finally {
      setSaving(false);
    }
  };

  const control = () => {
    if (setting.type === "BOOLEAN") {
      return (
        <Select value={value} onChange={(e) => setValue(e.target.value)} className="w-40">
          <option value="true">Enabled</option>
          <option value="false">Disabled</option>
        </Select>
      );
    }
    if (setting.allowedValues.length > 0) {
      return (
        <Select value={value} onChange={(e) => setValue(e.target.value)} className="w-56">
          {setting.allowedValues.map((v) => (
            <option key={v} value={v}>
              {v}
            </option>
          ))}
        </Select>
      );
    }
    return (
      <Input
        value={value}
        inputMode={setting.type === "DECIMAL" || setting.type === "INTEGER" ? "decimal" : "text"}
        onChange={(e) => setValue(e.target.value)}
        className="w-56"
      />
    );
  };

  return (
    <Card className="flex flex-wrap items-center justify-between gap-4 p-4">
      <div className="min-w-0">
        <p className="font-semibold text-fg">{titleForKey(setting.key)}</p>
        <p className="text-sm text-muted">{setting.description}</p>
        <p className="mt-0.5 text-xs text-muted/70">{setting.key}</p>
        {error && <p className="mt-1 text-xs font-medium text-danger">{error}</p>}
      </div>
      <div className="flex items-center gap-2">
        {control()}
        <Button onClick={save} loading={saving} disabled={!dirty || saving}>
          {saved ? <Check className="h-4 w-4" aria-hidden="true" /> : null}
          {saved ? "Saved" : "Save"}
        </Button>
      </div>
    </Card>
  );
}

export default function ConfigPage() {
  return (
    <AppShell>
      <ConfigBody />
    </AppShell>
  );
}
