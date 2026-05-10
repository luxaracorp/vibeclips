import { Download, RotateCcw, CheckCircle } from 'lucide-react'
import type { VideoClip } from '../types'

interface DownloadReadyProps {
  clip: VideoClip
  onReset: () => void
}

export default function DownloadReady({ clip, onReset }: DownloadReadyProps) {
  const handleDownload = () => {
    const link = document.createElement('a')
    link.href = clip.url
    link.download = clip.filename
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  return (
    <div className="download-container animate-slide-up">
      <div className="download-card">
        <div className="success-icon">
          <CheckCircle size={64} />
        </div>

        <h2>Your clip is ready!</h2>
        <p className="download-info">
          Duration: {Math.round(clip.duration)} seconds • Watermark added
        </p>

        <div className="preview-container">
          <video 
            src={clip.url} 
            controls 
            className="video-preview"
            preload="metadata"
          />
        </div>

        <div className="download-actions">
          <button onClick={handleDownload} className="btn-download">
            <Download size={20} />
            <span>Download MP4</span>
          </button>

          <button onClick={onReset} className="btn-secondary">
            <RotateCcw size={18} />
            <span>Create another</span>
          </button>
        </div>
      </div>
    </div>
  )
}
