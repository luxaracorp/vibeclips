import { Loader2, Mic, Scissors, Sparkles, Film } from 'lucide-react'
import type { ProcessingState } from '../types'

interface ProcessingStatusProps {
  state: ProcessingState
  progress: number
  message: string
}

const stateIcons = {
  uploading: Film,
  transcribing: Mic,
  detecting: Sparkles,
  rendering: Scissors,
}

export default function ProcessingStatus({ state, progress, message }: ProcessingStatusProps) {
  const CurrentIcon = stateIcons[state as keyof typeof stateIcons] || Loader2
  
  return (
    <div className="processing-container animate-fade-in">
      <div className="processing-card">
        {/* Waveform visualization */}
        <div className="waveform">
          {[...Array(12)].map((_, i) => (
            <div
              key={i}
              className="waveform-bar"
              style={{ animationDelay: `${i * 0.1}s` }}
            />
          ))}
        </div>

        <div className="processing-icon-wrapper">
          <CurrentIcon size={40} className="processing-icon" />
        </div>

        <h3 className="processing-title">
          {state === 'uploading' && 'Loading video...'}
          {state === 'transcribing' && 'Transcribing audio...'}
          {state === 'detecting' && 'Finding peak moment...'}
          {state === 'rendering' && 'Creating clip...'}
        </h3>

        <p className="processing-message">{message}</p>

        {/* Progress bar */}
        <div className="progress-container">
          <div className="progress-bar">
            <div 
              className="progress-fill"
              style={{ width: `${progress}%` }}
            />
          </div>
          <span className="progress-text">{progress}%</span>
        </div>

        {/* Step indicators */}
        <div className="step-indicators">
          {['upload', 'transcribe', 'detect', 'render'].map((step, idx) => {
            const stepOrder = ['uploading', 'transcribing', 'detecting', 'rendering']
            const currentIdx = stepOrder.indexOf(state)
            const isComplete = idx < currentIdx
            const isActive = idx === currentIdx
            
            return (
              <div 
                key={step}
                className={`step-dot ${isComplete ? 'complete' : ''} ${isActive ? 'active' : ''}`}
              />
            )
          })}
        </div>
      </div>
    </div>
  )
}
