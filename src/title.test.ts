import { describe, expect, it } from 'vitest'
import { layoutTitle } from './title'

const limits = { maxWidth: 300, maxLines: 2, maxSize: 60, wrapSize: 50, minSize: 20 }
// Every character is half as wide as the lettering is tall.
const measure = (text: string, size: number) => text.length * size * 0.5

describe('layoutTitle', () => {
  it('keeps a short title on one line at full size', () => {
    expect(layoutTitle('Moana', limits, measure)).toEqual({ size: 60, lines: ['Moana'] })
  })

  it('shrinks a little to stay on one line', () => {
    expect(layoutTitle('Cat and dog', limits, measure)).toEqual({
      size: 54,
      lines: ['Cat and dog'],
    })
  })

  it('wraps between words before shrinking further', () => {
    expect(layoutTitle('  Bedtime   songs ', limits, measure)).toEqual({
      size: 60,
      lines: ['Bedtime', 'songs'],
    })
  })

  it('shrinks a long title until it fits', () => {
    const { size, lines } = layoutTitle('Songs for a very long car ride', limits, measure)

    expect(size).toBeLessThan(60)
    expect(lines.length).toBeLessThanOrEqual(2)
    expect(lines.every((line) => measure(line, size) <= limits.maxWidth)).toBe(true)
  })

  it('never drops words from a title that is too long', () => {
    const title = 'one two three four five six seven eight nine ten eleven twelve thirteen'

    expect(layoutTitle(title, limits, measure).lines.join(' ')).toBe(title)
  })
})
