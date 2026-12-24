import { describe, expect, it } from 'vitest'
import { createBitmap, isBlack, setBlack } from './bitmap'
import { buildLabelPdf, composeLabel } from './label'

function cardWithMarkedTopLeft() {
  const card = createBitmap(432, 684)
  setBlack(card, 0, 0)
  return card
}

describe('full label layout', () => {
  it('keeps the card upright on 4 × 6 stock', () => {
    const label = composeLabel(cardWithMarkedTopLeft(), '4x6', 203)

    expect(label).toMatchObject({ width: 812, height: 1218 })
    expect(isBlack(label, 190, 267)).toBe(true)
  })

  it('turns the card so its top is on the right of 4 × 3 stock', () => {
    const label = composeLabel(cardWithMarkedTopLeft(), '4x3', 203)

    expect(label).toMatchObject({ width: 812, height: 609 })
    expect(isBlack(label, 64 + 683, 88)).toBe(true)
  })
})

describe('label PDF', () => {
  it.each([
    ['4x6', '[0 0 288 432]'],
    ['4x3', '[0 0 288 216]'],
  ] as const)('uses the physical page size for %s stock', (stock, mediaBox) => {
    const label = composeLabel(cardWithMarkedTopLeft(), stock, 203)
    const pdf = new TextDecoder('latin1').decode(buildLabelPdf(label, stock))

    expect(pdf).toContain(`/MediaBox ${mediaBox}`)
    expect(pdf).toContain(`/Width ${label.width} /Height ${label.height}`)
  })

  it('points the cross-reference table at each object', () => {
    const label = composeLabel(cardWithMarkedTopLeft(), '4x3', 203)
    const pdf = new TextDecoder('latin1').decode(buildLabelPdf(label, '4x3'))
    const start = Number(/startxref\n(\d+)/.exec(pdf)?.[1])
    const offsets = [...pdf.slice(start).matchAll(/(\d{10}) 00000 n/g)].map(([, at]) => Number(at))

    expect(pdf.slice(start, start + 4)).toBe('xref')
    expect(offsets).toHaveLength(5)
    offsets.forEach((offset, index) => {
      expect(pdf.slice(offset).startsWith(`${index + 1} 0 obj`)).toBe(true)
    })
  })
})
