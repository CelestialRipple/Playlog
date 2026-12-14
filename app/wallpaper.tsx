'use client'

import { useT } from './language'
import { useId, useState, useSyncExternalStore } from 'react'
import { Background, Button, type BackgroundType } from 'animal-island-ui'
import { coffeeBreak, sweetCorner } from 'animal-island-ui/es/assets/image/sceneImages.js'
import { Check, Palette, RotateCcw, X } from 'lucide-react'

const scenes = [
  ['coffee-break', '咖啡时光'],
  ['sweet-corner', '甜点角落'],
  ['sprinkles', '彩色针糖'],
] as const
const papers = [
  ['grid', '网格'],
  ['default', '奶油'],
  ['dots-brown', '浅棕'],
  ['dots-gray', '浅灰'],
  ['dots-pink', '粉色'],
  ['dots-red', '珊瑚'],
  ['dots-warm-peach-pink', '蜜桃'],
  ['dots-orange', '橘色'],
  ['dots-yellow', '淡黄'],
  ['dots-yellow-green', '黄绿'],
  ['dots-lime-green', '青柠'],
  ['dots-green', '草绿'],
  ['dots-dark-green', '深绿'],
  ['dots-teal', '薄荷'],
  ['dots-blue', '浅蓝'],
  ['dots-purple', '淡紫'],
] as const
const choices = [...scenes, ...papers] satisfies ReadonlyArray<readonly [BackgroundType, string]>
const defaultType = 'coffee-break'
const storageKey = 'playlog.background'
let temporary: BackgroundType | undefined

function readBackground(): BackgroundType {
  if (temporary) return temporary
  try {
    const saved = localStorage.getItem(storageKey)
    return choices.find(([type]) => type === saved)?.[0] ?? defaultType
  } catch {
    return defaultType
  }
}

function selectBackground(type: BackgroundType) {
  try {
    if (type === defaultType) localStorage.removeItem(storageKey)
    else localStorage.setItem(storageKey, type)
    temporary = undefined
  } catch {
    // Storage can be unavailable in a private or embedded browser.
    temporary = type
  }
  window.dispatchEvent(new Event(storageKey))
}

function subscribe(notify: () => void) {
  window.addEventListener(storageKey, notify)
  window.addEventListener('storage', notify)
  return () => {
    window.removeEventListener(storageKey, notify)
    window.removeEventListener('storage', notify)
  }
}

export function useBackground() {
  return useSyncExternalStore<BackgroundType>(subscribe, readBackground, () => defaultType)
}

// The two scene illustrations are cropped to 16:9. Repeat their original
// SVG symbols on a whole number of dot cells so no motifs get cut at a seam.
function tile(src: string, sweet: boolean) {
  const defs = decodeURIComponent(src).match(/<defs>.*?<\/defs>/s)?.[0]
  if (!defs) return src
  const step = sweet ? 260 : 250
  const size = step * 2
  const symbols = sweet ? ['b', 'e', 'c', 'b'] : ['b', 'd', 'd', 'b']
  const motifs = symbols.map((id, i) => {
    const x = 86 + (i % 2) * step
    const y = 86 + Math.floor(i / 2) * step
    const angle = i % 3 ? 6 : -5
    return `<g transform="translate(${x} ${y})">
      <use href="#${id}" transform="rotate(${angle}) scale(3.1) translate(-24 -24)"/>
      <use href="#${sweet ? 'd' : 'c'}" opacity=".45" transform="translate(${step / 2} ${step / 2}) rotate(${angle * 3}) scale(.8) translate(-24 -24)"/>
    </g>`
  })
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}">
    ${defs}<rect width="100%" height="100%" fill="${sweet ? '#fdf2e3' : '#f3e5d0'}"/>
    <rect width="100%" height="100%" fill="url(#a)"/>${motifs.join('')}</svg>`
  return 'data:image/svg+xml,' + encodeURIComponent(svg)
}

const scenesByType = {
  'coffee-break': { preview: coffeeBreak, paper: tile(coffeeBreak, false) },
  'sweet-corner': { preview: sweetCorner, paper: tile(sweetCorner, true) },
}

function sceneStyle(type: BackgroundType, sample = false) {
  if (type !== 'coffee-break' && type !== 'sweet-corner') return
  const { paper, preview } = scenesByType[type]
  return { backgroundImage: 'url("' + (sample ? preview : paper) + '")' }
}

export function Wallpaper() {
  const type = useBackground()
  return (
    <Background
      type={type}
      style={sceneStyle(type)}
      className="wallpaper"
      data-wallpaper={type}
      aria-hidden="true"
    />
  )
}

export function BackgroundPicker() {
  const tr = useT()

  const id = useId()
  const current = useBackground()
  const [open, setOpen] = useState(false)

  function option([type, label]: (typeof choices)[number]) {
    const selected = current === type
    return (
      <div className="paper-choice" key={type} data-type={type}>
        <Background
          type={type}
          style={sceneStyle(type, true)}
          className="paper-sample"
          aria-hidden="true"
        />
        <input
          type="radio"
          name={id}
          value={type}
          checked={selected}
          onChange={() => selectBackground(type)}
          aria-label={label}
        />
        <span>{tr(label)}</span>
        {selected && <Check size={16} strokeWidth={3.5} aria-hidden />}
      </div>
    )
  }

  return (
    <>
      <Button
        size="small"
        className="palette-button"
        icon={<Palette size={20} />}
        popoverTarget={id}
        aria-label={tr('选择背景')}
        title={tr('选择背景')}
      />
      <div
        id={id}
        popover="auto"
        onToggle={(event) => setOpen(event.currentTarget.matches(':popover-open'))}
        role={open ? 'dialog' : undefined}
        aria-label={tr('选择背景')}
        className="paper-menu"
      >
        {open && (
          <>
            <div className="paper-heading">
              <Palette size={19} aria-hidden />
              <strong>{tr('选择背景')}</strong>
              <button
                type="button"
                aria-label={tr('关闭背景选择')}
                popoverTarget={id}
                popoverTargetAction="hide"
              >
                <X size={18} />
              </button>
            </div>
            <div role="radiogroup" aria-label={tr('背景图案')}>
              <div className="paper-scenes">{scenes.map(option)}</div>
              <div className="paper-colors">{papers.map(option)}</div>
            </div>
            <div className="paper-footer">
              <span aria-live="polite">
                {current === defaultType ? tr('默认背景') : tr('当前背景')} ·{' '}
                {tr(choices.find(([type]) => type === current)?.[1] || '')}
              </span>
              <button
                type="button"
                onClick={() => selectBackground(defaultType)}
                disabled={current === defaultType}
              >
                <RotateCcw size={14} />
                {tr('恢复默认')}
              </button>
            </div>
          </>
        )}
      </div>
    </>
  )
}
