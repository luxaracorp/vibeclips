import { FFmpeg } from '@ffmpeg/ffmpeg'
import { fetchFile, toBlobURL } from '@ffmpeg/util'
import type { TranscriptionSegment, PeakMoment, VibeConfig } from './types'
import { DEFAULT_VIBE_CONFIG } from './types'

// FFmpeg singleton - loaded once
const ffmpeg = new FFmpeg()
let ffmpegLoaded = false
let ffmpegLoadingPromise: Promise<FFmpeg> | null = null

// Track blob URLs and font for cleanup
let lastOutputBlobURL: string | null = null
let fontLoaded = false

async function ensureFont(ff: FFmpeg): Promise<void> {
  
  console.log('[Font] Loading font...')
  try {
    const fontUrl = 'https://cdn.jsdelivr.net/npm/@canvas-fonts/arial@1.0.4/Arial.ttf'
    const fontResponse = await fetch(fontUrl)
    if (!fontResponse.ok) {
      throw new Error(`Failed to fetch font: ${fontResponse.status}`)
    }
    const fontArrayBuffer = await fontResponse.arrayBuffer()
    await ff.writeFile('arial.ttf', new Uint8Array(fontArrayBuffer))
    fontLoaded = true
    console.log('[Font] Font loaded successfully')
  } catch (err) {
    console.error('[Font] Failed to load font:', err)
    throw err
  }
}

export function cleanupBlobURL() {
  if (lastOutputBlobURL) {
    URL.revokeObjectURL(lastOutputBlobURL)
    lastOutputBlobURL = null
  }
}

// Add global log handler to capture all FFmpeg logs
ffmpeg.on('log', ({ message, type }) => {
  console.log(`[FFmpeg ${type}]`, message)
})

async function ensureFfmpeg(): Promise<FFmpeg> {
  if (ffmpegLoaded) return ffmpeg
  if (ffmpegLoadingPromise) return ffmpegLoadingPromise
  
  ffmpegLoadingPromise = (async () => {
    console.log('[FFmpeg] Starting load...')
    
    // Use CDN for both dev and production (local files not available)
    const baseURL = 'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.6/dist/esm'
    const coreURL = `${baseURL}/ffmpeg-core.js`
    const wasmURL = `${baseURL}/ffmpeg-core.wasm`
    
    console.log('[FFmpeg] Using CDN')
    console.log('[FFmpeg] Base URL:', baseURL)
    console.log('[FFmpeg] Core URL:', coreURL)
    console.log('[FFmpeg] WASM URL:', wasmURL)
    console.log('[FFmpeg] SharedArrayBuffer available:', typeof SharedArrayBuffer !== 'undefined')
    console.log('[FFmpeg] crossOriginIsolated:', window.crossOriginIsolated)
    
    try {
      console.log('[FFmpeg] Creating Blob URL for ESM module...')
      
      console.log('[FFmpeg] Creating Blob URL for ESM module...')
      const coreBlobURL = await toBlobURL(coreURL, 'text/javascript')
      console.log('[FFmpeg] Core Blob URL created')
      
      console.log('[FFmpeg] Calling ffmpeg.load()...')
      
      const loadPromise = ffmpeg.load({
        coreURL: coreBlobURL,
        wasmURL,
      })
      
      const timeout = new Promise<never>((_, reject) => 
        setTimeout(() => reject(new Error('FFmpeg load timeout after 30s')), 30000)
      )
      
      await Promise.race([loadPromise, timeout])
      console.log('[FFmpeg] Load complete!')
      
      ffmpegLoaded = true
      console.log('[FFmpeg] Loaded successfully!')
      return ffmpeg
    } catch (err: any) {
      console.error('[FFmpeg] Load FAILED:', err)
      console.error('[FFmpeg] Error type:', typeof err)
      console.error('[FFmpeg] Error value:', String(err))
      console.error('[FFmpeg] Error keys:', err ? Object.keys(err) : 'null')
      console.error('[FFmpeg] Error toString:', err?.toString?.())
      throw new Error(`FFmpeg load failed: ${String(err)}`)
    }
  })()
  
  return ffmpegLoadingPromise
}

// Preload FFmpeg in background - call this when user selects a video
export async function preloadFfmpeg(): Promise<void> {
  console.log('[FFmpeg] Preloading in background...')
  ensureFfmpeg().then(() => {
    console.log('[FFmpeg] Preload complete')
  }).catch(err => {
    console.error('[FFmpeg] Preload failed:', err)
  })
}

// Progress callback type
type ProgressCallback = (progress: number) => void

// Extract audio using FFmpeg for Groq transcription
export async function extractAudio(
  videoFile: File,
  onProgress?: ProgressCallback
): Promise<Blob> {
  console.log('[ExtractAudio] Starting...')
  console.log('[ExtractAudio] Video file:', videoFile.name, videoFile.size, videoFile.type)
  
  const ff = await ensureFfmpeg()
  
  if (onProgress) onProgress(10)
  
  // Write video to FFmpeg filesystem
  console.log('[ExtractAudio] Writing video to FFmpeg FS...')
  const inputBuffer = await videoFile.arrayBuffer()
  await ff.writeFile('input.mp4', new Uint8Array(inputBuffer))
  if (onProgress) onProgress(40)
  
// Extract audio as MP3 (smaller than WAV, faster to upload to Groq)
  // Limit to 10 minutes max to stay under Groq 25MB limit
  console.log('[ExtractAudio] Running audio extraction (max 10 min, MP3)...')
  try {
    await ff.exec([
      '-i', 'input.mp4',
      '-vn',
      '-acodec', 'libmp3lame',
      '-ar', '22050',
      '-ac', '1',
      '-b', '64k',
      '-t', '600',
      'audio.mp3'
    ])
    console.log('[ExtractAudio] Audio extraction complete')
  } catch (err) {
    console.error('[ExtractAudio] FFmpeg exec failed:', err)
    throw err
  }
  if (onProgress) onProgress(80)
  
  // Read the audio file
  console.log('[ExtractAudio] Reading audio data...')
  const audioData = await ff.readFile('audio.mp3') as Uint8Array
  console.log('[ExtractAudio] Audio data size:', audioData.length, 'bytes')

  if (audioData.length === 0) {
    throw new Error('FFmpeg produced empty audio file')
  }

  const audioBlob = new Blob([audioData.buffer as ArrayBuffer], { type: 'audio/mp3' })
  console.log('[ExtractAudio] Audio blob:', audioBlob.size, 'bytes', audioBlob.type)
  
  if (onProgress) onProgress(100)
  return audioBlob
}

// Transcribe audio with Groq Whisper API
export async function transcribeWithGroq(
  audioBlob: Blob,
  apiKey: string
): Promise<TranscriptionSegment[] | null> {
  try {
    console.log('[Groq] Audio blob:', audioBlob.size, 'bytes', audioBlob.type)
    const sizeMB = (audioBlob.size / (1024 * 1024)).toFixed(2)
    console.log(`[Groq] Audio size: ${sizeMB} MB`)

    if (audioBlob.size === 0) {
      throw new Error('Empty audio blob - audio extraction failed')
    }

    if (audioBlob.size > 25 * 1024 * 1024) {
      throw new Error('Audio file exceeds 25MB Groq limit')
    }

    console.log('[Groq] Creating FormData...')
    const formData = new FormData()
    formData.append('file', audioBlob, 'audio.mp3')
    formData.append('model', 'whisper-large-v3-turbo')
    formData.append('response_format', 'verbose_json')
    formData.append('language', 'en')

    console.log('[Groq] Sending request to API...')
    const response = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${apiKey}` },
      body: formData
    })

    console.log('[Groq] Response status:', response.status, response.statusText)
    
    if (!response.ok) {
      const errorBody = await response.text()
      console.error('[Groq] API error response:', errorBody)
      throw new Error(`Groq API error ${response.status}: ${errorBody}`)
    }

    const data = await response.json()
    console.log('[Groq] Full response:', JSON.stringify(data).slice(0, 1000))

    // Handle verbose_json format with segments
    if (data.segments && Array.isArray(data.segments) && data.segments.length > 0) {
      return data.segments.map((seg: any) => {
        const startTime = typeof seg.start === 'number' ? seg.start : (typeof seg.start === 'string' ? parseFloat(seg.start) : 0)
        const endTime = typeof seg.end === 'number' ? seg.end : (typeof seg.end === 'string' ? parseFloat(seg.end) : startTime + 2)
        return {
          start: isNaN(startTime) ? 0 : startTime,
          end: isNaN(endTime) ? startTime + 2 : endTime,
          text: typeof seg.text === 'string' ? seg.text : ''
        }
      })
    }

    // Handle simple text format
    if (data.text && typeof data.text === 'string') {
      console.warn('Groq returned text only, no segments - cannot generate captions')
      return null
    }

    console.warn('No segments in Groq response')
    return null
  } catch (error) {
    console.error('Transcription failed:', error)
    return null
  }
}

// Find peak moment from transcript segments
export function findPeakMoment(segments: TranscriptionSegment[]): PeakMoment {
  if (!segments || segments.length === 0) {
    return { start: 0, end: 60, confidence: 0.5 }
  }

  const validSegments = segments.filter(s => 
    typeof s.start === 'number' && typeof s.end === 'number' && s.end > s.start
  )
  
  if (validSegments.length === 0) {
    return { start: 0, end: 60, confidence: 0.5 }
  }

  let longestStart = validSegments[0].start
  let longestEnd = validSegments[0].end
  let longestDuration = validSegments[0].end - validSegments[0].start
  let currentStart = validSegments[0].start
  let currentEnd = validSegments[0].end
  const gapThreshold = 2.0

  for (let i = 1; i < validSegments.length; i++) {
    const gap = validSegments[i].start - currentEnd
    
    if (gap <= gapThreshold) {
      currentEnd = validSegments[i].end
      const duration = currentEnd - currentStart
      
      if (duration > longestDuration && duration >= 15 && duration <= 180) {
        longestDuration = duration
        longestStart = currentStart
        longestEnd = currentEnd
      }
    } else {
      currentStart = validSegments[i].start
      currentEnd = validSegments[i].end
    }
  }

  const finalStart = Math.max(0, longestStart)
  const finalEnd = Math.min(longestEnd, finalStart + 180)
  const confidence = Math.min(1, longestDuration / 60)

  return { start: finalStart, end: finalEnd, confidence }
}

// Use Gemini to find the best 60-second moment from transcript
import { GoogleGenerativeAI } from '@google/generative-ai'

export interface ClipSegment {
  startTime: number
  endTime: number
  title: string
  score: number
}

export async function findBestMomentWithGemini(
  segments: TranscriptionSegment[],
  apiKey: string,
  videoDuration?: number
): Promise<PeakMoment | null> {
  if (!segments || segments.length === 0 || !apiKey) {
    return null
  }

  try {
    const genAI = new GoogleGenerativeAI(apiKey)
    const model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash' })

    // Build transcript with timestamps
    const transcript = segments.map(s => 
      `[${s.start.toFixed(1)}s] ${s.text}`
    ).join('\n')

    const prompt = `You are a viral video editor.
Analyze this transcript and find the TOP 5 most engaging 
60-second segments for TikTok/Reels.

Look for: strong hooks (first 3 seconds), surprising facts, emotional 
moments, actionable advice, high energy sections.

IMPORTANT: Each clip must be exactly 60 seconds long.
Return JSON array ordered by virality score (highest first):

[
  {"startTime": 0, "endTime": 60, "title": "Hook", "score": 95},
  {"startTime": 120, "endTime": 180, "title": "Key insight", "score": 88},
  ...
]

Transcript:
${transcript}

Return ONLY valid JSON array, no other text.`

    console.log('[Gemini] Calling API for multi-clip detection...')
    
    const result = await model.generateContent(prompt)
    const rawText = result.response.text().trim()
    const clean = rawText.replace(/```json|```/g, '').trim()
    
    console.log('[Gemini] Raw response:', rawText.substring(0, 500))
    
    let clips: ClipSegment[] = []
    try {
      const parsed = JSON.parse(clean)
      clips = Array.isArray(parsed) ? parsed : [parsed]
      
      // Validate and clamp clips
      clips = clips.filter(c => 
        typeof c.startTime === 'number' && 
        typeof c.endTime === 'number' &&
        c.endTime - c.startTime <= 90 && // Max 90 seconds
        c.startTime >= 0
      ).slice(0, 5) // Max 5 clips
      
      if (clips.length === 0) {
        throw new Error('No valid clips found')
      }
      
      console.log('[Gemini] Found clips:', clips.length)
      
    } catch (parseErr) {
      console.warn('[Gemini] Failed to parse JSON:', parseErr)
      // Fallback - single clip in middle
      const duration = videoDuration ?? 120
      const midPoint = duration / 2
      clips = [{
        startTime: midPoint - 30,
        endTime: midPoint + 30,
        title: 'Auto-detected',
        score: 70
      }]
    }

    // Return first clip as primary
    const primaryClip = clips[0]
    const peakMoment: PeakMoment = {
      start: primaryClip.startTime,
      end: primaryClip.endTime,
      confidence: primaryClip.score / 100
    }
    
    console.log('[Gemini] Primary clip:', JSON.stringify(peakMoment))
    return peakMoment
  } catch (err) {
    console.error('[Gemini] Failed:', err)
    return null
  }
}

// Get all top clips (for multi-clip generation)
export async function findAllClipsWithGemini(
  segments: TranscriptionSegment[],
  apiKey: string,
  videoDuration?: number,
  maxClips: number = 5
): Promise<ClipSegment[]> {
  if (!segments || segments.length === 0 || !apiKey) {
    return []
  }

  try {
    const genAI = new GoogleGenerativeAI(apiKey)
    const model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash' })

    const transcript = segments.map(s => 
      `[${s.start.toFixed(1)}s] ${s.text}`
    ).join('\n')

    const prompt = `You are a viral video editor.
Find the TOP ${maxClips} most engaging 60-second segments for TikTok/Reels.

Look for: strong hooks, surprising facts, emotional moments, actionable advice, high energy.
Each clip must be 45-60 seconds long.

Return JSON array ordered by virality score (highest first):
[
  {"startTime": 0, "endTime": 60, "title": "Hook", "score": 95},
  {"startTime": 120, "endTime": 180, "title": "Key insight", "score": 88},
  ...
]

Transcript:
${transcript}

Return ONLY valid JSON array.`

    console.log('[Gemini] Finding all clips...')
    
    const result = await model.generateContent(prompt)
    const rawText = result.response.text().trim()
    const clean = rawText.replace(/```json|```/g, '').trim()
    
    let clips: ClipSegment[] = JSON.parse(clean)
    
    // Validate clips
    clips = clips
      .filter(c => typeof c.startTime === 'number' && typeof c.endTime === 'number')
      .slice(0, maxClips)
      .map(c => ({
        startTime: c.startTime,
        endTime: c.endTime,
        title: c.title || 'Clip',
        score: c.score || 70
      }))
    
    console.log('[Gemini] Found', clips.length, 'clips')
    return clips
    
  } catch (err) {
    console.error('[Gemini] All clips failed:', err)
    // Fallback - return middle clip
    const duration = videoDuration ?? 180
    const seg = Math.floor(duration / 3)
    return [
      { startTime: 0, endTime: Math.min(60, seg), title: 'Top Moment 1', score: 70 },
      { startTime: seg, endTime: Math.min(seg + 60, seg * 2), title: 'Top Moment 2', score: 70 },
      { startTime: seg * 2, endTime: Math.min(seg * 2 + 60, duration), title: 'Top Moment 3', score: 70 }
    ]
  }
}

function formatSRTTime(seconds: number): string {
  const hrs = Math.floor(seconds / 3600)
  const mins = Math.floor((seconds % 3600) / 60)
  const secs = Math.floor(seconds % 60)
  const ms = Math.round((seconds % 1) * 1000)
  return `${hrs.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')},${ms.toString().padStart(3, '0')}`
}

function hexToAssColor(hex: string): string {
  const clean = hex.replace('#', '')
  const r = clean.substring(0, 2)
  const g = clean.substring(2, 4)
  const b = clean.substring(4, 6)
  return `&HFF${b}${g}${r}&`
}

function escapeDrawtext(value: string): string {
  return value.replace(/'/g, "'\\\\\\''").replace(/:/g, '\\:')
}

export async function parseVibePrompt(
  prompt: string,
  apiKey: string
): Promise<VibeConfig | null> {
  if (!apiKey || !prompt.trim()) return null

  try {
    const genAI = new GoogleGenerativeAI(apiKey)
    const model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash' })

    const systemPrompt = `You are a creative video editor AI. Parse the following vibe description for a video edit and return a JSON object with these exact fields:

{
  "captionStyle": "bold" | "minimal" | "glitch" | "neon",
  "cutSpeed": "fast" | "normal" | "slow",
  "captionColor": "#RRGGBB hex color",
  "captionSize": number (between 14 and 32),
  "watermarkText": "vibeclips.pages.dev"
}

Rules:
- captionStyle: bold = thick high contrast, minimal = clean subtle, glitch = digital distortion, neon = bright glowing
- cutSpeed: fast = rapid cuts ~30s per clip, normal = standard ~60s per clip, slow = longer shots
- captionColor: pick a hex color that matches the described vibe
- captionSize: 14-32, larger for bold/neon styles
- watermarkText: keep as "vibeclips.pages.dev" unless prompt specifies a custom brand

Return ONLY valid JSON, no other text.

Vibe: "${prompt}"`

    const result = await model.generateContent(systemPrompt)
    const rawText = result.response.text().trim()
    const clean = rawText.replace(/```json|```/g, '').trim()

    const parsed = JSON.parse(clean)

    return {
      captionStyle: ['bold', 'minimal', 'glitch', 'neon'].includes(parsed.captionStyle) ? parsed.captionStyle : 'bold',
      cutSpeed: ['fast', 'normal', 'slow'].includes(parsed.cutSpeed) ? parsed.cutSpeed : 'normal',
      captionColor: typeof parsed.captionColor === 'string' && /^#[0-9A-Fa-f]{6}$/.test(parsed.captionColor) ? parsed.captionColor : '#FFFFFF',
      captionSize: typeof parsed.captionSize === 'number' ? Math.max(14, Math.min(32, parsed.captionSize)) : 18,
      watermarkText: typeof parsed.watermarkText === 'string' ? parsed.watermarkText : 'vibeclips.pages.dev'
    }
  } catch (err) {
    console.error('[parseVibePrompt] Gemini parsing failed:', err)
    return null
  }
}

// Main video processing function using FFmpeg
export async function trimAndWatermarkVideo(
  videoFile: File,
  startTime: number,
  endTime: number,
  captions?: TranscriptionSegment[],
  onProgress?: ProgressCallback,
  vibeConfig?: VibeConfig
): Promise<string> {
  console.log('Processing video:', { startTime, endTime, captionCount: captions?.length || 0 })
  
  const ff = await ensureFfmpeg()
  const duration = endTime - startTime
  
  if (onProgress) onProgress(5)
  
  // Write input video
  const inputBuffer = await videoFile.arrayBuffer()
  await ff.writeFile('input.mp4', new Uint8Array(inputBuffer))
  if (onProgress) onProgress(10)
  
  if (onProgress) onProgress(20)
  
  // Log available filters
  console.log('[FFmpeg] Captions received:', captions?.length || 0)
  console.log('[FFmpeg] Captions sample:', captions?.slice(0, 3))
  
  // Set up progress tracking (log handler already registered globally)
  let lastProgress = 20
  const progressHandler = ({ progress }: { progress: number }) => {
    const mappedProgress = 20 + Math.round(progress * 70)
    if (mappedProgress > lastProgress) {
      lastProgress = mappedProgress
      if (onProgress) onProgress(mappedProgress)
    }
  }
  ffmpeg.on('progress', progressHandler)
  
  // First: simple trim without filters to check if base processing works
  console.log('[FFmpeg] Running trim command...')
  try {
    await ff.exec([
      '-ss', startTime.toString(),
      '-t', duration.toString(),
      '-i', 'input.mp4',
      '-c:v', 'copy',
      '-c:a', 'copy',
      '-movflags', '+faststart',
      '-y',
      'trimmed.mp4'
    ])
    console.log('[FFmpeg] Trim complete')
  } catch (err) {
    console.error('[FFmpeg] Trim command failed:', err)
    throw new Error(`FFmpeg trim failed: ${err}`)
  }

  // Check trimmed file size
  const trimmedData = await ff.readFile('trimmed.mp4') as Uint8Array
  console.log('[FFmpeg] Trimmed file size:', trimmedData.length, 'bytes')
  
  if (trimmedData.length === 0) {
    throw new Error('FFmpeg trim produced empty file')
  }

  // Load font for drawtext (FFmpeg.wasm has no system fonts)
  console.log('[FFmpeg] Loading font...')
  await ensureFont(ff)
  console.log('[FFmpeg] Font ready')

  // Generate and write SRT captions file
  console.log('[FFmpeg] Creating SRT with startTime:', startTime, 'endTime:', endTime)
  let filterGraph = ''
  
  // TikTok 9:16 vertical format - crop to 9:16 FIRST, then scale to 480x854 (faster)
  const cropFilter = 'crop=ih*9/16:ih,scale=480:854'
  
  // Split segments into chunks of 3-4 words
  const splitIntoChunks = (segments: TranscriptionSegment[]): TranscriptionSegment[] => {
    const chunks: TranscriptionSegment[] = []
    const chunkSize = 3
    
    for (const seg of segments) {
      const words = seg.text.trim().split(/\s+/)
      if (words.length === 0) continue
      
      const segmentDuration = seg.end - seg.start
      const numChunks = Math.ceil(words.length / chunkSize)
      const chunkDuration = segmentDuration / numChunks
      
      for (let i = 0; i < words.length; i += chunkSize) {
        const chunkWords = words.slice(i, i + chunkSize)
        const chunkIndex = Math.floor(i / chunkSize)
        
        chunks.push({
          start: seg.start + (chunkIndex * chunkDuration),
          end: seg.start + ((chunkIndex + 1) * chunkDuration),
          text: chunkWords.join(' ')
        })
      }
    }
    
    return chunks
  }
  
  // Generate simple SRT file with word chunks
  let srtContent = ''
  let index = 1
  
  if (captions && captions.length > 0) {
    const allChunks = splitIntoChunks(captions)
    console.log('[FFmpeg] Split into', allChunks.length, 'chunks from', captions.length, 'segments')
    
    for (let i = 0; i < allChunks.length; i++) {
      const seg = allChunks[i]
      const start = seg.start - startTime
      const end = seg.end - startTime
      
      if (end <= 0 || start >= duration) continue
      if (!seg.text || !seg.text.trim()) continue
      
      const safeStart = Math.max(0, start)
      const safeEnd = Math.min(end, duration)
      
      const fmtStart = formatSRTTime(safeStart)
      const fmtEnd = formatSRTTime(safeEnd)
      
      srtContent += `${index}\n`
      srtContent += `${fmtStart} --> ${fmtEnd}\n`
      srtContent += `${seg.text.trim()}\n\n`
      index++
    }
  }
  
  console.log('[FFmpeg] SRT content length:', srtContent.length)
  console.log('[FFmpeg] SRT content preview:', srtContent.substring(0, 500))
  
  if (srtContent.trim().length > 0) {
    console.log('[FFmpeg] Writing SRT to filesystem')
    await ff.writeFile('captions.srt', srtContent)
    console.log('[FFmpeg] SRT written successfully')
  } else {
    console.log('[FFmpeg] SRT empty, skipping')
  }
  
  const config = vibeConfig || DEFAULT_VIBE_CONFIG
  const assColor = hexToAssColor(config.captionColor)
  const escapedWatermark = escapeDrawtext(config.watermarkText)
  const subtitleStyle = `FontName=Arial,FontSize=${config.captionSize},PrimaryColour=${assColor},OutlineColour=&H000000&,Outline=2,Alignment=2,MarginV=40`
  const subtitles = srtContent.trim().length > 0 ? `subtitles=captions.srt:fontsdir=/:force_style='${subtitleStyle}'` : ''
  const watermark = `drawtext=fontfile=/arial.ttf:text='${escapedWatermark}':fontcolor=white:fontsize=10:alpha=0.6:x=w-tw-10:y=10`
  
  if (subtitles) {
    filterGraph = `${cropFilter},${subtitles},${watermark}`
  } else {
    filterGraph = `${cropFilter},${watermark}`
  }

  // Now encode with watermark and optionally captions
  console.log('[FFmpeg] Full vf filter:', filterGraph)
  console.log('[FFmpeg] Executing ffmpeg with command:', ['-i', 'trimmed.mp4', '-vf', filterGraph, '-c:v', 'libx264', '-preset', 'superfast', '-tune', 'zerolatency', '-crf', '36', '-c:a', 'aac', '-b:a', '48k', '-movflags', '+faststart', '-y', 'output.mp4'])
  try {
    await ff.exec([
      '-i', 'trimmed.mp4',
      '-vf', filterGraph,
      '-c:v', 'libx264',
      '-preset', 'superfast',
      '-tune', 'zerolatency',
      '-crf', '36',
      '-c:a', 'aac',
      '-b:a', '48k',
      '-movflags', '+faststart',
      '-y',
      'output.mp4'
    ])
    console.log('[FFmpeg] Encode complete')
  } catch (err) {
    console.error('[FFmpeg] Encode command failed:', err)
    throw new Error(`FFmpeg encode failed: ${err}`)
  }
  
  ffmpeg.off('progress', progressHandler)
  if (onProgress) onProgress(95)
  
  // Read output
  const outputData = await ff.readFile('output.mp4') as Uint8Array
  console.log('[FFmpeg] Output file size:', outputData.length, 'bytes')
  
  if (outputData.length === 0) {
    throw new Error('FFmpeg produced empty output file')
  }
  
  const outputBlob = new Blob([outputData.buffer as ArrayBuffer], { type: 'video/mp4' })
  
  const url = URL.createObjectURL(outputBlob)
  lastOutputBlobURL = url
  
  if (onProgress) onProgress(100)
  console.log('Video processing complete, URL:', url.slice(0, 50))
  
  return url
}
