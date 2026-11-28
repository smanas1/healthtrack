# ShantiTrack — Calm, Anxiety & Weight Tracker

Mobile-first Next.js App Router PWA backed by Turso (libSQL) with multi-user registration/login and per-user isolated profiles.

## Deploy to Vercel

### Option 1: GitHub + Vercel Dashboard (Recommended)
1. Push this repository to GitHub (`.env.local` is ignored by `.gitignore`).
2. Go to [vercel.com/new](https://vercel.com/new) and import the repository.
3. Under **Environment Variables**, add:
   - `TURSO_DATABASE_URL` = your `libsql://...turso.io` URL
   - `TURSO_AUTH_TOKEN` = your Turso auth token
4. Click **Deploy**.
   - `vercel.json` pins serverless functions to `bom1` (Mumbai) to sit close to your `aws-ap-south-1` Turso database for low latency.

### Option 2: Vercel CLI
```bash
npm i -g vercel
vercel login
vercel env add TURSO_DATABASE_URL
vercel env add TURSO_AUTH_TOKEN
vercel --prod
```

## Local Development
```bash
npm install
npm run dev
```
