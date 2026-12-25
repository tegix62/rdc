/* A picture sent to Sanity, saying how far it has got where the client can tell. */
export function uploadPicture(client: any, file: File, progress: (part: number) => void): Promise<{_id: string}> {
  const watched = client.observable?.assets
  if (!watched) return client.assets.upload('image', file, {filename: file.name})
  return new Promise((resolve, reject) => {
    watched.upload('image', file, {filename: file.name}).subscribe({
      next: (e: any) => {
        if (e.type === 'progress') progress((e.percent ?? 0) / 100)
        if (e.type === 'response') resolve(e.body.document)
      },
      error: reject,
    })
  })
}
