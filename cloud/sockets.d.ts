declare module 'cloudflare:sockets' {
  export type Socket = {
    readable: ReadableStream<Uint8Array>
    writable: WritableStream<Uint8Array>
    opened: Promise<unknown>
    startTls(): Socket
    close(): Promise<void>
  }
  export function connect(
    address: { hostname: string; port: number },
    options: { secureTransport: 'on' | 'starttls' },
  ): Socket
}
