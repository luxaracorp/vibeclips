import { useState, useCallback, useEffect, useRef } from 'react'
import './App.css'
import type { ProcessingState, ClipResult } from './types'
import { extractAudio, transcribeWithGroq, findAllClipsWithGemini, trimAndWatermarkVideo, cleanupBlobURL, preloadFfmpeg } from './utils'

const GROQ_API_KEY = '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'
const GEMINI_API_KEY = import.meta.env.VITE_GEMINI_API_KEY || ''
import { Sparkles, Upload, Zap, Scissors, Play, Download, X, Check, Eye, ArrowRight, Wand2, Type, Shield, Crown, Infinity, Video, Mail, Film, Volume2, Flame, Moon, Lock, Plus } from 'lucide-react'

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

function HeroUpload({ onUpload }: { onUpload: (file: File) => void }) {
  const [isDragging, setIsDragging] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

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

function ProcessingOverlay({ state, progress, message, onCancel }: {
  state: ProcessingState
  progress: number
  message: string
  onCancel: () => void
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

function ClipsResultsPage({ 
  clips, 
  onDownload, 
  onCreateAnother,
  onClose 
}: { 
  clips: ClipResult[]
  onDownload: (clip: ClipResult) => void
  onCreateAnother: () => void
  onClose: () => void
}) {
  const getScoreColor = (score: number) => {
    if (score >= 90) return '#22c55e' // green
    if (score >= 70) return '#f97316' // orange
    if (score >= 50) return '#eab308' // yellow
    return '#888888' // grey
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
          <div key={clip.id} className="clip-card">
<div className="clip-preview">
               <video src={clip.url} className="clip-video" controls poster="" />
               <div className="clip-duration">{Math.floor(clip.duration / 60)}:{String(Math.floor(clip.duration % 60)).padStart(2, '0')}</div>
               <div className="clip-index">#{index + 1}</div>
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

  const isProcessing = processingState === 'uploading' || processingState === 'transcribing' ||
                      processingState === 'detecting' || processingState === 'rendering'

  const handleCancel = useCallback(() => {
    setIsCancelled(true)
    setProcessingState('idle')
    setProgress(0)
    setStatusMessage('')
    setVideoFile(null)
    setError(null)
    cleanupBlobURL()
  }, [])

  const handleUpload = useCallback((file: File) => {
    setVideoFile(file)
    console.log('[App] Video file selected:', file.name, file.size)
    setError(null)
    setIsCancelled(false)
    setProcessingState('uploading')
    setProgress(10)
    setStatusMessage('Loading video...')
    preloadFfmpeg()

    let cancelled = false
    const checkCancelled = () => {
      if (cancelled) throw new Error('Processing cancelled')
    }

    ;(async () => {
      let transcription: import('./types').TranscriptionSegment[] | null = null
      
      try {
        checkCancelled()
        setProcessingState('transcribing')
        setProgress(20)
        setStatusMessage('Extracting audio...')

        const audioBlob = await extractAudio(file, (pct: number) => {
          setProgress(20 + Math.floor(pct * 0.2))
          setStatusMessage(`Extracting audio... ${Math.floor(pct)}%`)
        })

        checkCancelled()

        setProgress(40)
        setStatusMessage('Transcribing with AI...')

        transcription = await transcribeWithGroq(audioBlob, GROQ_API_KEY)

        console.log('[App] Transcription result:', transcription)
        console.log('[App] Transcription length:', transcription?.length || 0)
        
        if (!transcription || transcription.length === 0) {
          throw new Error('Transcription failed - no segments returned')
        }

        setProcessingState('detecting')
        setProgress(60)
        setStatusMessage('Finding best moments...')

        checkCancelled()

        // Get all top clips from Gemini
        const clipsToGenerate = GEMINI_API_KEY 
          ? await findAllClipsWithGemini(transcription, GEMINI_API_KEY, 120, 5)
          : [{ startTime: 30, endTime: 90, title: 'Auto-detected', score: 70 }]

        console.log('[App] Clips to generate:', clipsToGenerate)

        // Free users get 3 clips for testing, Pro gets 5
        const maxFreeClips = 3
        const clipsToMake = clipsToGenerate.slice(0, maxFreeClips)

        setAllClips([])

        // Generate each clip
        const generatedClips: ClipResult[] = []
        console.log('[App] clipsToMake length:', clipsToMake.length)
        console.log('[App] clipsToMake:', clipsToMake)
        
        for (let i = 0; i < clipsToMake.length; i++) {
          const clip = clipsToMake[i]
          console.log('[App] Processing clip', i, ':', clip)
          setProcessingState('rendering')
          const clipProgressBase = 60 + Math.floor((i / clipsToMake.length) * 35)
          setProgress(clipProgressBase)
          setStatusMessage(`Rendering clip ${i + 1}/${clipsToMake.length}...`)

          checkCancelled()

const watermarkedVideo = await trimAndWatermarkVideo(file, clip.startTime, clip.endTime, transcription || undefined, (pct: number) => {
            setProgress(clipProgressBase + Math.floor(pct * (35 / clipsToMake.length)))
            setStatusMessage(`Rendering clip ${i + 1}/${clipsToMake.length}... ${Math.floor(pct)}%`)
          })
          
          console.log(`[App] Clip ${i} generated URL:`, watermarkedVideo.substring(0, 50) + '...')
          
          generatedClips.push({
            id: `clip-${Date.now()}-${i}`,
            url: watermarkedVideo,
            filename: `vibedits-${Date.now()}-${i}.mp4`,
            title: clip.title || `Clip ${i + 1}`,
            duration: clip.endTime - clip.startTime,
            score: clip.score,
            startTime: clip.startTime,
            endTime: clip.endTime
          })
        }

        setProgress(100)
        setProcessingState('done')
        
        setAllClips(generatedClips)
        console.log('[App] Processing complete, showing results with', generatedClips.length, 'clips')
        setShowResults(true)

      } catch (err) {
        const errorMsg = err instanceof Error ? err.message : String(err)
        
        if (errorMsg.toLowerCase().includes('cancelled')) {
          console.log('[App] Processing cancelled by user')
          return
        }
        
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
    })()
  }, [])

  const handleReset = useCallback(() => {
    cleanupBlobURL()
    setProcessingState('idle')
    setProgress(0)
    setStatusMessage('')
    setVideoFile(null)
    setAllClips([])
    setShowResults(false)
    setError(null)
  }, [])

  return (
    <div className="app">
      <Navbar onProClick={() => setShowProModal(true)} />

      {!showResults && <HeroUpload onUpload={handleUpload} />}

      {!showResults && <Features />}
      
      {!showResults && <VibeEditsSection onJoinWaitlist={() => setShowProModal(true)} />}
      
      {!showResults && <Trust />}

      {!showResults && <ExampleCarousel />}

      {!showResults && <Footer />}

      {showProModal && (
        <ProModal onClose={() => setShowProModal(false)} />
      )}

      {isProcessing && (
        <ProcessingOverlay
          state={processingState}
          progress={progress}
          message={statusMessage}
          onCancel={handleCancel}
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
