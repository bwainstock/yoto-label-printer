import type { Bitmap } from './bitmap'

export type Stock = '4x6' | '4x3'

interface StockSize {
  widthMm: number
  heightMm: number
}

export interface PrintSettings extends StockSize {
  x: number
  y: number
  density: number
}

const MILLIMETERS_PER_INCH = 25.4

export const STOCK_SIZES: Record<Stock, StockSize> = {
  '4x6': { widthMm: 101.6, heightMm: 152.4 },
  '4x3': { widthMm: 101.6, heightMm: 76.2 },
}

export function centeredPrintSettings(
  bitmap: Bitmap,
  stock: Stock,
  dpi: number,
  density: number,
): PrintSettings {
  const size = STOCK_SIZES[stock]
  const pageWidth = Math.round((size.widthMm / MILLIMETERS_PER_INCH) * dpi)
  const pageHeight = Math.round((size.heightMm / MILLIMETERS_PER_INCH) * dpi)

  return {
    ...size,
    x: Math.max(0, Math.floor((pageWidth - bitmap.width) / 2)),
    y: Math.max(0, Math.floor((pageHeight - bitmap.height) / 2)),
    density,
  }
}

export function buildTsplJob(
  bitmap: Bitmap,
  settings: PrintSettings,
): Uint8Array<ArrayBuffer> {
  const encoder = new TextEncoder()
  const header = encoder.encode(
    [
      `SIZE ${settings.widthMm} mm,${settings.heightMm} mm`,
      'GAP 2 mm,0 mm',
      `DENSITY ${settings.density}`,
      'SPEED 4',
      'DIRECTION 0,0',
      'CLS',
      `BITMAP ${settings.x},${settings.y},${bitmap.stride},${bitmap.height},0,`,
    ].join('\r\n'),
  )
  const footer = encoder.encode('\r\nPRINT 1,1\r\n')
  const job = new Uint8Array(header.length + bitmap.data.length + footer.length)
  job.set(header, 0)
  job.set(bitmap.data, header.length)
  job.set(footer, header.length + bitmap.data.length)
  return job
}
