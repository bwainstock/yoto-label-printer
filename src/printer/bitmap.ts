/**
 * A packed 1-bit image in the PL70e's native polarity: cleared bits print
 * black, rows are padded to whole bytes, and the most significant bit is first.
 */
export interface Bitmap {
  width: number
  height: number
  stride: number
  data: Uint8Array<ArrayBuffer>
}

export function createBitmap(width: number, height: number): Bitmap {
  const stride = Math.ceil(width / 8)
  return {
    width,
    height,
    stride,
    data: new Uint8Array(stride * height).fill(0xff),
  }
}

export function setBlack(bitmap: Bitmap, x: number, y: number): void {
  bitmap.data[y * bitmap.stride + (x >> 3)] &= ~(0x80 >> (x & 7))
}

export function isBlack(bitmap: Bitmap, x: number, y: number): boolean {
  return (bitmap.data[y * bitmap.stride + (x >> 3)] & (0x80 >> (x & 7))) === 0
}

export function rotateClockwise(source: Bitmap): Bitmap {
  const result = createBitmap(source.height, source.width)
  for (let y = 0; y < source.height; y += 1) {
    const targetX = source.height - 1 - y
    for (let x = 0; x < source.width; x += 1) {
      if (isBlack(source, x, y)) setBlack(result, targetX, x)
    }
  }
  return result
}

export function canvasToBitmap(canvas: HTMLCanvasElement): Bitmap {
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) throw new Error('Canvas rendering is not available in this browser.')

  const image = context.getImageData(0, 0, canvas.width, canvas.height)
  const bitmap = createBitmap(canvas.width, canvas.height)

  for (let y = 0; y < canvas.height; y += 1) {
    for (let x = 0; x < canvas.width; x += 1) {
      const offset = (y * canvas.width + x) * 4
      if (image.data[offset] < 128) setBlack(bitmap, x, y)
    }
  }

  return bitmap
}
