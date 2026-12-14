export async function request(url: URL | string, headers: Record<string, string> = {}, timeout = 6500) {
  const response = await fetch(url, {
    cache: 'no-store',
    redirect: 'error',
    headers,
    signal: AbortSignal.timeout(timeout),
  })
  if (!response.ok) throw Object.assign(new Error('Upstream unavailable'), { status: response.status })
  return response
}

export async function deadline<T>(promise: Promise<T>, timeout: number) {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Timeout')), timeout)
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
}

// Limit concurrent cold-cache lookups to external media catalogs.
export async function mapCatalog<T, R>(items: T[], lookup: (item: T) => Promise<R>) {
  const results: R[] = []
  let next = 0
  async function worker() {
    while (next < items.length) {
      const index = next++
      results[index] = await lookup(items[index])
    }
  }
  await Promise.all(Array.from({ length: Math.min(5, items.length) }, worker))
  return results
}
