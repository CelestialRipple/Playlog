// The WebGL canvas clips to SDR. Composite a 16×16 AVIF through the solar
// masks instead. Its warm white SDR base has a 1.6-stop HDR gain map.
// The window, clouds and room still occlude both highlights in WebGL.
export function solarLight(canvas: HTMLCanvasElement, refresh: () => void) {
  const screen = matchMedia('(dynamic-range: high)')
  let daytime = false
  let light: HTMLImageElement | undefined

  function sync() {
    if (daytime && screen.matches) {
      if (light) return
      const image = new Image()
      light = image
      image.alt = ''
      image.className = 'solar-light'
      image.onload = () => {
        if (light !== image) return
        canvas.before(image)
        refresh()
      }
      image.src = '/solar-pq.avif'
    } else if (light) {
      light.onload = null
      light.remove()
      light = undefined
    }
  }
  function changed() {
    sync()
    refresh()
  }
  screen.addEventListener('change', changed)
  return {
    active(day: number) {
      if (daytime !== (day > 0)) {
        daytime = day > 0
        sync()
      }
      return !!light?.isConnected
    },
    dispose() {
      screen.removeEventListener('change', changed)
      daytime = false
      sync()
    },
  }
}
