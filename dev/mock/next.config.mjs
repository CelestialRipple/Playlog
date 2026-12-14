import { resolve } from 'node:path'

const config = {
  devIndicators: false,
  agentRules: false,
  turbopack: { root: resolve(import.meta.dirname, '../..') },
}

export default config
