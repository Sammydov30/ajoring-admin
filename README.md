# AjoRing Admin

The staff admin panel for AjoRing. Next.js (App Router) · React · TypeScript · Tailwind CSS.
Its own git repository, deployed independently; it talks to the AjoRing API.

> Runs in a **Node 20 container**, so the host Node version does not matter. Dev port is **3001**
> (so it runs alongside the member web app on 3000).

## Run it (Docker — recommended)

Start the backend first (`../backend`: `docker compose up --build`), then:

```bash
docker compose up
```

Open http://localhost:3001.

## Run it (local Node)

Requires Node 20+.

```bash
cp .env.example .env.local
npm install
npm run dev -- -p 3001
```

## Notes

- Staff accounts are created by an administrator (not self-registered), so the panel has
  sign-in only. Role-gated staff tools (member management, KYC/loan approvals, reports, audit
  viewer) arrive with backend milestones 2, 5 and 6.
- Shares the same API contract as the member web app; the typed client is duplicated for now
  and will be replaced by a generated client from the API's `openapi.json`.
- Commits and PRs carry no co-author / generated-by trailers.
