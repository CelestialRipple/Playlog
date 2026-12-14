import 'server-only'
import { steam } from './steam.ts'
import { playstation } from './playstation.ts'
import { xbox } from './xbox.ts'
import { nintendoSwitch } from './switch.ts'
import { epic } from './epic.ts'
import type { Registry } from './contract.ts'

export const providers: Registry = { steam, switch: nintendoSwitch, psn: playstation, xbox, epic }
