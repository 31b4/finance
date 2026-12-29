export type Accent = { color: string; weight: number }
export type ColorStop = { offset: number; color: string }
export type Tint = { color: string; center: number; share: number }

export function accentColors(accents: Accent[], base: string) {
  const parts = accents.filter(part => Number.isFinite(part.weight) && part.weight > 0)
  const total = parts.reduce((sum, part) => sum + part.weight, 0)
  if (!Number.isFinite(total) || !parts.some(part => part.color !== base)) return null

  // Center each blend on the proportional boundary. Cap its width on both
  // sides so even a small share retains a stretch of its own color.
  const stops = [{ offset: 0, color: base }]
  const tints: Tint[] = []
  let offset = 0
  for (const [i, { color, weight }] of parts.entries()) {
    const share = weight / total
    if (color !== base) tints.push({ color, center: offset + share / 2, share })
    const fade = (neighbor?: Accent) => neighbor
      ? Math.min(0.06, Math.min(weight, neighbor.weight) / total / 3)
      : Math.min(0.16, weight / total / 3)
    stops.push({ offset: offset + fade(parts[i - 1]), color })
    offset += share
    stops.push({ offset: offset - fade(parts[i + 1]), color })
  }

  stops.push({ offset: 1, color: base })
  return { stops, tints }
}
