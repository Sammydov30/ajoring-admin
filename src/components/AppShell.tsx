"use client";

// Authenticated staff chrome: top nav, signed-in user, sign-out. Guards its
// children — shows a loader while auth resolves, redirects to /login when there
// is no user, and refuses non-staff accounts (a plain MEMBER has no business
// in the admin console).

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useAuth } from "@/lib/auth-context";
import { Alert, Button, PageLoader } from "@/components/ui";

const STAFF_ROLES = ["TELLER", "LOAN_OFFICER", "ADMIN", "AUDITOR"];

const NAV = [
  { href: "/members", label: "Members" },
  { href: "/settings", label: "Settings" },
];

export function isStaff(roles: string[]): boolean {
  return roles.some((r) => STAFF_ROLES.includes(r));
}

export function AppShell({ children }: { children: ReactNode }) {
  const { user, loading, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!loading && !user) router.replace("/login");
  }, [loading, user, router]);

  if (loading || !user) return <PageLoader />;

  const primaryRole = user.roles.find((r) => STAFF_ROLES.includes(r)) ?? user.roles[0];

  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-8">
            <Link href="/members" className="flex items-baseline gap-2">
              <span className="text-lg font-extrabold tracking-tight text-brand-700">AjoRing</span>
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">Staff</span>
            </Link>
            <nav className="hidden items-center gap-1 sm:flex">
              {NAV.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className={
                    pathname.startsWith(item.href)
                      ? "rounded-lg bg-brand-50 px-3 py-1.5 text-sm font-semibold text-brand-700"
                      : "rounded-lg px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-100"
                  }
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden text-sm text-slate-500 md:inline">
              {user.email} · <span className="font-medium text-slate-700">{primaryRole}</span>
            </span>
            <Button variant="secondary" onClick={() => void logout().then(() => router.replace("/login"))}>
              Sign out
            </Button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8">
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
  );
}
