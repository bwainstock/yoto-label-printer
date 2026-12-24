import { describe, expect, it } from 'vitest'
import {
  cardPixelSize,
  coverCrop,
  ditherGray,
  grayscaleAndOptimize,
} from './thermal'

describe('cardPixelSize', () => {
  it('uses the standard Yoto card dimensions', () => {
    expect(cardPixelSize(203)).toEqual({ width: 684, height: 432 })
    expect(cardPixelSize(300)).toEqual({ width: 1011, height: 638 })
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
