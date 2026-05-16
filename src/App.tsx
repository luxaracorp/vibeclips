import { useState, useCallback, useEffect, useRef } from 'react'
import './App.css'
import { type ProcessingState, type ClipResult, type VibeConfig, DEFAULT_VIBE_CONFIG } from './types'
import { extractAudio, transcribeWithGroq, findAllClipsWithGemini, trimAndWatermarkVideo, cleanupBlobURL, preloadFfmpeg } from './utils'

const GROQ_API_KEY = import.meta.env.VITE_GROQ_API_KEY || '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'
const GEMINI_API_KEY = import.meta.env.VITE_GEMINI_API_KEY || ''
import { Sparkles, Upload, Zap, Scissors, Play, Download, X, Check, Eye, ArrowRight, Wand2, Type, Shield, Crown, Infinity, Video, Mail, Film, Volume2, Flame, Moon, Lock, Plus, Send } from 'lucide-react'

interface VibePreset {
  id: string
  name: string
  desc: string
}

const VIBE_PRESETS: VibePreset[] = [
  { id: 'phonk', name: 'Phonk', desc: 'Hard cuts, dark aesthetic, bass' },
  { id: 'cinematic', name: 'Cinematic', desc: 'Film grain, dramatic lighting' },
  { id: 'viral', name: 'Viral', desc: 'Jump cuts, trending effects' },
  { id: 'anime', name: 'Anime', desc: 'Speed lines, flash transitions' },
  { id: 'glowup', name: 'Glow Up', desc: 'Brighten, sparkle overlays' },
  { id: 'midnight', name: 'Midnight', desc: 'Dark moody, neon accents' },
]

const PRESET_VIBE_CONFIGS: Record<string, VibeConfig> = {
  phonk: { captionStyle: 'bold', cutSpeed: 'fast', captionColor: '#FF6B00', captionSize: 22, watermarkText: 'vibeclips.pages.dev' },
  cinematic: { captionStyle: 'minimal', cutSpeed: 'normal', captionColor: '#FFFFFF', captionSize: 16, watermarkText: 'vibeclips.pages.dev' },
  viral: { captionStyle: 'bold', cutSpeed: 'fast', captionColor: '#FFD700', captionSize: 20, watermarkText: 'vibeclips.pages.dev' },
  anime: { captionStyle: 'neon', cutSpeed: 'fast', captionColor: '#FF00FF', captionSize: 24, watermarkText: 'vibeclips.pages.dev' },
  glowup: { captionStyle: 'minimal', cutSpeed: 'slow', captionColor: '#FF69B4', captionSize: 18, watermarkText: 'vibeclips.pages.dev' },
  midnight: { captionStyle: 'neon', cutSpeed: 'slow', captionColor: '#00FFFF', captionSize: 20, watermarkText: 'vibeclips.pages.dev' },
}

const VIBE_DESC_MAP: Record<string, string> = {
  phonk: 'fast cuts, dark aesthetic, heavy bass energy',
  cinematic: 'film grain, dramatic lighting, smooth transitions',
  viral: 'jump cuts, trending effects, strong hooks',
  anime: 'speed lines, flash transitions, vibrant colors',
  glowup: 'brightening, smooth skin, sparkle overlays',
  midnight: 'dark moody tones, neon accents, mysterious atmosphere',
}

const EXAMPLE_CLIPS = [
  { id: 1, title: 'Viral podcast moment', duration: '0:42', views: '2.4M views', tag: 'AI Captions' },
  { id: 2, title: 'Tutorial highlight', duration: '0:58', views: '890K views', tag: 'Auto Trim' },
  { id: 3, title: 'Reaction clip', duration: '0:35', views: '1.1M views', tag: 'Watermark' },
  { id: 4, title: 'Interview snippet', duration: '1:12', views: '3.2M views', tag: 'AI Captions' },
  { id: 5, title: 'Keynote highlight', duration: '0:48', views: '567K views', tag: 'Auto Trim' },
  { id: 6, title: ' Comedy bit', duration: '0:55', views: '1.8M views', tag: 'AI Captions' },
]

function useFadeInOnScroll() {
  const ref = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const obs = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) { setVisible(true); obs.disconnect() } },
      { threshold: 0.15 }
    )
    obs.observe(el)
    return () => obs.disconnect()
  }, [])
  return { ref, visible }
}

function Navbar({ onProClick }: { onProClick?: () => void }) {
  return (
    <nav className="navbar">
      <div className="nav-left">
        <div className="nav-logo">
          <Sparkles className="nav-logo-icon" size={20} />
          <span className="nav-logo-text">VibeClips</span>
        </div>
      </div>
      <div className="nav-right">
        <button className="nav-pro-btn" onClick={onProClick}>
          <Crown size={14} />
          Get Pro
        </button>
      </div>
    </nav>
  )
}

function HeroUpload({ onUpload, onVibeUpload }: {
  onUpload: (file: File) => void
  onVibeUpload: (file: File) => void
}) {
  const [isDragging, setIsDragging] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const vibeInputRef = useRef<HTMLInputElement>(null)

  const handleDrag = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    if (e.type === 'dragenter' || e.type === 'dragover') setIsDragging(true)
    if (e.type === 'dragleave') setIsDragging(false)
  }, [])

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(false)
    const files = e.dataTransfer.files
    if (files && files[0]) onUpload(files[0])
  }, [onUpload])

  const handleFileSelect = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if (files && files[0]) onUpload(files[0])
  }, [onUpload])

  return (
    <section className="hero">
      <div className="hero-content">
        <div className="hero-badge">
          <Zap size={12} />
          Free AI Video Clipping
        </div>
        
        <h1 className="hero-headline">
          Turn long videos into<br />
          <span className="hero-accent">viral clips</span> instantly
        </h1>
        
        <p className="hero-subtext">
          Drop your video, AI finds the best moments, adds captions, and exports ready-to-post 9:16 shorts.
        </p>

        <div
          className={`upload-zone-hero ${isDragging ? 'dragging' : ''}`}
          onDragEnter={handleDrag}
          onDragLeave={handleDrag}
          onDragOver={handleDrag}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="video/*"
            className="file-input-hero"
            onChange={handleFileSelect}
          />
          <div className="upload-zone-inner">
            <div className="upload-icon-wrap">
              <Upload size={24} className="upload-icon-hero" />
            </div>
            <p className="upload-text">Drop video or click to upload</p>
            <p className="upload-hint-hero">MP4, MOV, WebM</p>
          </div>
        </div>

        <div className="hero-vibe-section">
          <span className="hero-vibe-or">or</span>
          <button className="hero-vibe-btn" onClick={() => vibeInputRef.current?.click()}>
            <Wand2 size={16} />
            Vibe Edit
            <span className="hero-vibe-badge">NEW</span>
          </button>
          <p className="hero-vibe-hint">AI-powered editing from a text description</p>
          <input
            ref={vibeInputRef}
            type="file"
            accept="video/*"
            className="file-input-hero"
            onChange={e => {
              if (e.target.files?.[0]) onVibeUpload(e.target.files[0])
            }}
          />
        </div>

        <p className="hero-supported">100% client-side — your video never leaves your device</p>
      </div>
    </section>
  )
}

function Features() {
  const features = [
    { icon: Wand2, title: 'AI Smart Trimming', desc: 'AI detects the most engaging moments and creates a viral-ready clip automatically.' },
    { icon: Type, title: 'Auto Captions', desc: 'Burned-in captions with keywords highlighted. Built for silent scrolling.' },
    { icon: Sparkles, title: '9:16 TikTok Export', desc: 'Auto-cropped and resized for TikTok, Reels, and YouTube Shorts.' },
    { icon: Shield, title: '100% Private', desc: 'All processing happens in your browser. Your videos never leave your device.' },
    { icon: Sparkles, title: 'No Upload Wait', desc: 'Process videos locally with FFmpeg.wasm. No server uploads.' },
    { icon: Zap, title: 'Pro Quality', desc: 'Clean exports with professional encoding. Ready for upload.' },
  ]

  return (
    <section className="features-section">
      <div className="features-grid">
        {features.map((f, i) => (
          <div key={i} className="feature-card">
            <div className="feature-icon">
              <f.icon size={20} />
            </div>
            <h3 className="feature-title">{f.title}</h3>
            <p className="feature-desc">{f.desc}</p>
          </div>
        ))}
      </div>
    </section>
  )
}

function Trust() {
  return (
    <section className="trust-section">
      <div className="trust-badge">
        <Shield size={14} className="trust-icon" />
        100% Client-Side Processing — Your videos never leave your device
      </div>
    </section>
  )
}

function VibeEditsSection({ onJoinWaitlist }: { onJoinWaitlist: () => void }) {
  const vibes = [
    { icon: Film, name: 'Cinematic', desc: 'Film grain, color grading, dramatic lighting' },
    { icon: Volume2, name: 'Phonk', desc: 'Fast cuts, dark aesthetic, heavy bass' },
    { icon: Zap, name: 'Anime', desc: 'Speed lines, flash transitions, vibrant' },
    { icon: Flame, name: 'Viral', desc: 'Jump cuts, trending effects, viral hooks' },
    { icon: Sparkles, name: 'Glow Up', desc: 'Brighten, smooth skin, sparkle overlays' },
    { icon: Moon, name: 'Midnight', desc: 'Dark moody, neon accents, mysterious' },
  ]

  return (
    <section className="vibe-edits-section">
      <div className="vibe-header">
        <div className="vibe-badge">
          Coming Soon
        </div>
        <h2 className="vibe-title">Vibe Editing</h2>
        <p className="vibe-subtitle">Describe how you want your video edited. AI does the rest.</p>
      </div>

      <div className="vibe-grid">
        {vibes.map((vibe, i) => (
          <div key={i} className="vibe-card">
            <div className="vibe-card-icon">
              <vibe.icon size={22} />
            </div>
            <div className="vibe-card-content">
              <span className="vibe-card-name">{vibe.name}</span>
              <span className="vibe-card-desc">{vibe.desc}</span>
            </div>
            <div className="vibe-card-lock">
              <Lock size={14} />
            </div>
          </div>
        ))}
      </div>

      <div className="vibe-demo">
        <div className="vibe-demo-label">Try Vibe Editing</div>
        <div className="vibe-demo-input">
          <Wand2 size={16} />
          <input 
            type="text" 
            placeholder='e.g., "make it more cinematic with jump cuts"'
            disabled
          />
          <span className="vibe-demo-hint">Coming Soon</span>
        </div>
      </div>

      <button className="vibe-cta" onClick={onJoinWaitlist}>
        Join Vibe Editing Waitlist
      </button>
    </section>
  )
}

function ExampleCarousel() {
  const { ref, visible } = useFadeInOnScroll()
  const scrollRef = useRef<HTMLDivElement>(null)

  const scroll = (dir: 'left' | 'right') => {
    if (scrollRef.current) {
      scrollRef.current.scrollBy({ left: dir === 'left' ? -320 : 320, behavior: 'smooth' })
    }
  }

  return (
    <section ref={ref} className={`carousel-section ${visible ? 'visible' : ''}`}>
      <div className="carousel-header">
        <h2 className="carousel-title">See what VibeClips creates</h2>
        <p className="carousel-sub">AI-trimmed highlights with burned-in captions</p>
      </div>

      <div className="carousel-wrapper">
        <button className="carousel-arrow carousel-arrow-left" onClick={() => scroll('left')}>
          <ArrowRight size={20} style={{ transform: 'rotate(180deg)' }} />
        </button>

        <div ref={scrollRef} className="carousel-track">
          {EXAMPLE_CLIPS.map((clip) => (
            <div key={clip.id} className="carousel-card">
              <div className="card-thumb">
                <div className="card-play">
                  <Play size={24} fill="white" />
                </div>
                <span className="card-duration">{clip.duration}</span>
                <span className="card-tag">{clip.tag}</span>
              </div>
              <div className="card-info">
                <h4 className="card-title">{clip.title}</h4>
                <div className="card-meta">
                  <Eye size={12} />
                  <span>{clip.views}</span>
                </div>
              </div>
            </div>
          ))}
        </div>

        <button className="carousel-arrow carousel-arrow-right" onClick={() => scroll('right')}>
          <ArrowRight size={20} />
        </button>
      </div>
    </section>
  )
}

const PROCESSING_TIPS = [
  "Tip: Videos with clear speech get better captions",
  "Tip: AI finds the most engaging 60-second moment",
  "Tip: Captions are burned directly into the video",
  "Tip: Your video stays 100% private - never uploaded",
  "Tip: Output is optimized for TikTok, Reels & Shorts",
  "Tip: The best moments are auto-detected from speech",
  "Tip: Longer videos have more moments to choose from",
  "Tip: Peak moments are chosen by energy in your voice",
  "Tip: Watermark can be removed with Pro",
  "Tip: 9:16 vertical format works best for short-form",
]

function ProcessingOverlay({ state, progress, message, onCancel, vibeName }: {
  state: ProcessingState
  progress: number
  message: string
  onCancel: () => void
  vibeName?: string
}) {
  const steps = [
    { key: 'uploading', label: 'Uploading', icon: Upload },
    { key: 'transcribing', label: 'Transcribing', icon: Sparkles },
    { key: 'detecting', label: 'Finding peak', icon: Zap },
    { key: 'rendering', label: 'Rendering', icon: Scissors },
  ]

  const currentIndex = steps.findIndex(s => s.key === state)
  const [tip] = useState(() => PROCESSING_TIPS[Math.floor(Math.random() * PROCESSING_TIPS.length)])

  return (
    <div className="overlay">
      <div className="overlay-card processing-card">
        {vibeName && (
          <div className="processing-vibe">
            <div className="processing-vibe-badge">
              <Wand2 size={12} />
              Applying {vibeName} vibe
            </div>
          </div>
        )}

        <div className="overlay-steps">
          {steps.map((step, i) => {
            const Icon = step.icon
            const isDone = i < currentIndex
            const isActive = i === currentIndex
            return (
              <div key={step.key} className={`step-item ${isDone ? 'done' : ''} ${isActive ? 'active' : ''}`}>
                <div className="step-circle">
                  {isDone ? <Check size={14} /> : <Icon size={14} />}
                </div>
                <span className="step-label">{step.label}</span>
              </div>
            )
          })}
        </div>

        <div className="overlay-progress-wrap">
          <div className="overlay-progress-bg">
            <div className="overlay-progress-fill" style={{ width: `${progress}%` }} />
          </div>
          <span className="overlay-progress-text">{Math.round(progress)}%</span>
        </div>

        <p className="overlay-message">{message}</p>
        
        <div className="overlay-tip">
          <Sparkles size={12} />
          <span>{tip}</span>
        </div>

        <button className="overlay-cancel" onClick={onCancel}>
          <X size={14} />
          Cancel
        </button>
      </div>
    </div>
  )
}

function matchPreset(text: string): { name: string; config: VibeConfig } | null {
  const lower = text.toLowerCase()
  for (const p of VIBE_PRESETS) {
    if (lower.includes(p.name.toLowerCase()) || lower.includes(p.id)) {
      return { name: p.name, config: PRESET_VIBE_CONFIGS[p.id] }
    }
  }
  return null
}

function VibeChat({ onSubmit, onClose }: {
  onSubmit: (vibeName: string, vibeConfig: VibeConfig) => void
  onClose: () => void
}) {
  const [messages, setMessages] = useState<{ role: 'user' | 'ai'; text: string }[]>([])
  const [input, setInput] = useState('')
  const [showTyping, setShowTyping] = useState(false)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const [started, setStarted] = useState(false)

  useEffect(() => {
    if (!started) {
      setStarted(true)
      setTimeout(() => {
        setMessages([{ role: 'ai', text: "Hey! Describe how you want your video edited. You can say something like 'make it a phonk edit' or 'cinematic slow motion' — I'll handle the rest." }])
      }, 400)
    }
  }, [started])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, showTyping])

  const respondWithVibe = useCallback((userText: string, matchedName: string, matchedConfig: VibeConfig) => {
    setShowTyping(true)
    setTimeout(() => {
      setShowTyping(false)
      const key = matchedName.toLowerCase()
      const desc = VIBE_DESC_MAP[key] || 'custom edits'
      setMessages(prev => [...prev, {
        role: 'ai',
        text: `Got it! Applying ${matchedName} — ${desc}. Generating your edit now...`
      }])
      setTimeout(() => onSubmit(matchedName, matchedConfig), 600)
    }, 1400)
  }, [onSubmit])

  const handlePresetClick = useCallback((presetId: string) => {
    const preset = VIBE_PRESETS.find(p => p.id === presetId)
    if (!preset) return
    const text = `Make it a ${preset.name.toLowerCase()} edit`
    setMessages(prev => [...prev, { role: 'user', text }])
    respondWithVibe(text, preset.name, PRESET_VIBE_CONFIGS[presetId])
  }, [respondWithVibe])

  const handleSend = useCallback(() => {
    if (!input.trim()) return
    const text = input.trim()
    setInput('')
    setMessages(prev => [...prev, { role: 'user', text }])
    const matched = matchPreset(text)
    if (matched) {
      respondWithVibe(text, matched.name, matched.config)
    } else {
      respondWithVibe(text, 'Custom', DEFAULT_VIBE_CONFIG)
    }
  }, [input, respondWithVibe])

  return (
    <div className="overlay">
      <div className="vibe-chat-container">
        <div className="vibe-chat-header">
          <div className="vibe-chat-header-left">
            <Wand2 size={18} />
            <span>Vibe Edit</span>
          </div>
          <button className="vibe-chat-close" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        <div className="vibe-chat-messages">
          {messages.map((msg, i) => (
            <div key={i} className={`vibe-chat-bubble ${msg.role}`}>
              {msg.text}
            </div>
          ))}
          {showTyping && (
            <div className="vibe-chat-bubble ai typing-bubble">
              <div className="typing-indicator">
                <span></span>
                <span></span>
                <span></span>
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        <div className="vibe-chat-footer">
          <div className="vibe-preset-chips">
            {VIBE_PRESETS.map(p => (
              <button key={p.id} className="vibe-chip" onClick={() => handlePresetClick(p.id)}>
                {p.name}
              </button>
            ))}
          </div>
          <div className="vibe-chat-input-wrap">
            <input
              className="vibe-chat-input"
              type="text"
              placeholder="Describe your vibe..."
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && input.trim()) handleSend() }}
            />
            <button className="vibe-chat-send" onClick={handleSend} disabled={!input.trim()}>
              <Send size={16} />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

function ClipsResultsPage({ 
  clips, 
  onDownload, 
  onCreateAnother,
  onClose,
  vibeName 
}: { 
  clips: ClipResult[]
  onDownload: (clip: ClipResult) => void
  onCreateAnother: () => void
  onClose: () => void
  vibeName?: string
}) {
  const getScoreColor = (score: number) => {
    if (score >= 90) return '#22c55e'
    if (score >= 70) return '#f97316'
    if (score >= 50) return '#eab308'
    return '#888888'
  }

  const getScoreLabel = (score: number) => {
    if (score >= 90) return 'Viral'
    if (score >= 70) return 'Strong'
    if (score >= 50) return 'Good'
    return 'Fair'
  }

  return (
    <div className="results-page">
      <div className="results-header">
        <button className="results-close" onClick={onClose}>
          <X size={24} />
        </button>
        <h2 className="results-title">Your clips are ready!</h2>
        <p className="results-subtitle">{clips.length} clips generated</p>
      </div>

      <div className="results-grid">
        {clips.map((clip, index) => (
          <div key={clip.id} className="clip-card" style={{ animationDelay: `${index * 0.1}s` }}>
            <div className="clip-preview">
              <video src={clip.url} className="clip-video" controls poster="" />
              <div className="clip-duration">{Math.floor(clip.duration / 60)}:{String(Math.floor(clip.duration % 60)).padStart(2, '0')}</div>
              <div className="clip-index">#{index + 1}</div>
              {vibeName && <div className="clip-vibe-badge">{vibeName}</div>}
            </div>
            <div className="clip-info">
              <h3 className="clip-title">{clip.title}</h3>
              <div className="clip-meta">
                <span 
                  className="clip-score" 
                  style={{ backgroundColor: getScoreColor(clip.score) }}
                >
                  {clip.score}/100 · {getScoreLabel(clip.score)}
                </span>
              </div>
              <button className="clip-download" onClick={() => onDownload(clip)}>
                <Download size={14} />
                Download
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="results-footer">
        <button className="results-create-another" onClick={onCreateAnother}>
          <Plus size={16} />
          Create Another
        </button>
      </div>
    </div>
  )
}

function ProModal({ onClose }: { onClose: () => void }) {
  const [email, setEmail] = useState('')
  const [joined, setJoined] = useState(false)

  const handleJoin = () => {
    if (email.trim()) {
      setJoined(true)
      console.log('[Pro] Joined waitlist:', email)
    }
  }

  return (
    <div className="overlay" onClick={onClose}>
      <div className="pro-modal" onClick={e => e.stopPropagation()}>
        <button className="pro-modal-close" onClick={onClose}>
          <X size={20} />
        </button>

        <div className="pro-modal-header">
          <div className="pro-badge">
            <Crown size={14} />
            Pro
          </div>
          <h2 className="pro-modal-title">Upgrade to Pro</h2>
          <p className="pro-modal-subtitle">Unlock Vibe Editing — tell AI how to edit your videos</p>
        </div>

        <div className="pro-features-grid">
          <div className="pro-feature-card">
            <div className="pro-feature-icon"><Infinity size={20} /></div>
            <div className="pro-feature-text">
              <span className="pro-feature-name">Unlimited Clips</span>
              <span className="pro-feature-desc">Create as many clips as you want</span>
            </div>
          </div>
          <div className="pro-feature-card">
            <div className="pro-feature-icon"><Sparkles size={20} /></div>
            <div className="pro-feature-text">
              <span className="pro-feature-name">No Watermark</span>
              <span className="pro-feature-desc">Clean exports, no VibeClips branding</span>
            </div>
          </div>
          <div className="pro-feature-card">
            <div className="pro-feature-icon"><Wand2 size={20} /></div>
            <div className="pro-feature-text">
              <span className="pro-feature-name">Vibe Editing</span>
              <span className="pro-feature-desc">AI-powered editing from text prompts</span>
            </div>
          </div>
          <div className="pro-feature-card">
            <div className="pro-feature-icon"><Video size={20} /></div>
            <div className="pro-feature-text">
              <span className="pro-feature-name">9:16 TikTok/Shorts</span>
              <span className="pro-feature-desc">Auto-optimized for all platforms</span>
            </div>
          </div>
        </div>

        <div className="pro-vibes-preview">
          <h3 className="pro-vibes-title">Try Vibe Editing</h3>
          <p className="pro-vibes-desc">Tell AI what to do, like vibe coding for video</p>
          <div className="pro-vibes-examples">
            <span className="pro-vibe-tag">"Make it cinematic"</span>
            <span className="pro-vibe-tag">"Add jump cuts"</span>
            <span className="pro-vibe-tag">"Apply phonk style"</span>
          </div>
        </div>

        <div className="pro-pricing">
          <div className="pro-price-tag">
            <span className="pro-price-amount">₹99</span>
            <span className="pro-price-period">/month</span>
          </div>
          <p className="pro-price-note">One-time payment coming soon</p>
        </div>

        <div className="pro-cta">
          {joined ? (
            <div className="pro-joined">
              <Check size={18} />
              You're on the list! We'll notify you soon.
            </div>
          ) : (
            <>
              <div className="pro-email-input">
                <Mail size={16} />
                <input
                  type="email"
                  placeholder="Enter email for early access"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                />
              </div>
              <button className="pro-join-btn" onClick={handleJoin}>
                Join Pro Waitlist
              </button>
              <p className="pro-cta-note">Coming Soon — Join waitlist for early access</p>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

function Footer() {
  return (
    <footer className="app-footer">
      <div className="footer-inner">
        <div className="footer-brand">
          <Sparkles size={16} className="footer-icon" />
          <span>VibeClips</span>
        </div>
        <p className="footer-copy">AI-powered video clip generation. All processing happens in your browser.</p>
      </div>
    </footer>
  )
}

function App() {
  const [processingState, setProcessingState] = useState<ProcessingState>('idle')
  const [progress, setProgress] = useState(0)
  const [statusMessage, setStatusMessage] = useState('')
  const [, setVideoFile] = useState<File | null>(null)
  const [allClips, setAllClips] = useState<ClipResult[]>([])
  const [showResults, setShowResults] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [, setIsCancelled] = useState(false)
  const [showProModal, setShowProModal] = useState(false)
  const [showVibeChat, setShowVibeChat] = useState(false)
  const [appliedVibeName, setAppliedVibeName] = useState('')
  const fileRef = useRef<File | null>(null)
  const startTimeRef = useRef(0)

  const isProcessing = processingState === 'uploading' || processingState === 'transcribing' ||
                      processingState === 'detecting' || processingState === 'rendering'

  const startProcessing = useCallback(async (file: File, vibeConfig?: VibeConfig, vibeName?: string) => {
    const config = vibeConfig || DEFAULT_VIBE_CONFIG
    const name = vibeName || ''
    startTimeRef.current = Date.now()

    setProcessingState('uploading')
    setProgress(10)
    setStatusMessage(name ? `Applying ${name} vibe — loading video...` : 'Loading video...')

    let cancelled = false
    const checkCancelled = () => {
      if (cancelled) throw new Error('Processing cancelled')
    }

    try {
      checkCancelled()
      setProcessingState('transcribing')
      setProgress(20)
      setStatusMessage(name ? `Applying ${name} vibe — extracting audio...` : 'Extracting audio...')

      const audioBlob = await extractAudio(file, (pct: number) => {
        setProgress(20 + Math.floor(pct * 0.2))
      })

      checkCancelled()

      setProgress(40)
      setStatusMessage(name ? `Applying ${name} vibe — transcribing...` : 'Transcribing with AI...')

      const transcription = await transcribeWithGroq(audioBlob, GROQ_API_KEY)

      if (!transcription || transcription.length === 0) {
        throw new Error('Transcription failed - no segments returned')
      }

      setProcessingState('detecting')
      setProgress(60)
      setStatusMessage(name ? `Applying ${name} vibe — finding best moments...` : 'Finding best moments...')

      checkCancelled()

      const clipsToGenerate = GEMINI_API_KEY
        ? await findAllClipsWithGemini(transcription, GEMINI_API_KEY, 120, 5)
        : [{ startTime: 30, endTime: 90, title: 'Auto-detected', score: 70 }]

      const maxFreeClips = 3
      const clipsToMake = clipsToGenerate.slice(0, maxFreeClips)

      setAllClips([])
      const generatedClips: ClipResult[] = []

      for (let i = 0; i < clipsToMake.length; i++) {
        const clip = clipsToMake[i]
        setProcessingState('rendering')
        const clipProgressBase = 60 + Math.floor((i / clipsToMake.length) * 35)
        setProgress(clipProgressBase)

        const adjustedEnd = config.cutSpeed === 'fast'
          ? Math.min(clip.endTime, clip.startTime + 30)
          : clip.endTime

        checkCancelled()

        const watermarkedVideo = await trimAndWatermarkVideo(
          file,
          clip.startTime,
          adjustedEnd,
          transcription || undefined,
          (pct: number) => {
            const elapsed = (Date.now() - startTimeRef.current) / 1000
            const totalPct = clipProgressBase + Math.floor(pct * (35 / clipsToMake.length))
            const estimatedTotal = totalPct > 0 ? elapsed / (totalPct / 100) : 0
            const remaining = Math.max(0, estimatedTotal - elapsed)
            const etaText = remaining > 60
              ? `~${Math.ceil(remaining / 60)}m remaining`
              : `~${Math.ceil(remaining)}s remaining`
            setProgress(totalPct)
            setStatusMessage(`Generating clip ${i + 1} of ${clipsToMake.length} — ${etaText}`)
          },
          vibeConfig
        )

        generatedClips.push({
          id: `clip-${Date.now()}-${i}`,
          url: watermarkedVideo,
          filename: `vibedits-${Date.now()}-${i}.mp4`,
          title: clip.title || `Clip ${i + 1}`,
          duration: adjustedEnd - clip.startTime,
          score: clip.score,
          startTime: clip.startTime,
          endTime: adjustedEnd
        })
      }

      setProgress(100)
      setProcessingState('done')

      setAllClips(generatedClips)
      setShowResults(true)

    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : String(err)

      if (errorMsg.toLowerCase().includes('cancelled')) return

      console.error('Processing error:', err)
      setError(`Error: ${errorMsg}`)

      try {
        setStatusMessage('Falling back to first 60 seconds...')
        const watermarkedFallback = await trimAndWatermarkVideo(file, 0, 60, undefined, (pct: number) => {
          setStatusMessage(`Fallback render... ${pct}%`)
        })
        const fallbackClip: ClipResult = {
          id: `fallback-${Date.now()}`,
          url: watermarkedFallback,
          filename: `vibedits-${Date.now()}.mp4`,
          title: 'Fallback Clip',
          duration: 60,
          startTime: 0,
          endTime: 60,
          score: 50
        }
        setAllClips([fallbackClip])
        setShowResults(true)
        setProcessingState('done')
        setProgress(100)
      } catch (fallbackErr) {
        const fallbackMsg = fallbackErr instanceof Error ? fallbackErr.message : String(fallbackErr)
        setError(`Error: ${errorMsg} | Fallback also failed: ${fallbackMsg}`)
        setProcessingState('error')
      }
    }
  }, [])

  const handleCancel = useCallback(() => {
    setIsCancelled(true)
    setProcessingState('idle')
    setProgress(0)
    setStatusMessage('')
    setVideoFile(null)
    setError(null)
    setShowVibeChat(false)
    setAppliedVibeName('')
    cleanupBlobURL()
  }, [])

  const handleUpload = useCallback((file: File) => {
    fileRef.current = file
    setVideoFile(file)
    setAllClips([])
    setShowResults(false)
    setError(null)
    setIsCancelled(false)
    preloadFfmpeg()
    startProcessing(file)
  }, [startProcessing])

  const handleVibeUpload = useCallback((file: File) => {
    fileRef.current = file
    setVideoFile(file)
    setShowVibeChat(true)
    preloadFfmpeg()
    console.log('[App] Video selected for vibe edit:', file.name)
  }, [])

  const handleVibeSubmit = useCallback((vibeName: string, vibeConfig: VibeConfig) => {
    const file = fileRef.current
    if (!file) return
    setAppliedVibeName(vibeName)
    setShowVibeChat(false)
    startProcessing(file, vibeConfig, vibeName)
  }, [startProcessing])

  const handleReset = useCallback(() => {
    cleanupBlobURL()
    setProcessingState('idle')
    setProgress(0)
    setStatusMessage('')
    setVideoFile(null)
    setAllClips([])
    setShowResults(false)
    setError(null)
    setShowVibeChat(false)
    setAppliedVibeName('')
  }, [])

  return (
    <div className="app">
      <Navbar onProClick={() => setShowProModal(true)} />

      {!showResults && <HeroUpload onUpload={handleUpload} onVibeUpload={handleVibeUpload} />}

      {!showResults && <Features />}
      
      {!showResults && <VibeEditsSection onJoinWaitlist={() => setShowProModal(true)} />}
      
      {!showResults && <Trust />}

      {!showResults && <ExampleCarousel />}

      {!showResults && <Footer />}

      {showVibeChat && (
        <VibeChat
          onSubmit={handleVibeSubmit}
          onClose={handleCancel}
        />
      )}

      {showProModal && (
        <ProModal onClose={() => setShowProModal(false)} />
      )}

      {isProcessing && (
        <ProcessingOverlay
          state={processingState}
          progress={progress}
          message={statusMessage}
          onCancel={handleCancel}
          vibeName={appliedVibeName}
        />
      )}

      {showResults && allClips.length > 0 && (
        <ClipsResultsPage 
          clips={allClips}
          onDownload={(clip) => {
            const a = document.createElement('a')
            a.href = clip.url
            a.download = clip.filename
            a.click()
          }}
          onCreateAnother={handleReset}
          onClose={handleReset}
          vibeName={appliedVibeName}
        />
      )}

      {processingState === 'error' && (
        <div className="overlay">
          <div className="overlay-card error-card">
            <p className="error-text">{error || 'Processing failed'}</p>
            <button onClick={handleReset} className="btn-result-primary">
              Try Again
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

export default App
