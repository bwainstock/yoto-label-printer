import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type RefObject,
} from 'react'
import {
  CARD_HEIGHT_MM,
  CARD_WIDTH_MM,
  MAX_ZOOM,
  panCrop,
  zoomCrop,
  type CropFrame,
} from '../thermal'

interface CardEditorProps {
  canvasRef: RefObject<HTMLCanvasElement | null>
  canvasWidth: number
  canvasHeight: number
  sourceWidth: number
  sourceHeight: number
  rotated: boolean
  frame: CropFrame
  onFrame: (frame: CropFrame) => void
}

interface Point {
  x: number
  y: number
}

type Corner = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right'

const TARGET_ASPECT = CARD_WIDTH_MM / CARD_HEIGHT_MM
const CORNERS: readonly Corner[] = [
  'top-left',
  'top-right',
  'bottom-left',
  'bottom-right',
]

const OPPOSITE_ANCHOR: Record<Corner, Point> = {
  'top-left': { x: 1, y: 1 },
  'top-right': { x: 0, y: 1 },
  'bottom-left': { x: 1, y: 0 },
  'bottom-right': { x: 0, y: 0 },
}

interface ResizeGesture {
  pointerId: number
  distance: number
  frame: CropFrame
  anchor: Point
}

export function CardEditor({
  canvasRef,
  canvasWidth,
  canvasHeight,
  sourceWidth,
  sourceHeight,
  rotated,
  frame,
  onFrame,
}: CardEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null)
  const pointersRef = useRef(new Map<number, Point>())
  const resizeRef = useRef<ResizeGesture | null>(null)
  const frameRef = useRef(frame)
  const [dragging, setDragging] = useState(false)

  useEffect(() => {
    frameRef.current = frame
  }, [frame])

  const applyFrame = useCallback(
    (next: CropFrame) => {
      frameRef.current = next
      onFrame(next)
    },
    [onFrame],
  )

  const pan = useCallback(
    (deltaX: number, deltaY: number) => {
      const box = editorRef.current?.getBoundingClientRect()
      if (!box) return
      const width = rotated ? box.height : box.width
      const height = rotated ? box.width : box.height
      applyFrame(
        panCrop(
          frameRef.current,
          sourceWidth,
          sourceHeight,
          TARGET_ASPECT,
          deltaX / width,
          deltaY / height,
        ),
      )
    },
    [applyFrame, rotated, sourceHeight, sourceWidth],
  )

  const zoom = useCallback(
    (factor: number, anchorX: number, anchorY: number) => {
      const current = frameRef.current
      applyFrame(
        zoomCrop(
          current,
          sourceWidth,
          sourceHeight,
          TARGET_ASPECT,
          current.zoom * factor,
          anchorX,
          anchorY,
        ),
      )
    },
    [applyFrame, sourceHeight, sourceWidth],
  )

  useEffect(() => {
    const editor = editorRef.current
    if (!editor) return

    const handleWheel = (event: WheelEvent) => {
      event.preventDefault()
      const box = editor.getBoundingClientRect()
      const screenX = event.clientX - box.left
      const screenY = event.clientY - box.top
      const anchorX = rotated ? screenY / box.height : screenX / box.width
      const anchorY = rotated ? 1 - screenX / box.width : screenY / box.height
      const distance = event.deltaMode === 1 ? event.deltaY * 30 : event.deltaY
      const speed = event.ctrlKey ? 0.01 : 0.002
      zoom(
        Math.exp(-Math.min(120, Math.max(-120, distance)) * speed),
        anchorX,
        anchorY,
      )
    }

    editor.addEventListener('wheel', handleWheel, { passive: false })
    return () => editor.removeEventListener('wheel', handleWheel)
  }, [rotated, zoom])

  function localPoint(event: PointerEvent<HTMLElement>): Point {
    const box = editorRef.current!.getBoundingClientRect()
    const screenX = event.clientX - box.left
    const screenY = event.clientY - box.top
    return rotated
      ? { x: screenY, y: box.width - screenX }
      : { x: screenX, y: screenY }
  }

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || pointersRef.current.size >= 2) return
    event.currentTarget.setPointerCapture(event.pointerId)
    pointersRef.current.set(event.pointerId, localPoint(event))
    setDragging(true)
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    const pointers = pointersRef.current
    const previous = pointers.get(event.pointerId)
    if (!previous) return

    const next = localPoint(event)
    const other = [...pointers].find(([id]) => id !== event.pointerId)?.[1]
    pointers.set(event.pointerId, next)

    if (!other) {
      pan(next.x - previous.x, next.y - previous.y)
      return
    }

    const previousDistance = Math.max(
      10,
      Math.hypot(previous.x - other.x, previous.y - other.y),
    )
    const nextDistance = Math.max(10, Math.hypot(next.x - other.x, next.y - other.y))
    const box = editorRef.current!.getBoundingClientRect()
    const width = rotated ? box.height : box.width
    const height = rotated ? box.width : box.height
    zoom(
      nextDistance / previousDistance,
      (next.x + other.x) / 2 / width,
      (next.y + other.y) / 2 / height,
    )
    pan((next.x - previous.x) / 2, (next.y - previous.y) / 2)
  }

  function handlePointerEnd(event: PointerEvent<HTMLDivElement>) {
    pointersRef.current.delete(event.pointerId)
    if (pointersRef.current.size === 0) setDragging(false)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.metaKey || event.ctrlKey || event.altKey) return
    const distance = event.shiftKey ? 32 : 8
    const screenPan = (x: number, y: number) =>
      rotated ? pan(y, -x) : pan(x, y)
    const actions: Record<string, () => void> = {
      ArrowLeft: () => screenPan(-distance, 0),
      ArrowRight: () => screenPan(distance, 0),
      ArrowUp: () => screenPan(0, -distance),
      ArrowDown: () => screenPan(0, distance),
      '+': () => zoom(1.1, 0.5, 0.5),
      '=': () => zoom(1.1, 0.5, 0.5),
      '-': () => zoom(1 / 1.1, 0.5, 0.5),
    }
    const action = actions[event.key]
    if (!action) return
    event.preventDefault()
    action()
  }

  function beginResize(event: PointerEvent<HTMLSpanElement>, corner: Corner) {
    event.stopPropagation()
    if (event.button !== 0 || resizeRef.current) return
    const box = editorRef.current!.getBoundingClientRect()
    const center = { x: box.left + box.width / 2, y: box.top + box.height / 2 }
    resizeRef.current = {
      pointerId: event.pointerId,
      distance: Math.max(10, Math.hypot(event.clientX - center.x, event.clientY - center.y)),
      frame: frameRef.current,
      anchor: OPPOSITE_ANCHOR[corner],
    }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function resize(event: PointerEvent<HTMLSpanElement>) {
    const gesture = resizeRef.current
    if (!gesture || gesture.pointerId !== event.pointerId) return

    const box = editorRef.current!.getBoundingClientRect()
    const center = { x: box.left + box.width / 2, y: box.top + box.height / 2 }
    const distance = Math.max(
      10,
      Math.hypot(event.clientX - center.x, event.clientY - center.y),
    )
    applyFrame(
      zoomCrop(
        gesture.frame,
        sourceWidth,
        sourceHeight,
        TARGET_ASPECT,
        Math.min(MAX_ZOOM, Math.max(1, gesture.frame.zoom * (distance / gesture.distance))),
        gesture.anchor.x,
        gesture.anchor.y,
      ),
    )
  }

  function endResize(event: PointerEvent<HTMLSpanElement>) {
    if (resizeRef.current?.pointerId === event.pointerId) resizeRef.current = null
  }

  return (
    <div
      ref={editorRef}
      className={`card-editor${rotated ? ' is-rotated' : ''}${dragging ? ' is-panning' : ''}`}
      tabIndex={0}
      role="group"
      aria-label="Photo crop. Drag to move, use the mouse wheel or pinch to zoom, or drag a corner handle to resize. Arrow keys move; plus and minus zoom."
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      onKeyDown={handleKeyDown}
    >
      <canvas
        ref={canvasRef}
        className="label-canvas"
        width={canvasWidth}
        height={canvasHeight}
        role="img"
        aria-label="Black and white thermal print preview"
      />
      {CORNERS.map((corner) => (
        <span
          key={corner}
          aria-hidden="true"
          className={`crop-handle crop-handle--${corner}`}
          onPointerDown={(event) => beginResize(event, corner)}
          onPointerMove={resize}
          onPointerUp={endResize}
          onPointerCancel={endResize}
        />
      ))}
    </div>
  )
}
