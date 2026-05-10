import { FFmpeg } from '@ffmpeg/ffmpeg'

export interface Env {
  STORAGE: R2Bucket
  GROQ_API_KEY: string
}

interface JobStatus {
  jobId: string
  state: 'uploaded' | 'transcribing' | 'detecting' | 'rendering' | 'complete' | 'error'
  progress: number
  message: string
  outputUrl: string | null
  error: string | null
  duration: number
  createdAt: number
}

interface TranscriptionSegment {
  start: number
  end: number
  text: string
}

interface PeakMoment {
  start: number
  end: number
  confidence: number
}

// FFmpeg singleton - loaded once per isolate
const ffmpeg = new FFmpeg()
let ffmpegLoaded = false

async function ensureFfmpeg(): Promise<FFmpeg> {
  if (!ffmpegLoaded) {
    console.log('[Worker] Loading FFmpeg WASM...')
    await ffmpeg.load({
      coreURL: 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/umd/ffmpeg-core.js',
      wasmURL: 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/umd/ffmpeg-core.wasm',
    })
    console.log('[Worker] FFmpeg loaded')
    ffmpegLoaded = true
  }
  return ffmpeg
}

// CORS
function corsHeaders(origin: string | null): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': origin || '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  }
}

function jsonResponse(data: unknown, status: number, headers: Record<string, string>): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...headers, 'Content-Type': 'application/json' },
  })
}

// R2 status helpers
async function getStatus(jobId: string, env: Env): Promise<JobStatus | null> {
  const obj = await env.STORAGE.get(`status/${jobId}.json`)
  if (!obj) return null
  return JSON.parse(await obj.text()) as JobStatus
}

async function setStatus(status: JobStatus, env: Env): Promise<void> {
  await env.STORAGE.put(`status/${status.jobId}.json`, JSON.stringify(status), {
    httpMetadata: { contentType: 'application/json' },
  })
}

// Groq Whisper API
async function transcribeWithGroq(audioData: Uint8Array, apiKey: string): Promise<TranscriptionSegment[]> {
  const formData = new FormData()
  formData.append('file', new Blob([audioData.buffer as ArrayBuffer], { type: 'audio/wav' }), 'audio.wav')
  formData.append('model', 'whisper-large-v3-turbo')
  formData.append('response_format', 'verbose_json')
  formData.append('language', 'en')

  const response = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${apiKey}` },
    body: formData,
  })

  if (!response.ok) {
    const errorText = await response.text()
    throw new Error(`Groq API error ${response.status}: ${errorText}`)
  }

  const data = await response.json() as any

  if (!data.segments || data.segments.length === 0) {
    throw new Error('No transcription segments found')
  }

  return data.segments.map((seg: any) => ({
    start: seg.start as number,
    end: seg.end as number,
    text: seg.text as string,
  }))
}

// Peak moment detection
function findPeakMoment(segments: TranscriptionSegment[]): PeakMoment {
  if (!segments || segments.length === 0) {
    return { start: 0, end: 60, confidence: 0.5 }
  }

  let longestStart = segments[0].start
  let longestEnd = segments[0].end
  let longestDuration = segments[0].end - segments[0].start
  let currentStart = segments[0].start
  let currentEnd = segments[0].end
  const gapThreshold = 2.0

  for (let i = 1; i < segments.length; i++) {
    const gap = segments[i].start - currentEnd

    if (gap <= gapThreshold) {
      currentEnd = segments[i].end
      const duration = currentEnd - currentStart

      if (duration > longestDuration && duration >= 15 && duration <= 180) {
        longestDuration = duration
        longestStart = currentStart
        longestEnd = currentEnd
      }
    } else {
      currentStart = segments[i].start
      currentEnd = segments[i].end
    }
  }

  const finalStart = Math.max(0, longestStart)
  const finalEnd = Math.min(longestEnd, finalStart + 180)
  const confidence = Math.min(1, longestDuration / 60)

  return { start: finalStart, end: finalEnd, confidence }
}

// FFmpeg helpers
async function extractAudio(videoData: Uint8Array): Promise<Uint8Array> {
  const ff = await ensureFfmpeg()

  try { await ff.deleteFile('input.mp4') } catch { /* ignore */ }
  try { await ff.deleteFile('audio.wav') } catch { /* ignore */ }

  await ff.writeFile('input.mp4', videoData)

  await ff.exec([
    '-i', 'input.mp4',
    '-vn',
    '-ar', '16000',
    '-ac', '1',
    '-c:a', 'pcm_s16le',
    'audio.wav',
  ])

  const data = await ff.readFile('audio.wav') as Uint8Array
  return data
}

function escapeDrawtext(text: string): string {
  return text
    .replace(/\\/g, '\\\\\\\\')
    .replace(/'/g, "\\'")
    .replace(/:/g, '\\:')
    .replace(/,/g, '\\,')
    .replace(/=/g, '\\=')
}

function buildFilter(captions: TranscriptionSegment[], offset: number): string {
  const filters: string[] = []

  // Watermark - bottom-right, white, semi-transparent
  filters.push("drawtext=text='vibedits.pages.dev':x=w-text_w-20:y=h-40:fontsize=20:fontcolor=white@0.6")

  // Captions - centered, yellow with black border
  for (const cap of captions) {
    const start = Math.max(0, cap.start - offset)
    const end = cap.end - offset
    if (end <= 0) continue
    const text = escapeDrawtext(cap.text)
    filters.push(
      `drawtext=text='${text}':x=(w-text_w)/2:y=h-120:fontsize=32:fontcolor=yellow:borderw=3:bordercolor=black:enable='between(t\\,${start.toFixed(2)}\\,${end.toFixed(2)})'`
    )
  }

  return filters.join(',')
}

async function processVideo(
  videoData: Uint8Array,
  startTime: number,
  endTime: number,
  captions: TranscriptionSegment[]
): Promise<Uint8Array> {
  const ff = await ensureFfmpeg()
  const duration = endTime - startTime

  try { await ff.deleteFile('input.mp4') } catch { /* ignore */ }
  try { await ff.deleteFile('output.mp4') } catch { /* ignore */ }

  await ff.writeFile('input.mp4', videoData)

  const filter = buildFilter(captions, startTime)

  await ff.exec([
    '-i', 'input.mp4',
    '-ss', String(startTime),
    '-t', String(duration),
    '-vf', filter,
    '-c:a', 'copy',
    '-c:v', 'libx264',
    '-preset', 'ultrafast',
    '-crf', '28',
    '-profile:v', 'baseline',
    '-level', '3.0',
    '-pix_fmt', 'yuv420p',
    '-movflags', '+faststart',
    '-y',
    'output.mp4',
  ])

  const data = await ff.readFile('output.mp4') as Uint8Array
  return data
}

// Background processing pipeline
async function processJob(jobId: string, env: Env) {
  console.log(`[Worker] Starting job ${jobId}`)

  try {
    // 1. Get video from R2
    await setStatus({
      jobId,
      state: 'transcribing',
      progress: 15,
      message: 'Loading video...',
      outputUrl: null,
      error: null,
      duration: 0,
      createdAt: Date.now(),
    }, env)

    const videoObj = await env.STORAGE.get(`uploads/${jobId}`)
    if (!videoObj) throw new Error('Video not found in storage')
    const videoData = new Uint8Array(await videoObj.arrayBuffer())
    console.log(`[Worker] Video loaded: ${(videoData.length / 1024 / 1024).toFixed(2)} MB`)

    // 2. Extract audio
    await setStatus({
      jobId,
      state: 'transcribing',
      progress: 25,
      message: 'Extracting audio...',
      outputUrl: null,
      error: null,
      duration: 0,
      createdAt: Date.now(),
    }, env)

    const audioData = await extractAudio(videoData)
    console.log(`[Worker] Audio extracted: ${(audioData.length / 1024).toFixed(2)} KB`)

    // 3. Transcribe with Groq
    await setStatus({
      jobId,
      state: 'transcribing',
      progress: 40,
      message: 'Transcribing with AI...',
      outputUrl: null,
      error: null,
      duration: 0,
      createdAt: Date.now(),
    }, env)

    const segments = await transcribeWithGroq(audioData, env.GROQ_API_KEY)
    console.log(`[Worker] Transcription: ${segments.length} segments`)

    // 4. Find peak moment
    await setStatus({
      jobId,
      state: 'detecting',
      progress: 60,
      message: 'Finding the best moment...',
      outputUrl: null,
      error: null,
      duration: 0,
      createdAt: Date.now(),
    }, env)

    const peak = findPeakMoment(segments)
    console.log(`[Worker] Peak moment: ${peak.start.toFixed(1)}s - ${peak.end.toFixed(1)}s (${(peak.end - peak.start).toFixed(1)}s)`)

    // 5. Render video with FFmpeg
    await setStatus({
      jobId,
      state: 'rendering',
      progress: 75,
      message: 'Rendering clip with captions...',
      outputUrl: null,
      error: null,
      duration: 0,
      createdAt: Date.now(),
    }, env)

    const outputData = await processVideo(videoData, peak.start, peak.end, segments)
    console.log(`[Worker] Output rendered: ${(outputData.length / 1024 / 1024).toFixed(2)} MB`)

    // 6. Store output in R2
    await env.STORAGE.put(`outputs/${jobId}.mp4`, outputData, {
      httpMetadata: { contentType: 'video/mp4' },
    })

    // 7. Mark complete
    await setStatus({
      jobId,
      state: 'complete',
      progress: 100,
      message: 'Clip ready!',
      outputUrl: `/api/download/${jobId}`,
      error: null,
      duration: peak.end - peak.start,
      createdAt: Date.now(),
    }, env)

    console.log(`[Worker] Job ${jobId} complete`)

  } catch (error) {
    console.error(`[Worker] Job ${jobId} failed:`, error)
    await setStatus({
      jobId,
      state: 'error',
      progress: 0,
      message: 'Processing failed',
      outputUrl: null,
      error: error instanceof Error ? error.message : String(error),
      duration: 0,
      createdAt: Date.now(),
    }, env)
  }
}

// Main request handler
export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url)
    const path = url.pathname
    const origin = request.headers.get('Origin')
    const headers = corsHeaders(origin)

    if (request.method === 'OPTIONS') {
      return new Response(null, { headers })
    }

    try {
      // Health check
      if (path === '/api/health') {
        return jsonResponse({ status: 'ok', ffmpegLoaded }, 200, headers)
      }

      // Upload endpoint
      if (path === '/api/upload' && request.method === 'POST') {
        const formData = await request.formData()
        const file = formData.get('video') as File | null

        if (!file) {
          return jsonResponse({ error: 'No video file provided' }, 400, headers)
        }

        // 500MB limit
        if (file.size > 500 * 1024 * 1024) {
          return jsonResponse({ error: 'File too large. Maximum is 500MB.' }, 400, headers)
        }

        const jobId = crypto.randomUUID()
        console.log(`[Worker] Upload received: ${file.name} (${(file.size / 1024 / 1024).toFixed(2)} MB) -> job ${jobId}`)

        // Store in R2
        await env.STORAGE.put(`uploads/${jobId}`, file.stream(), {
          httpMetadata: { contentType: file.type || 'video/mp4' },
        })

        // Create status
        await setStatus({
          jobId,
          state: 'uploaded',
          progress: 10,
          message: 'Video uploaded, starting processing...',
          outputUrl: null,
          error: null,
          duration: 0,
          createdAt: Date.now(),
        }, env)

        // Start background processing
        ctx.waitUntil(processJob(jobId, env))

        return jsonResponse({ jobId, state: 'uploaded', message: 'Processing started' }, 200, headers)
      }

      // Status endpoint
      if (path.startsWith('/api/status/') && request.method === 'GET') {
        const jobId = path.split('/')[3]
        const status = await getStatus(jobId, env)

        if (!status) {
          return jsonResponse({ error: 'Job not found' }, 404, headers)
        }

        return jsonResponse(status, 200, headers)
      }

      // Download endpoint
      if (path.startsWith('/api/download/') && request.method === 'GET') {
        const jobId = path.split('/')[3]
        const object = await env.STORAGE.get(`outputs/${jobId}.mp4`)

        if (!object) {
          return jsonResponse({ error: 'Output not found or still processing' }, 404, headers)
        }

        const responseHeaders = new Headers(headers)
        responseHeaders.set('Content-Type', 'video/mp4')
        responseHeaders.set('Content-Disposition', `attachment; filename="vibedits-${jobId}.mp4"`)

        return new Response(object.body, { headers: responseHeaders })
      }

      return jsonResponse({ error: 'Not found' }, 404, headers)

    } catch (error) {
      console.error('[Worker] Unhandled error:', error)
      return jsonResponse(
        { error: error instanceof Error ? error.message : 'Internal server error' },
        500,
        headers
      )
    }
  },
}
