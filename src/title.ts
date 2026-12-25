export type TitlePlace = 'top' | 'bottom'

export interface TitleLayout {
  size: number
  lines: string[]
}

export interface TitleLimits {
  maxWidth: number
  maxLines: number
  maxSize: number
  /** Shrink a title to this size to keep it on one line before wrapping it. */
  wrapSize: number
  minSize: number
}

export type MeasureText = (text: string, size: number) => number

// The marker lettering the rest of the app uses. It is bold enough to print cleanly.
const TITLE_FAMILY = 'Kalam, "Patrick Hand", "Comic Sans MS", cursive'
const LINE_HEIGHT = 1.15

export function titleFont(size: number): string {
  return `700 ${size}px ${TITLE_FAMILY}`
}

function wrap(words: string[], fits: (line: string) => boolean): string[] {
  const lines: string[] = []
  for (const word of words) {
    const last = lines.at(-1)
    if (last !== undefined && fits(`${last} ${word}`)) {
      lines[lines.length - 1] = `${last} ${word}`
    } else {
      lines.push(word)
    }
  }
  return lines
}

/** Find the largest lettering that fits the title inside the limits. */
export function layoutTitle(
  title: string,
  { maxWidth, maxLines, maxSize, wrapSize, minSize }: TitleLimits,
  measure: MeasureText,
): TitleLayout {
  const words = title.split(/\s+/).filter(Boolean)

  const oneLine = words.join(' ')
  for (let size = maxSize; size >= wrapSize; size -= 2) {
    if (measure(oneLine, size) <= maxWidth) return { size, lines: [oneLine] }
  }
  for (let size = maxSize; size > minSize; size -= 2) {
    const fits = (line: string) => measure(line, size) <= maxWidth
    const lines = wrap(words, fits)
    if (lines.length <= maxLines && lines.every(fits)) return { size, lines }
  }
  return {
    size: minSize,
    lines: wrap(words, (line) => measure(line, minSize) <= maxWidth),
  }
}

/**
 * Letter the title on the card: in a white strip across a photo, or large and
 * centered when there is no photo.
 */
export function drawTitle(
  context: CanvasRenderingContext2D,
  title: string,
  place: TitlePlace | 'center',
  ruleWidth: number,
): void {
  const { width, height } = context.canvas
  const maxWidth = Math.round(width * 0.86)
  const { size, lines } = layoutTitle(
    title,
    place === 'center'
      ? { maxWidth, maxLines: 5, maxSize: 96, wrapSize: 96, minSize: 36 }
      : { maxWidth, maxLines: 2, maxSize: 60, wrapSize: 44, minSize: 32 },
    (text, fontSize) => {
      context.font = titleFont(fontSize)
      return context.measureText(text).width
    },
  )

  context.save()
  context.font = titleFont(size)
  context.textAlign = 'center'
  context.textBaseline = 'alphabetic'

  const lineHeight = Math.round(size * LINE_HEIGHT)
  const capHeight = context.measureText('H').actualBoundingBoxAscent
  const textHeight = capHeight + lineHeight * (lines.length - 1)
  const stripHeight = Math.round(textHeight + size * 0.9)
  const top =
    place === 'top'
      ? 0
      : place === 'bottom'
        ? height - stripHeight
        : Math.round((height - stripHeight) / 2)

  context.fillStyle = '#fff'
  context.fillRect(0, top, width, stripHeight)
  context.fillStyle = '#000'
  if (place === 'top') context.fillRect(0, stripHeight - ruleWidth, width, ruleWidth)
  if (place === 'bottom') context.fillRect(0, top, width, ruleWidth)

  const baseline = top + (stripHeight - textHeight) / 2 + capHeight
  lines.forEach((line, index) => {
    context.fillText(line, width / 2, Math.round(baseline + index * lineHeight), maxWidth)
  })
  context.restore()

  // Keep the lettering as crisp black dots so the preview matches the print.
  const strip = context.getImageData(0, top, width, stripHeight)
  for (let channel = 0; channel < strip.data.length; channel += 4) {
    const value = strip.data[channel] < 128 ? 0 : 255
    strip.data.fill(value, channel, channel + 3)
  }
  context.putImageData(strip, 0, top)
}
