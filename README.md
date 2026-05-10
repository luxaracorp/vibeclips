# Vibedits

AI-powered video clip generation. Upload a video, transcribe audio with Groq, find the longest speaking section, trim it, add watermark, download.

## Tech Stack
- React + TypeScript + Vite
- FFmpeg.wasm (in-browser video processing)
- Groq API (whisper transcription)
- Space Grotesk typography
- Deployed to Cloudflare Pages

## Deploy to Cloudflare Pages

### Option 1: Wrangler CLI (Recommended)
```bash
# Install wrangler if you haven't
npm install -g wrangler

# Login to Cloudflare
wrangler login

# Deploy the dist folder
wrangler pages deploy dist
```

### Option 2: Drag & Drop
1. Run `npm run build` locally
2. Go to [Cloudflare Pages Dashboard](https://dash.cloudflare.com/pages)
3. Click "Create a project" → "Upload assets"
4. Drag the `dist/` folder
5. Done!

### Option 3: Git Integration
1. Push code to GitHub
2. Connect repo in Cloudflare Pages
3. Build command: `npm run build`
4. Output directory: `dist`

## Development

```bash
# Install dependencies
npm install

# Start dev server
npm run dev

# Build for production
npm run build

# Preview production build locally
npm run preview
```

## Groq API Key

The API key is hardcoded in `src/App.tsx` for testing. For production, move it to environment variables or use a backend proxy.

## Features
- Drag & drop video upload (max 500MB)
- AI transcription with Groq Whisper
- Auto-detects longest uninterrupted speaking section
- Trims video with FFmpeg.wasm
- Adds "vibedits.pages.dev" watermark
- Download as MP4
- Fallback: if transcription fails, trims first 60 seconds

## Browser Requirements
- Chrome/Edge/Firefox (modern versions)
- WebAssembly support required
- ~500MB free memory for video processing

## Luxara Corporation
A Luxara Corporation Product - https://luxara.pages.dev
