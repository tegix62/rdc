/* The demo has no Cloudflare Access: everyone is Chris. Swapped in by scripts/build-rooms-demo.mjs. */
export async function verifyAccess(): Promise<{email: string}> {
  return {email: 'demo@example.com'}
}
export async function checkAccess(): Promise<{email: string}> {
  return {email: 'demo@example.com'}
}
