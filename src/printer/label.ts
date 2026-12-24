import { createBitmap, isBlack, rotateClockwise, setBlack, type Bitmap } from './bitmap'
import { centeredPrintSettings, stockPixelSize, STOCK_SIZES, type Stock } from './tspl'

const POINTS_PER_MM = 72 / 25.4

/** Whether the card has to lie sideways: at 85.6 mm it is taller than 3 inches. */
export function isRotatedOnStock(stock: Stock): boolean {
  return stock === '4x3'
}

/** Turn the portrait card the way it sits on the stock as it leaves the printer. */
export function orientForStock(card: Bitmap, stock: Stock): Bitmap {
  return isRotatedOnStock(stock) ? rotateClockwise(card) : card
}

/** Draw the card onto a blank, full-size label, exactly where the printer puts it. */
export function composeLabel(card: Bitmap, stock: Stock, dpi: number): Bitmap {
  const artwork = orientForStock(card, stock)
  const page = stockPixelSize(stock, dpi)
  const { x: left, y: top } = centeredPrintSettings(artwork, stock, dpi, 0)
  const label = createBitmap(page.width, page.height)

  for (let y = 0; y < artwork.height; y += 1) {
    for (let x = 0; x < artwork.width; x += 1) {
      if (isBlack(artwork, x, y)) setBlack(label, left + x, top + y)
    }
  }
  return label
}

/**
 * Wrap a label in a one-page PDF whose page is the physical label size. The
 * bitmap polarity (cleared bits are black) is already what DeviceGray expects.
 */
export function buildLabelPdf(label: Bitmap, stock: Stock): Uint8Array<ArrayBuffer> {
  const { widthMm, heightMm } = STOCK_SIZES[stock]
  const width = Number((widthMm * POINTS_PER_MM).toFixed(2))
  const height = Number((heightMm * POINTS_PER_MM).toFixed(2))
  const content = `q ${width} 0 0 ${height} 0 0 cm /Label Do Q`

  const encoder = new TextEncoder()
  const parts: Uint8Array[] = []
  const offsets: number[] = []
  let length = 0
  const add = (part: string | Uint8Array) => {
    const bytes = typeof part === 'string' ? encoder.encode(part) : part
    parts.push(bytes)
    length += bytes.length
  }
  const beginObject = () => {
    offsets.push(length)
    add(`${offsets.length} 0 obj\n`)
  }

  add('%PDF-1.4\n')
  beginObject()
  add('<< /Type /Catalog /Pages 2 0 R >>\nendobj\n')
  beginObject()
  add('<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n')
  beginObject()
  add(
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] ` +
      '/Resources << /XObject << /Label 5 0 R >> >> /Contents 4 0 R >>\nendobj\n',
  )
  beginObject()
  add(`<< /Length ${content.length} >>\nstream\n${content}\nendstream\nendobj\n`)
  beginObject()
  add(
    `<< /Type /XObject /Subtype /Image /Width ${label.width} /Height ${label.height} ` +
      `/ColorSpace /DeviceGray /BitsPerComponent 1 /Length ${label.data.length} >>\nstream\n`,
  )
  add(label.data)
  add('\nendstream\nendobj\n')

  const xref = length
  add(`xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n`)
  for (const offset of offsets) add(`${String(offset).padStart(10, '0')} 00000 n \n`)
  add(`trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`)

  const pdf = new Uint8Array(length)
  let position = 0
  for (const part of parts) {
    pdf.set(part, position)
    position += part.length
  }
  return pdf
}
