// Coordinates cross the browser boundary only as integer tenths of a degree.
export type Area = { lat10: number; lon10: number }

export function gridCell({
  latitude,
  longitude,
}: Pick<GeolocationCoordinates, 'latitude' | 'longitude'>): Area {
  return { lat10: Math.round(latitude * 10), lon10: Math.round(longitude * 10) }
}

export function readArea(value: unknown): Area | undefined {
  if (!value || typeof value !== 'object') return
  const { lat10, lon10 } = value as Area
  if (
    !Number.isInteger(lat10) ||
    Math.abs(lat10) > 900 ||
    !Number.isInteger(lon10) ||
    Math.abs(lon10) > 1800
  )
    return
  return { lat10, lon10 }
}
