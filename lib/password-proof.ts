// Do the slow password derivation on the device, including on the free Worker plan.
// The result is a login credential. Only submit it to the same-origin account handler.
export async function passwordProof(id: string, password: string) {
  const encoder = new TextEncoder()
  const material = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, [
    'deriveBits',
  ])
  const key = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      hash: 'SHA-256',
      iterations: 600000,
      salt: encoder.encode('playlog-self-hosted/login/v1/' + id.trim().toLowerCase()),
    },
    material,
    256,
  )
  return Array.from(new Uint8Array(key), (byte) => byte.toString(16).padStart(2, '0')).join('')
}
