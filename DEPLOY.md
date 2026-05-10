# Vibedits — Cloudflare Deployment Guide

## Architecture

- **Frontend**: React + Vite → Cloudflare Pages
- **Backend**: Cloudflare Worker (`worker/`)
- **Storage**: Cloudflare R2 bucket
- **AI**: Groq Whisper API (server-side only)
- **Video Processing**: FFmpeg WASM inside Worker

## Prerequisites

1. Cloudflare account (free tier works for R2 + Pages)
2. Wrangler CLI installed: `npm install -g wrangler`
3. Groq API key

## Step 1: Create R2 Bucket

```bash
wrangler r2 bucket create vibeclips-processing
```

## Step 2: Deploy Worker

```bash
cd worker
npx wrangler deploy
```

Then set the Groq API key as a secret:

```bash
npx wrangler secret put GROQ_API_KEY
# Enter your Groq API key when prompted
```

## Step 3: Build & Deploy Frontend

```bash
# In project root
npm run build
```

Set the Worker URL:

```bash
# Create .env.production
echo "VITE_WORKER_URL=https://vibeclips-worker.YOUR_ACCOUNT.workers.dev" > .env.production
```

Deploy to Cloudflare Pages:

```bash
npx wrangler pages deploy dist
```

Or connect your GitHub repo to Cloudflare Pages for auto-deploy.

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/upload` | Upload video, returns jobId |
| GET | `/api/status/:jobId` | Poll processing status |
| GET | `/api/download/:jobId` | Download processed MP4 |
| GET | `/api/health` | Health check + FFmpeg status |

## Important Notes

- **Paid Workers required**: FFmpeg processing needs ~30s CPU time. Free tier is limited to 50ms.
- **Short clips only**: Designed for viral moments under 3 minutes.
- **R2 Lifecycle**: Set bucket lifecycle rule to auto-delete objects after 1 hour to keep costs at zero.
- **FFmpeg WASM**: Loaded from unpkg CDN on first Worker cold start. For production, cache in R2.
