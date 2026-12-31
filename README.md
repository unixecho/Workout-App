# RepUp

**A personal trainer in your pocket: plans for the place you train, every exercise in 3D, the next weight suggested, fuel tracked, and a coach that won't let you quit.** Website, iPhone and Android.

## Stack

Next.js on Vercel · Supabase (database, sign-in, realtime) · Capacitor (iPhone and Android apps) · three.js (3D) · glisse (glass)

## Run it

```bash
npm ci
cp .env.local.example .env.local   # fill in, or: qa/stack.sh up for a local throwaway backend
npm run dev
```

Checks: `npm run typecheck`, `npm run lint`, `npm test`, `npm run test:security`, `npm run test:e2e`.

Phone apps: `npm run app && npx cap sync` (Node 24), then open `ios/` or `android/`. GitHub builds both.

## How this repo operates

The product owner is **non-technical**. This README and [CLAUDE.md](CLAUDE.md) are the source of truth for how the AI assistant (Claude Code) operates on this repo: it acts as the senior engineer and design authority, makes technical decisions autonomously, and only surfaces questions that are genuinely product/scope/cost decisions.

Key documents:

| File | Purpose |
| --- | --- |
| [CLAUDE.md](CLAUDE.md) | Persistent instructions for every assistant session |
| [docs/FD.md](docs/FD.md) | Functional design — screens, flows, states (living doc) |
| [docs/TD.md](docs/TD.md) | Technical design — schema, auth, APIs |
| [docs/LAUNCH.md](docs/LAUNCH.md) | What the owner does to go live and into the stores |
| [store/LISTING.md](store/LISTING.md) | Store texts, forms and pictures |
| [STYLE.md](STYLE.md) | Design system extracted from the reference prototype |
| [TODO.md](TODO.md) | Current work queue |
| [HANDOFF.md](HANDOFF.md) | Session-to-session context handoff |
| [index.html](index.html) | Reference prototype — the design & motion quality bar |
