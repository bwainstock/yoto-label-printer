import { useEffect } from 'react'

const KEYBOARD_MIN_HEIGHT = 120

/**
 * Phone keyboards cover the page without resizing it. While one is open, expose the
 * part of the screen that is still visible so the label and its controls fit in it.
 */
export function useKeyboardInset(): void {
  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return
    const root = document.documentElement

    const update = () => {
      const covered = root.clientHeight - viewport.height
      // A pinch-zoomed page also has a short viewport, but no keyboard.
      const open = viewport.scale < 1.01 && covered > KEYBOARD_MIN_HEIGHT
      root.toggleAttribute('data-keyboard', open)
      root.style.setProperty('--visible-top', `${viewport.offsetTop}px`)
      root.style.setProperty('--visible-height', `${viewport.height}px`)
    }

    update()
    viewport.addEventListener('resize', update)
    viewport.addEventListener('scroll', update)
    return () => {
      viewport.removeEventListener('resize', update)
      viewport.removeEventListener('scroll', update)
      root.removeAttribute('data-keyboard')
    }
  }, [])
}
