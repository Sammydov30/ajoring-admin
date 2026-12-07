"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useAuth } from "@/lib/auth-context";

export default function AdminDashboardPage() {
  const router = useRouter();
  const { user, loading, logout } = useAuth();

  useEffect(() => {
    if (!loading && !user) router.replace("/login");
  }, [loading, user, router]);

  if (loading) {
    return <main className="flex flex-1 items-center justify-center p-8 text-gray-500">Loading…</main>;
  }
  if (!user) return null;

  async function onLogout() {
    await logout();
    router.replace("/login");
  }

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 p-8">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Admin</h1>
        <button
          onClick={onLogout}
          className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium transition hover:bg-gray-50"
        >
          Sign out
        </button>
      </header>

      <section className="mt-8 rounded-xl border border-gray-200 p-6">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-400">Signed in as</h2>
        <dl className="mt-4 grid grid-cols-3 gap-y-3 text-sm">
          <dt className="text-gray-500">Email</dt><dd className="col-span-2 font-medium">{user.email}</dd>
          <dt className="text-gray-500">Roles</dt><dd className="col-span-2 font-medium">{user.roles.join(", ")}</dd>
          <dt className="text-gray-500">Status</dt><dd className="col-span-2 font-medium">{user.status}</dd>
        </dl>
      </section>

      <section className="mt-6 rounded-xl border border-dashed border-gray-300 p-6 text-sm text-gray-500">
        Staff tools — member management, KYC approvals, loan approvals, reports and the audit
        viewer — appear here as those API modules are built (blueprint milestones 2, 5 and 6).
      </section>
    </main>
  );
}
