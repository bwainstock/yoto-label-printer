import { describe, expect, it } from 'vitest'
import {
  cardPixelSize,
  coverCrop,
  ditherGray,
  grayscaleAndOptimize,
  panCrop,
  zoomCrop,
} from './thermal'

describe('cardPixelSize', () => {
  it('uses the standard Yoto card dimensions', () => {
    expect(cardPixelSize(203)).toEqual({ width: 432, height: 684 })
    expect(cardPixelSize(300)).toEqual({ width: 638, height: 1011 })
  })
})

describe('coverCrop', () => {
  it('centers a wide image at the card aspect ratio', () => {
    expect(coverCrop(2000, 1000, 2, 1, 0, 0)).toEqual({
      x: 0,
      y: 0,
      width: 2000,
      height: 1000,
    })
  })

  it('pans in the direction the photo is dragged', () => {
    const moved = panCrop(
      { zoom: 1, offsetX: 0, offsetY: 0 },
      3000,
      1000,
      2,
      0.1,
      0,
    )

    expect(moved.offsetX).toBeLessThan(0)
  })

  it('keeps the source point under the zoom anchor', () => {
    const source = { width: 2000, height: 3000 }
    const aspect = 54 / 85.6
    const before = coverCrop(source.width, source.height, aspect, 1, 0, 0)
    const frame = zoomCrop(
      { zoom: 1, offsetX: 0, offsetY: 0 },
      source.width,
      source.height,
      aspect,
      1.5,
      0.25,
      0.75,
    )
    const after = coverCrop(
      source.width,
      source.height,
      aspect,
      frame.zoom,
      frame.offsetX,
      frame.offsetY,
    )

    expect(after.x + after.width * 0.25).toBeCloseTo(before.x + before.width * 0.25)
    expect(after.y + after.height * 0.75).toBeCloseTo(before.y + before.height * 0.75)
  })

  it('moves within the available crop area', () => {
    const left = coverCrop(3000, 1000, 2, 1, -100, 0)
    const right = coverCrop(3000, 1000, 2, 1, 100, 0)

    expect(left.x).toBe(0)
    expect(right.x).toBe(1000)
  })
})

describe('thermal conversion', () => {
  it('returns only black and white dots', () => {
    const rgba = new Uint8ClampedArray([
      0, 0, 0, 255,
      64, 64, 64, 255,
      192, 192, 192, 255,
      255, 255, 255, 255,
    ])
    const gray = grayscaleAndOptimize(rgba, 0, 0)
    const dots = ditherGray(gray, 2, 2, 'photo')

    expect([...new Set(dots)]).toEqual(expect.arrayContaining([0, 255]))
    expect([...dots].every((value) => value === 0 || value === 255)).toBe(true)
  })
})
