const WORKER_URL = import.meta.env.VITE_WORKER_URL || 'http://localhost:8787'

export interface JobStatus {
  jobId: string
  state: string
  progress: number
  message: string
  outputUrl: string | null
  error: string | null
  duration: number
}

export async function uploadVideo(file: File): Promise<{ jobId: string }> {
  const formData = new FormData()
  formData.append('video', file)

  const response = await fetch(`${WORKER_URL}/api/upload`, {
    method: 'POST',
    body: formData,
  })

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Upload failed' }))
    throw new Error(error.error || `Upload failed: ${response.status}`)
  }

  return response.json()
}

export async function getJobStatus(jobId: string): Promise<JobStatus> {
  const response = await fetch(`${WORKER_URL}/api/status/${jobId}`)

  if (!response.ok) {
    throw new Error('Failed to get job status')
  }

  return response.json()
}
