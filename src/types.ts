export type ProcessingState = 
  | 'idle' 
  | 'uploading' 
  | 'transcribing' 
  | 'detecting' 
  | 'rendering' 
  | 'done' 
  | 'error'

export interface VideoClip {
  url: string
  filename: string
  duration: number
}

export interface ClipResult {
  id: string
  url: string
  filename: string
  title: string
  duration: number
  score: number
  startTime: number
  endTime: number
}

export interface ClipCollection {
  videoName: string
  clips: ClipResult[]
  createdAt: number
}

export interface TranscriptionSegment {
  start: number
  end: number
  text: string
}

export interface PeakMoment {
  start: number
  end: number
  confidence: number
}

export type CaptionPreset = 
  | 'classic'
  | 'minimal'
  | 'bold'
  | 'animated'
  | 'cinematic'
  | 'glow'
  | 'hormozi'

export interface CaptionPresetInfo {
  id: CaptionPreset
  name: string
  desc: string
  emoji: string
}

export const CAPTION_PRESETS: CaptionPresetInfo[] = [
  { id: 'classic', name: 'Classic', desc: 'Clean white on transparent dark', emoji: '✨' },
  { id: 'minimal', name: 'Minimal', desc: 'Simple outline style', emoji: '◻️' },
  { id: 'bold', name: 'Bold', desc: 'High contrast, thick outline', emoji: '💪' },
  { id: 'animated', name: 'Animated', desc: 'Pops and scales on keywords', emoji: '🎬' },
  { id: 'cinematic', name: 'Cinematic', desc: 'Film style with letterbox', emoji: '🎥' },
  { id: 'glow', name: 'Glow', desc: 'Neon glow effect', emoji: '🌟' },
  { id: 'hormozi', name: 'Hormozi', desc: 'ALL CAPS yellow highlights', emoji: '🔥' },
]

export interface VibeConfig {
  captionStyle: 'bold' | 'minimal' | 'glitch' | 'neon'
  cutSpeed: 'fast' | 'normal' | 'slow'
  captionColor: string
  captionSize: number
  watermarkText: string
}

export const DEFAULT_VIBE_CONFIG: VibeConfig = {
  captionStyle: 'bold',
  cutSpeed: 'normal',
  captionColor: '#FFFFFF',
  captionSize: 18,
  watermarkText: 'vibeclips.pages.dev'
}
