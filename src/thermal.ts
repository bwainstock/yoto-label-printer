import { drawTitle, type TitlePlace } from './title'

export const CARD_WIDTH_MM = 54
export const CARD_HEIGHT_MM = 85.6
export const CARD_CORNER_RADIUS_MM = 3.18

export type DitherMode = 'photo' | 'clean' | 'pattern' | 'bold'

export interface ThermalSettings {
  dpi: number
  zoom: number
  offsetX: number
  offsetY: number
  brightness: number
  contrast: number
  dither: DitherMode
  title: string
  titlePlace: TitlePlace
}

export interface CropRect {
  x: number
  y: number
  width: number
  height: number
}

export interface CropFrame {
  zoom: number
  offsetX: number
  offsetY: number
}

const MILLIMETERS_PER_INCH = 25.4
export const MAX_ZOOM = 2
const BAYER_4X4 = [
  0, 8, 2, 10,
  12, 4, 14, 6,
  3, 11, 1, 9,
  15, 7, 13, 5,
] as const

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value))
}

export function cardPixelSize(dpi: number): { width: number; height: number } {
  return {
    width: Math.round((CARD_WIDTH_MM / MILLIMETERS_PER_INCH) * dpi),
    height: Math.round((CARD_HEIGHT_MM / MILLIMETERS_PER_INCH) * dpi),
  }
}

export function coverCrop(
  sourceWidth: number,
  sourceHeight: number,
  targetAspect: number,
  zoom = 1,
  offsetX = 0,
  offsetY = 0,
): CropRect {
  const sourceAspect = sourceWidth / sourceHeight
  let width = sourceWidth
  let height = sourceHeight

  if (sourceAspect > targetAspect) {
    width = sourceHeight * targetAspect
  } else {
    height = sourceWidth / targetAspect
  }

  const safeZoom = clamp(zoom, 1, MAX_ZOOM)
  width /= safeZoom
  height /= safeZoom

  const horizontalPosition = (clamp(offsetX, -100, 100) + 100) / 200
  const verticalPosition = (clamp(offsetY, -100, 100) + 100) / 200

  return {
    x: (sourceWidth - width) * horizontalPosition,
    y: (sourceHeight - height) * verticalPosition,
    width,
    height,
  }
}

function offsetForPosition(position: number, available: number): number {
  if (available < 0.001) return 0
  return clamp((clamp(position, 0, available) / available) * 200 - 100, -100, 100)
}

function frameForCrop(
  sourceWidth: number,
  sourceHeight: number,
  crop: CropRect,
  zoom: number,
): CropFrame {
  return {
    zoom,
    offsetX: offsetForPosition(crop.x, sourceWidth - crop.width),
    offsetY: offsetForPosition(crop.y, sourceHeight - crop.height),
  }
}

/** Move the photo by a distance expressed as a fraction of the crop frame. */
export function panCrop(
  frame: CropFrame,
  sourceWidth: number,
  sourceHeight: number,
  targetAspect: number,
  deltaX: number,
  deltaY: number,
): CropFrame {
  const crop = coverCrop(
    sourceWidth,
    sourceHeight,
    targetAspect,
    frame.zoom,
    frame.offsetX,
    frame.offsetY,
  )
  return frameForCrop(
    sourceWidth,
    sourceHeight,
    {
      ...crop,
      x: crop.x - deltaX * crop.width,
      y: crop.y - deltaY * crop.height,
    },
    frame.zoom,
  )
}

/** Resize the crop while keeping the same source point under the anchor. */
export function zoomCrop(
  frame: CropFrame,
  sourceWidth: number,
  sourceHeight: number,
  targetAspect: number,
  nextZoom: number,
  anchorX: number,
  anchorY: number,
): CropFrame {
  const current = coverCrop(
    sourceWidth,
    sourceHeight,
    targetAspect,
    frame.zoom,
    frame.offsetX,
    frame.offsetY,
  )
  const zoom = clamp(nextZoom, 1, MAX_ZOOM)
  const next = coverCrop(sourceWidth, sourceHeight, targetAspect, zoom, 0, 0)
  const x = clamp(anchorX, 0, 1)
  const y = clamp(anchorY, 0, 1)
  const sourceX = current.x + current.width * x
  const sourceY = current.y + current.height * y

  return frameForCrop(
    sourceWidth,
    sourceHeight,
    {
      ...next,
      x: sourceX - next.width * x,
      y: sourceY - next.height * y,
    },
    zoom,
  )
}

function tonalRange(gray: Uint8ClampedArray): { low: number; high: number } {
  const histogram = new Uint32Array(256)
  for (const value of gray) histogram[value] += 1

  const lowerTarget = gray.length * 0.02
  const upperTarget = gray.length * 0.98
  let seen = 0
  let low = 0
  let high = 255

  for (let value = 0; value < histogram.length; value += 1) {
    seen += histogram[value]
    if (seen >= lowerTarget) {
      low = value
      break
    }
  }

  seen = 0
  for (let value = 0; value < histogram.length; value += 1) {
    seen += histogram[value]
    if (seen >= upperTarget) {
      high = value
      break
    }
  }

  if (high - low < 24) {
    const midpoint = (high + low) / 2
    low = Math.max(0, Math.floor(midpoint - 12))
    high = Math.min(255, Math.ceil(midpoint + 12))
  }

  return { low, high }
}

export function grayscaleAndOptimize(
  rgba: Uint8ClampedArray,
  brightness: number,
  contrast: number,
): Uint8ClampedArray {
  const gray = new Uint8ClampedArray(rgba.length / 4)

  for (let pixel = 0, channel = 0; channel < rgba.length; pixel += 1, channel += 4) {
    gray[pixel] = Math.round(
      rgba[channel] * 0.2126 + rgba[channel + 1] * 0.7152 + rgba[channel + 2] * 0.0722,
    )
  }

  const { low, high } = tonalRange(gray)
  const contrastValue = clamp(contrast, -100, 100) * 1.8
  const contrastFactor =
    (259 * (contrastValue + 255)) / (255 * (259 - contrastValue))
  const brightnessOffset = clamp(brightness, -100, 100) * 2.1
  const range = Math.max(1, high - low)

  for (let index = 0; index < gray.length; index += 1) {
    const leveled = ((gray[index] - low) * 255) / range
    const contrasted = contrastFactor * (leveled - 128) + 128 + brightnessOffset
    gray[index] = Math.round(255 * Math.pow(clamp(contrasted, 0, 255) / 255, 0.92))
  }

  return gray
}

function diffuse(
  gray: Uint8ClampedArray,
  width: number,
  height: number,
  mode: 'floyd-steinberg' | 'atkinson',
): Uint8ClampedArray {
  const work = Float32Array.from(gray)
  const result = new Uint8ClampedArray(gray.length)

  const add = (x: number, y: number, amount: number) => {
    if (x < 0 || x >= width || y < 0 || y >= height) return
    work[y * width + x] += amount
  }

  for (let y = 0; y < height; y += 1) {
    const forward = y % 2 === 0
    const start = forward ? 0 : width - 1
    const end = forward ? width : -1
    const direction = forward ? 1 : -1

    for (let x = start; x !== end; x += direction) {
      const index = y * width + x
      const value = work[index]
      const next = value < 128 ? 0 : 255
      const error = value - next
      result[index] = next

      if (mode === 'atkinson') {
        const share = error / 8
        add(x + direction, y, share)
        add(x + direction * 2, y, share)
        add(x - direction, y + 1, share)
        add(x, y + 1, share)
        add(x + direction, y + 1, share)
        add(x, y + 2, share)
      } else {
        add(x + direction, y, (error * 7) / 16)
        add(x - direction, y + 1, (error * 3) / 16)
        add(x, y + 1, (error * 5) / 16)
        add(x + direction, y + 1, error / 16)
      }
    }
  }

  return result
}

export function ditherGray(
  gray: Uint8ClampedArray,
  width: number,
  height: number,
  mode: DitherMode,
): Uint8ClampedArray {
  if (mode === 'photo') return diffuse(gray, width, height, 'floyd-steinberg')
  if (mode === 'clean') return diffuse(gray, width, height, 'atkinson')

  const result = new Uint8ClampedArray(gray.length)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = y * width + x
      const threshold =
        mode === 'bold'
          ? 142
          : ((BAYER_4X4[(y % 4) * 4 + (x % 4)] + 0.5) / BAYER_4X4.length) * 255
      result[index] = gray[index] < threshold ? 0 : 255
    }
  }

  return result
}

/** Draw the card. Without a photo, the title fills a blank card. */
export function renderThermalCard(
  photo: HTMLImageElement | null,
  canvas: HTMLCanvasElement,
  settings: ThermalSettings,
): void {
  const size = cardPixelSize(settings.dpi)
  // Resizing reallocates the canvas, so only do it when the size changes.
  if (canvas.width !== size.width) canvas.width = size.width
  if (canvas.height !== size.height) canvas.height = size.height

  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) throw new Error('Canvas rendering is not available in this browser.')

  const borderWidth = Math.max(2, Math.round(settings.dpi / 100))
  const radius = Math.round(
    (CARD_CORNER_RADIUS_MM / MILLIMETERS_PER_INCH) * settings.dpi,
  )
  const inset = borderWidth / 2

  context.fillStyle = '#fff'
  context.fillRect(0, 0, size.width, size.height)
  if (photo) drawPhoto(context, photo, settings, inset, radius)
  if (settings.title) {
    drawTitle(context, settings.title, photo ? settings.titlePlace : 'center', borderWidth)
  }

  context.strokeStyle = '#000'
  context.lineWidth = borderWidth
  context.beginPath()
  context.roundRect(inset, inset, size.width - borderWidth, size.height - borderWidth, radius)
  context.stroke()
}

function drawPhoto(
  context: CanvasRenderingContext2D,
  photo: HTMLImageElement,
  settings: ThermalSettings,
  inset: number,
  radius: number,
): void {
  const { width, height } = context.canvas
  const crop = coverCrop(
    photo.naturalWidth,
    photo.naturalHeight,
    width / height,
    settings.zoom,
    settings.offsetX,
    settings.offsetY,
  )

  context.save()
  context.beginPath()
  context.roundRect(inset, inset, width - inset * 2, height - inset * 2, radius)
  context.clip()
  context.imageSmoothingEnabled = true
  context.imageSmoothingQuality = 'high'
  context.drawImage(
    photo,
    crop.x,
    crop.y,
    crop.width,
    crop.height,
    0,
    0,
    width,
    height,
  )
  context.restore()

  const image = context.getImageData(0, 0, width, height)
  const gray = grayscaleAndOptimize(image.data, settings.brightness, settings.contrast)
  const dots = ditherGray(gray, width, height, settings.dither)

  for (let pixel = 0, channel = 0; pixel < dots.length; pixel += 1, channel += 4) {
    const value = dots[pixel]
    image.data[channel] = value
    image.data[channel + 1] = value
    image.data[channel + 2] = value
    image.data[channel + 3] = 255
  }
  context.putImageData(image, 0, 0)
}
