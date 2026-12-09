"use client";

// Authenticated staff chrome: a fixed sidebar (off-canvas drawer on small
// screens) and a sticky navbar with a theme toggle and the signed-in staff
// member. Guards its children - loader while auth resolves, redirect to /login
// with no user, and a refusal for non-staff accounts (a plain MEMBER has no
// business in the admin console).

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Users, Landmark, Banknote, Megaphone, BarChart3, ScrollText, SlidersHorizontal, Settings, Bell, LogOut, Menu, X, type LucideIcon } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { BrandMark } from "@/components/BrandMark";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Alert, PageLoader } from "@/components/ui";

const STAFF_ROLES = ["TELLER", "LOAN_OFFICER", "ADMIN", "AUDITOR"];

interface NavItem {
  href: "/members" | "/loans" | "/withdrawals" | "/broadcasts" | "/reports" | "/audit" | "/config" | "/settings";
  label: string;
  icon: LucideIcon;
  /** When set, the item shows only for a user holding one of these roles. */
  requires?: string[];
}

const NAV: NavItem[] = [
  { href: "/members", label: "Members", icon: Users },
  { href: "/loans", label: "Loans", icon: Landmark },
  { href: "/withdrawals", label: "Withdrawals", icon: Banknote, requires: ["TELLER", "ADMIN"] },
  { href: "/broadcasts", label: "Broadcasts", icon: Megaphone, requires: ["ADMIN", "AUDITOR"] },
  { href: "/reports", label: "Reports", icon: BarChart3, requires: ["ADMIN", "AUDITOR"] },
  { href: "/audit", label: "Audit", icon: ScrollText, requires: ["ADMIN", "AUDITOR"] },
  { href: "/config", label: "Configuration", icon: SlidersHorizontal, requires: ["ADMIN"] },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function isStaff(roles: string[]): boolean {
  return roles.some((r) => STAFF_ROLES.includes(r));
}

function initials(email: string): string {
  return email.slice(0, 2).toUpperCase();
}

function NavLinks({
  pathname,
  roles,
  onNavigate,
}: {
  pathname: string;
  roles: string[];
  onNavigate?: () => void;
}) {
  const items = NAV.filter((n) => !n.requires || n.requires.some((r) => roles.includes(r)));
  return (
    <nav className="flex flex-col gap-1">
      {items.map(({ href, label, icon: Icon }) => {
        const active = pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={
              active
                ? "relative flex items-center gap-3 rounded-xl bg-brand-500/10 px-3 py-2.5 text-sm font-semibold text-brand-700 dark:text-brand-200"
                : "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-muted transition-colors hover:bg-surface-2 hover:text-fg"
            }
          >
            {active && (
              <span className="absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-brand-500" />
            )}
            <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

function UserCard({ email, role, onSignOut }: { email: string; role: string; onSignOut: () => void }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-border bg-surface-2/60 p-2.5">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-600 text-xs font-bold text-white">
        {initials(email)}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-xs font-medium text-fg" title={email}>
          {email}
        </span>
        <span className="block text-[11px] font-semibold uppercase tracking-wide text-brand-600 dark:text-brand-300">
          {role}
        </span>
      </span>
      <button
        type="button"
        onClick={onSignOut}
        aria-label="Sign out"
        className="rounded-lg p-2 text-muted transition-colors hover:bg-surface hover:text-red-600 dark:hover:text-red-400"
      >
        <LogOut className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const { user, loading, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    if (!loading && !user) router.replace("/login");
  }, [loading, user, router]);

  if (loading || !user) return <PageLoader />;

  const primaryRole = user.roles.find((r) => STAFF_ROLES.includes(r)) ?? user.roles[0];
  const section = NAV.find((n) => pathname.startsWith(n.href))?.label ?? "AjoRing";
  const signOut = () => void logout().then(() => router.replace("/login"));

  return (
    <div className="min-h-screen bg-bg">
      {/* Desktop sidebar */}
      <aside className="theme-transition fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-border bg-surface lg:flex">
        <div className="flex h-16 items-center border-b border-border px-5">
          <Link href="/members" aria-label="AjoRing staff home">
            <BrandMark />
          </Link>
        </div>
        <div className="flex-1 overflow-y-auto p-3">
          <NavLinks pathname={pathname} roles={user.roles} />
        </div>
        <div className="border-t border-border p-3">
          <UserCard email={user.email} role={primaryRole} onSignOut={signOut} />
        </div>
      </aside>

      {/* Mobile drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="Close menu"
            className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="absolute inset-y-0 left-0 flex w-72 max-w-[82%] flex-col border-r border-border bg-surface shadow-2xl">
            <div className="flex h-16 items-center justify-between border-b border-border px-5">
              <BrandMark />
              <button
                type="button"
                aria-label="Close menu"
                onClick={() => setDrawerOpen(false)}
                className="rounded-lg p-2 text-muted hover:bg-surface-2 hover:text-fg"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3">
              <NavLinks pathname={pathname} roles={user.roles} onNavigate={() => setDrawerOpen(false)} />
            </div>
            <div className="border-t border-border p-3">
              <UserCard email={user.email} role={primaryRole} onSignOut={signOut} />
            </div>
          </aside>
        </div>
      )}

      {/* Main column */}
      <div className="lg:pl-64">
        <header className="theme-transition sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-border bg-bg/80 px-4 backdrop-blur-md sm:px-6">
          <button
            type="button"
            aria-label="Open menu"
            onClick={() => setDrawerOpen(true)}
            className="rounded-xl border border-border bg-surface p-2.5 text-muted hover:bg-surface-2 hover:text-fg lg:hidden"
          >
            <Menu className="h-[18px] w-[18px]" aria-hidden="true" />
          </button>
          <h1 className="text-base font-bold text-fg">{section}</h1>
          <div className="ml-auto flex items-center gap-2">
            <button
              type="button"
              aria-label="Notifications"
              className="rounded-xl border border-border bg-surface p-2.5 text-muted transition-colors hover:bg-surface-2 hover:text-fg"
            >
              <Bell className="h-[18px] w-[18px]" aria-hidden="true" />
            </button>
            <ThemeToggle />
            <Link
              href="/settings"
              aria-label="Your settings"
              title={user.email}
              aria-current={pathname.startsWith("/settings") ? "page" : undefined}
              className="ml-1 hidden h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-brand-600 text-xs font-bold text-white ring-offset-2 ring-offset-bg transition-shadow hover:ring-2 hover:ring-brand-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 sm:flex"
            >
              {initials(user.email)}
            </Link>
          </div>
        </header>

        <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
          {isStaff(user.roles) ? (
            children
          ) : (
            <Alert tone="error">
              Your account doesn&apos;t have staff access. Sign in with a staff account to use the admin
              console.
            </Alert>
          )}
        </main>
      </div>
    </div>
  );
}
