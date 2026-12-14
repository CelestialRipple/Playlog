// A single packed image replaces hundreds of full-size CDN decodes. Entries
// added since the last art build get their own printed title and platform.
async function loadArtwork() {
  const response = await fetch('/pile.json')
  if (!response.ok) throw Error('No sheet')
  const { hash, indices } = (await response.json()) as {
    hash: string
    indices: Record<string, number>
  }
  const image = new Image()
  image.src = '/pile.webp?v=' + encodeURIComponent(hash)
  await image.decode()
  return { image, indices }
}

// The rack and game box share the same decoded thumbnails. A failed
// request must not interfere with the original covers or the 3D models.
let shared: ReturnType<typeof loadArtwork> | undefined
export function artwork() {
  shared ??= loadArtwork().catch((error) => {
    shared = undefined
    throw error
  })
  return shared
}
