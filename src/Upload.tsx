import { useCallback, useState, useRef } from 'react'
import { UploadCloud, Film, AlertCircle } from 'lucide-react'

interface UploadProps {
  onUpload: (file: File) => void
}

export default function Upload({ onUpload }: UploadProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const validateFile = (file: File): boolean => {
    if (!file.type.startsWith('video/')) {
      setError('Please upload a video file (MP4, MOV, WebM)')
      return false
    }
    if (file.size > 500 * 1024 * 1024) { // 500MB limit
      setError('File size must be under 500MB')
      return false
    }
    setError(null)
    return true
  }

  const handleFile = useCallback((file: File) => {
    if (validateFile(file)) {
      onUpload(file)
    }
  }, [onUpload])

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(true)
  }, [])

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
  }, [])

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
    
    const file = e.dataTransfer.files[0]
    if (file) handleFile(file)
  }, [handleFile])

  const handleInputChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) handleFile(file)
  }, [handleFile])

  return (
    <div className="upload-container animate-slide-up">
      <div className="upload-header">
        <Film className="upload-icon" size={48} />
        <h2>Drop your video here</h2>
        <p>or click to browse</p>
      </div>

      <div
        className={`upload-zone ${isDragging ? 'dragging' : ''}`}
        onClick={() => fileInputRef.current?.click()}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        <input
          type="file"
          accept="video/*"
          onChange={handleInputChange}
          ref={fileInputRef}
          className="file-input"
        />
        <UploadCloud size={64} className="upload-cloud" />
        <p className="upload-hint">MP4, MOV, WebM up to 500MB</p>
      </div>

      {error && (
        <div className="error-banner">
          <AlertCircle size={20} />
          <span>{error}</span>
        </div>
      )}

      <div className="upload-features">
        <div className="feature">
          <span className="feature-dot" style={{ background: '#4ade80' }} />
          <span>AI detects peak moment</span>
        </div>
        <div className="feature">
          <span className="feature-dot" style={{ background: '#60a5fa' }} />
          <span>Auto-trims & adds watermark</span>
        </div>
        <div className="feature">
          <span className="feature-dot" style={{ background: '#f472b6' }} />
          <span>Download in seconds</span>
        </div>
      </div>
    </div>
  )
}
