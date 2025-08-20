<!-- senior-loop -->
# Stride
Stride is an employee-growth and career-progression application. It supports goals and milestones, work evidence and verification, coaching, review cycles, development plans, role frameworks, career conversations, audit records, privacy requests, and review-oriented AI summaries.

## Stack
Next.js, React, Vite, Prisma, Tailwind CSS, TypeScript, Zod, Vitest

## Run locally
```bash
npm install
cp -n .env.example .env   # then fill it in
docker compose up -d postgres
npm run db:push
npm run db:seed
npm run dev
```

## Check your work
```bash
npm test
npm run lint
```
Check which database the tests use before running them, and never point them at data you want to keep.

## Layout
- `prisma/`
- `src/`: app, components, lib, modules
- `tests/`: helpers, integration, unit

## Rules
- Before writing code, explain your plan in plain English and wait for my OK.
- Make small changes: one slice a user can do end to end, readable in about two minutes.
- Never delete or rewrite files I did not mention.
- No new libraries, and no changes to stored data shapes, without asking.
- If the same bug survives two fixes, stop and tell me what you learned so I can restart clean.
- Money and quantities are stored as integer minor units (`amountCents`). Keep each column's type and never do this math in floating point.
- In your summary, point me to every changed line that touches money, deletes or reshapes data, controls access, or sends data outside the app.

## Done means
Tests and typecheck pass where the project has them, and I have opened the page and seen it work.
