# BetMali

African sports betting platform targeting Uganda and Africa. Built with React/TypeScript/Vite + Firebase + Supabase. Deployed on Vercel as a serverless SPA.

## Architecture

- **Frontend**: React + TypeScript + Vite + Tailwind + shadcn/ui
- **Auth & Wallet**: Firebase Auth + Firestore
- **Sports data**: Supabase (external API)
- **Virtual results**: Fortebet.ug proxy via Vercel serverless (`api/vs-results.js`)
- **Deployment**: Vercel (SPA rewrites + serverless functions + cron jobs)

## Key Files

- `src/contexts/AuthContext.tsx` — Auth, wallet, placeBet (atomic), virtual/sports bet settlement
- `src/services/vsResultsSync.ts` — Polls vs-results API every 1s, saves to Firestore with hash deduplication
- `src/pages/VirtualSoccerResults.tsx` — Real-time Firestore listener for virtual results
- `src/components/VirtualBetSlip.tsx` — Desktop virtual bet slip
- `src/components/VirtualMobileBetSlipDrawer.tsx` — Mobile virtual bet slip
- `api/vs-results.js` — Vercel proxy for Fortebet virtual results
- `api/settle-virtual-bets.js` — Server-side 24/7 bet settlement via Firebase Admin
- `vercel.json` — Vercel config: SPA rewrites + cron job for settlement
- `index.html` — Africa-optimized SEO with Schema.org structured data

## Virtual Bet System

### Settlement (24/7 server-side)
- `api/settle-virtual-bets.js` — Vercel serverless function using Firebase Admin SDK
  - Queries all users' pending virtual bets via Firestore collection group
  - Resolves 1X2, double chance, BTTS, over/under, correct score, and more
  - Credits winners atomically via Firestore transactions
  - Triggered by: (1) Vercel Cron every minute, (2) client fetch after each vs_results update
- Vercel Cron schedule: `* * * * *` (every minute) — requires Vercel Pro; free tier = daily
- `FIREBASE_ADMIN_CREDENTIALS` env var set in Replit and must also be set in Vercel dashboard

### placeBet Atomicity
- Uses `writeBatch` to atomically deduct balance AND create bet doc in one network call
- Prevents money being lost when Firestore quota is exceeded mid-write

### Virtual Bet Slip Rules
- 2% bonus payout when user selects 3+ games
- Maximum payout capped at UGX 1,000,000 — UI shows warning and blocks submission
- Both desktop and mobile slips enforce these rules

## Environment Variables

- `FIREBASE_ADMIN_CREDENTIALS` — Full Firebase Admin service account JSON (stringified)
- Firebase client config — hardcoded in `src/firebase.ts`
- Supabase config — hardcoded in `src/supabaseClient.ts`

## Running

```bash
npm run dev    # Vite dev server on port 8080
npm run build  # Production build to dist/
```
