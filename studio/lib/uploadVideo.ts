/*
  A video file sent to the video store (functions/api/upload-video.ts) with your Studio sign-in. One sender for the
  forms' video field and the Pages tool. It rejects with the words to show.
*/
export const UPLOAD_URL: string = (import.meta as any).env?.SANITY_STUDIO_UPLOAD_URL ?? ''

export const isVideoFile = (f: {name: string; type: string}): boolean => f.type.startsWith('video/') || /\.(mp4|mov|m4v|webm)$/i.test(f.name)

export function uploadVideo(file: File, token: string | undefined, onProgress?: (percent: number) => void): Promise<string> {
  if (!UPLOAD_URL) return Promise.reject(new Error('Upload not configured — paste a URL instead, or set SANITY_STUDIO_UPLOAD_URL'))
  if (file.size > 95 * 1024 * 1024) return Promise.reject(new Error('File is over 95 MB — upload it to R2 manually and paste the URL'))
  if (!token) return Promise.reject(new Error('Sign out of the Studio and sign in again, then try the upload'))
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    const fail = (words: string) => reject(new Error(words))
    xhr.upload.addEventListener('progress', (e) => { if (e.lengthComputable) onProgress?.(Math.round((e.loaded / e.total) * 100)) })
    xhr.addEventListener('load', () => {
      let body: {url?: string; error?: string} = {}
      try { body = JSON.parse(xhr.responseText) } catch { /* not ours: said below */ }
      if (xhr.status !== 200) fail(body.error || `Upload failed (${xhr.status})`)
      else if (body.url) resolve(body.url)
      else fail('Bad response from upload server')
    })
    xhr.addEventListener('error', () => fail('Upload failed — check your connection'))
    const form = new FormData()
    form.append('file', file)
    xhr.open('POST', UPLOAD_URL)
    xhr.setRequestHeader('Authorization', `Bearer ${token}`)
    xhr.send(form)
  })
}
