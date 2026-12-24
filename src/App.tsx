import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from 'react'
import {
  Badge,
  Button,
  Callout,
  Card,
  Crayons,
  Heading,
  Icon,
  SegmentedControl,
  Slider,
  Text,
} from 'crayons.css'
import 'crayons.css/styles.css'
import './App.css'
import { CardEditor } from './components/CardEditor'
import { usePrinter } from './hooks/usePrinter'
import { canvasToBitmap, rotateClockwise } from './printer/bitmap'
import {
  buildTsplJob,
  centeredPrintSettings,
  type Stock,
} from './printer/tspl'
import {
  CARD_HEIGHT_MM,
  CARD_WIDTH_MM,
  cardPixelSize,
  renderThermalCard,
  type CropFrame,
  type DitherMode,
} from './thermal'

interface LoadedPhoto {
  image: HTMLImageElement
  name: string
}

const STOCK_OPTIONS = [
  { value: '4x6', label: '4 × 6' },
  { value: '4x3', label: '4 × 3' },
] as const

const DITHER_OPTIONS = [
  { value: 'photo', label: 'Photo' },
  { value: 'clean', label: 'Clean' },
  { value: 'pattern', label: 'Pattern' },
  { value: 'bold', label: 'Bold' },
] as const

const DEFAULTS = {
  zoom: 1,
  offsetX: 0,
  offsetY: 0,
  brightness: 0,
  contrast: 12,
  dither: 'photo' as DitherMode,
}

const PRINTER_DPI = 203
const CARD_PIXELS = cardPixelSize(PRINTER_DPI)

function openImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const image = new Image()

    image.onload = () => {
      URL.revokeObjectURL(url)
      resolve(image)
    }
    image.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('This image could not be opened. Try a JPEG, PNG, or WebP file.'))
    }
    image.src = url
  })
}

function safeFileName(name: string): string {
  const base = name.replace(/\.[^.]+$/, '').replace(/[^a-z0-9]+/gi, '-')
  return `${base.replace(/^-|-$/g, '') || 'yoto-card'}-label.png`
}

function App() {
  const [photo, setPhoto] = useState<LoadedPhoto | null>(null)
  const [stock, setStock] = useState<Stock>('4x6')
  const [zoom, setZoom] = useState(DEFAULTS.zoom)
  const [offsetX, setOffsetX] = useState(DEFAULTS.offsetX)
  const [offsetY, setOffsetY] = useState(DEFAULTS.offsetY)
  const [brightness, setBrightness] = useState(DEFAULTS.brightness)
  const [contrast, setContrast] = useState(DEFAULTS.contrast)
  const [dither, setDither] = useState<DitherMode>(DEFAULTS.dither)
  const [heat, setHeat] = useState(8)
  const [dragging, setDragging] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)

  const handlePrinterLost = useCallback(() => {
    setError('The printer disconnected. Check that it is on and close by.')
  }, [])
  const printer = usePrinter(handlePrinterLost)
  const applyFrame = useCallback((frame: CropFrame) => {
    setZoom(frame.zoom)
    setOffsetX(frame.offsetX)
    setOffsetY(frame.offsetY)
  }, [])

  const loadPhoto = useCallback(async (file: File) => {
    if (!file.type.startsWith('image/')) {
      setError('Choose or paste an image, such as a JPEG, PNG, or WebP.')
      return
    }

    try {
      const image = await openImage(file)
      setPhoto({ image, name: file.name || 'Pasted image' })
      setZoom(DEFAULTS.zoom)
      setOffsetX(DEFAULTS.offsetX)
      setOffsetY(DEFAULTS.offsetY)
      setError(null)
      setMessage(null)
    } catch (loadError) {
      setError(
        loadError instanceof Error ? loadError.message : 'This image could not be opened.',
      )
    }
  }, [])

  useEffect(() => {
    if (!photo || !canvas.current) return

    renderThermalCard(
      photo.image,
      photo.image.naturalWidth,
      photo.image.naturalHeight,
      canvas.current,
      {
        dpi: PRINTER_DPI,
        zoom,
        offsetX,
        offsetY,
        brightness,
        contrast,
        dither,
      },
    )
  }, [brightness, contrast, dither, offsetX, offsetY, photo, zoom])

  useEffect(() => {
    const handlePaste = (event: ClipboardEvent) => {
      const imageItem = Array.from(event.clipboardData?.items ?? []).find(
        (item) => item.kind === 'file' && item.type.startsWith('image/'),
      )
      const file = imageItem?.getAsFile()
      if (!file) return

      event.preventDefault()
      void loadPhoto(file)
    }

    window.addEventListener('paste', handlePaste)
    return () => window.removeEventListener('paste', handlePaste)
  }, [loadPhoto])

  function choosePhoto() {
    fileInput.current?.click()
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (file) void loadPhoto(file)
    event.target.value = ''
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    setDragging(false)
    const file = event.dataTransfer.files[0]
    if (file) void loadPhoto(file)
  }

  function resetEdits() {
    setZoom(DEFAULTS.zoom)
    setOffsetX(DEFAULTS.offsetX)
    setOffsetY(DEFAULTS.offsetY)
    setBrightness(DEFAULTS.brightness)
    setContrast(DEFAULTS.contrast)
    setDither(DEFAULTS.dither)
  }

  async function connect(another = false) {
    setError(null)
    setMessage(null)
    try {
      await printer.connect(another)
    } catch (connectError) {
      setError(
        connectError instanceof Error
          ? connectError.message
          : 'The printer could not be connected.',
      )
    }
  }

  async function printLabel() {
    if (!photo || !canvas.current) return

    setError(null)
    setMessage(null)
    try {
      const card = canvasToBitmap(canvas.current)
      const bitmap = stock === '4x3' ? rotateClockwise(card) : card
      const settings = centeredPrintSettings(bitmap, stock, PRINTER_DPI, heat)
      const printError = await printer.print(buildTsplJob(bitmap, settings))
      if (printError) {
        setError(printError.message)
        return
      }
      setMessage(`Label sent to ${printer.name ?? 'PL70e-BT'}.`)
    } catch (printError) {
      setError(
        printError instanceof Error ? printError.message : 'The label could not be printed.',
      )
    }
  }

  function saveLabel() {
    if (!photo || !canvas.current) return

    canvas.current.toBlob((blob) => {
      if (!blob) {
        setError('The label PNG could not be created.')
        return
      }

      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = safeFileName(photo.name)
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 0)
    }, 'image/png')
  }

  return (
    <Crayons color="blue">
      <main className="app-shell">
        <header className="app-header">
          <div className="brand-card" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
          <div className="title-block">
            <Heading level={1}>Yoto label maker</Heading>
            <Text>Turn one photo into a card-sized label that is ready to cut.</Text>
          </div>
          <Badge color="green" className="privacy-badge">
            <Icon name="lock" /> Photos stay on this device
          </Badge>
        </header>

        <div className="workspace">
          <aside className="controls" aria-label="Label controls">
            <Card tape className="control-sheet">
              <section className="control-section">
                <div className="section-heading">
                  <Heading level={2}>Choose a photo</Heading>
                  {photo ? <Badge color="green">Ready</Badge> : null}
                </div>
                <Button color="pink" size="lg" onClick={choosePhoto}>
                  <Icon name="upload" /> {photo ? 'Choose another photo' : 'Choose photo'}
                </Button>
                <input
                  ref={fileInput}
                  className="visually-hidden"
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/avif"
                  onChange={handleFileChange}
                />
                <Text className="file-name">
                  {photo ? photo.name : 'Choose, drop, or paste an image'}
                </Text>
              </section>

              <section className="control-section">
                <div className="section-heading">
                  <Heading level={2}>Paper and printer</Heading>
                  <Badge color={printer.status === 'ready' ? 'green' : 'graphite'}>
                    <Icon name={printer.status === 'ready' ? 'check' : 'wave'} />
                    {printer.status === 'ready'
                      ? printer.name
                      : printer.status === 'unsupported'
                        ? 'Bluetooth unavailable'
                        : 'Nelko disconnected'}
                  </Badge>
                </div>
                <label className="control-label">Label stock</label>
                <SegmentedControl<Stock>
                  aria-label="Label stock"
                  color="purple"
                  value={stock}
                  onValueChange={setStock}
                  options={STOCK_OPTIONS}
                  sketchIn
                />
                <Text>
                  PL70e-BT · 203 dpi · portrait card
                  {stock === '4x3' ? ' · rotated on stock to fit' : ''}
                </Text>
                <Slider<number>
                  label="Printer heat"
                  min={0}
                  max={15}
                  step={1}
                  value={heat}
                  onValueChange={setHeat}
                  showValue
                  sketchIn
                  disabled={printer.status === 'printing'}
                />
              </section>

              <section className="control-section">
                <div className="section-heading">
                  <Heading level={2}>Frame the card</Heading>
                  <Badge color="yellow">
                    {CARD_WIDTH_MM} × {CARD_HEIGHT_MM} mm
                  </Badge>
                </div>
                <Text className="frame-hint">
                  Drag the image to move it. Scroll or pinch to zoom. Drag a corner
                  handle to resize the crop.
                </Text>
                <Button
                  variant="ghost"
                  disabled={!photo}
                  onClick={() =>
                    applyFrame({
                      zoom: DEFAULTS.zoom,
                      offsetX: DEFAULTS.offsetX,
                      offsetY: DEFAULTS.offsetY,
                    })
                  }
                >
                  <Icon name="undo" /> Recenter crop
                </Button>
              </section>

              <section className="control-section">
                <Heading level={2}>Tune for thermal paper</Heading>
                <label className="control-label">Dot style</label>
                <SegmentedControl<DitherMode>
                  aria-label="Dot style"
                  color="graphite"
                  value={dither}
                  onValueChange={setDither}
                  options={DITHER_OPTIONS}
                  sketchIn
                  disabled={!photo}
                />
                <Slider<number>
                  label="Brightness"
                  min={-40}
                  max={40}
                  value={brightness}
                  onValueChange={setBrightness}
                  showValue
                  disabled={!photo}
                />
                <Slider<number>
                  label="Contrast"
                  min={-40}
                  max={60}
                  value={contrast}
                  onValueChange={setContrast}
                  showValue
                  disabled={!photo}
                />
                <Button variant="ghost" onClick={resetEdits} disabled={!photo}>
                  <Icon name="undo" /> Reset adjustments
                </Button>
              </section>
            </Card>
          </aside>

          <section className="preview-panel" aria-labelledby="preview-title">
            <div className="preview-toolbar">
              <div>
                <Heading id="preview-title" level={2}>
                  Cut preview
                </Heading>
                <Text>
                  {stock === '4x3'
                    ? 'The preview is rotated exactly as the Nelko prints it on 4 × 3 stock.'
                    : 'The black outline is the exact edge of a standard Yoto card.'}
                </Text>
              </div>
              <Badge color="purple">
                {stock === '4x6' ? '4 × 6 inch stock' : '4 × 3 inch stock'}
              </Badge>
            </div>

            {error ? (
              <Callout tone="error" title="Action failed">
                {error}
              </Callout>
            ) : null}
            {message ? (
              <Callout tone="success" title="Print sent">
                {message}
              </Callout>
            ) : null}

            <div className="mat-ruler" aria-hidden="true">
              <span>0</span>
              <span>1</span>
              <span>2</span>
              <span>3</span>
              <span>4 in</span>
            </div>

            <div
              className={`sheet sheet--${stock}${dragging ? ' is-dragging' : ''}`}
              onDragEnter={(event) => {
                event.preventDefault()
                setDragging(true)
              }}
              onDragOver={(event) => event.preventDefault()}
              onDragLeave={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                  setDragging(false)
                }
              }}
              onDrop={handleDrop}
            >
              <div className="registration-mark registration-mark--top" aria-hidden="true" />
              <div className="registration-mark registration-mark--bottom" aria-hidden="true" />
              {photo ? (
                <CardEditor
                  canvasRef={canvas}
                  canvasWidth={CARD_PIXELS.width}
                  canvasHeight={CARD_PIXELS.height}
                  sourceWidth={photo.image.naturalWidth}
                  sourceHeight={photo.image.naturalHeight}
                  rotated={stock === '4x3'}
                  frame={{ zoom, offsetX, offsetY }}
                  onFrame={applyFrame}
                />
              ) : (
                <div className="empty-card">
                  <Icon name="upload" size={42} />
                  <strong>Drop or paste a photo</strong>
                  <span>or choose one from your device</span>
                </div>
              )}
              <span className="sheet-size">{stock.replace('x', ' × ')} in</span>
            </div>

            <div className="preview-actions">
              {printer.status === 'unsupported' ? (
                <Button color="graphite" size="lg" disabled>
                  <Icon name="warning" /> Bluetooth unavailable
                </Button>
              ) : printer.status === 'printing' ? (
                <Button color="pink" size="lg" loading disabled>
                  Printing {Math.round(printer.progress * 100)}%
                </Button>
              ) : printer.status === 'ready' ? (
                <Button
                  color="pink"
                  size="lg"
                  onClick={() => void printLabel()}
                  disabled={!photo}
                >
                  <Icon name="bolt" /> Print on Nelko
                </Button>
              ) : (
                <Button
                  color="pink"
                  size="lg"
                  loading={printer.status === 'connecting'}
                  onClick={() => void connect(false)}
                >
                  <Icon name="wave" />
                  {printer.status === 'connecting' ? 'Connecting' : 'Connect Nelko printer'}
                </Button>
              )}
              <Button
                color="purple"
                variant="outline"
                size="lg"
                onClick={saveLabel}
                disabled={!photo}
              >
                <Icon name="download" /> Save PNG
              </Button>
            </div>

            {printer.status === 'ready' ? (
              <div className="printer-actions">
                <Button size="sm" variant="ghost" onClick={() => void connect(true)}>
                  Switch printer
                </Button>
                <Button size="sm" variant="ghost" onClick={printer.disconnect}>
                  Disconnect
                </Button>
              </div>
            ) : null}

            <Callout
              tone={printer.status === 'unsupported' ? 'warning' : 'info'}
              title="Direct Nelko printing"
              className="print-note"
            >
              {printer.status === 'unsupported'
                ? 'Open this page in a browser with Web Bluetooth support, such as Chrome or Edge.'
                : `Power on the PL70e-BT, connect once, then print. The app sends the 203 dpi raster directly over Bluetooth—there is no system print dialog.${stock === '4x3' ? ' The portrait card is rotated on the stock so it fits within one label.' : ''}`}
            </Callout>
          </section>
        </div>
      </main>
    </Crayons>
  )
}

export default App
