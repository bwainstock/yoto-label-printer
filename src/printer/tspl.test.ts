import { describe, expect, it } from 'vitest'
import { createBitmap, rotateClockwise, setBlack } from './bitmap'
import { buildTsplJob, centeredPrintSettings } from './tspl'

describe('PL70e TSPL output', () => {
  it('centers a portrait Yoto card on both supported stock sizes', () => {
    const card = createBitmap(432, 684)

    expect(centeredPrintSettings(card, '4x6', 203, 8)).toMatchObject({
      widthMm: 101.6,
      heightMm: 152.4,
      x: 190,
      y: 267,
    })
    expect(centeredPrintSettings(rotateClockwise(card), '4x3', 203, 8)).toMatchObject({
      widthMm: 101.6,
      heightMm: 76.2,
      x: 64,
      y: 88,
    })
  })

  it('uses the printer bitmap polarity and centered offset', () => {
    const bitmap = createBitmap(8, 2)
    setBlack(bitmap, 0, 0)
    setBlack(bitmap, 1, 1)
    const job = buildTsplJob(bitmap, {
      widthMm: 101.6,
      heightMm: 76.2,
      x: 12,
      y: 34,
      density: 8,
    })
    const setup =
      'SIZE 101.6 mm,76.2 mm\r\nGAP 2 mm,0 mm\r\nDENSITY 8\r\nSPEED 4\r\n' +
      'DIRECTION 0,0\r\nCLS\r\nBITMAP 12,34,1,2,0,'

    expect(job).toEqual(
      new Uint8Array([
        ...new TextEncoder().encode(setup),
        0x7f,
        0xbf,
        ...new TextEncoder().encode('\r\nPRINT 1,1\r\n'),
      ]),
    )
  })
})
