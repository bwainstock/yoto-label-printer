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
import { canvasToBitmap } from './printer/bitmap'
import {
  buildLabelPdf,
  composeLabel,
  isRotatedOnStock,
  orientForStock,
} from './printer/label'
import { buildTsplJob, centeredPrintSettings, type Stock } from './printer/tspl'
import { isAppleMobile, prefersSharing, saveFile } from './saveFile'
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

interface Notice {
  tone: 'error' | 'success'
  text: string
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

const PAPER_SIZE_HINT: Record<Stock, string> = {
  '4x6': '4 × 6 inch (102 × 152 mm)',
  '4x3': '4 × 3 inch (102 × 76 mm)',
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

function safeFileName(name: string, suffix: string): string {
  const base = name.replace(/\.[^.]+$/, '').replace(/[^a-z0-9]+/gi, '-')
  return `${base.replace(/^-|-$/g, '') || 'yoto-card'}-${suffix}`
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
  const [notice, setNotice] = useState<Notice | null>(null)
  const [sharing] = useState(prefersSharing)
  const [appleMobile] = useState(isAppleMobile)
  const noticeRef = useRef<HTMLDivElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)

  const rotated = isRotatedOnStock(stock)
  const setError = useCallback(
    (text: string | null) => setNotice(text ? { tone: 'error', text } : null),
    [],
  )

  const handlePrinterLost = useCallback(() => {
    setError('The printer disconnected. Check that it is on and close by.')
  }, [setError])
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
    } catch (loadError) {
      setError(
        loadError instanceof Error ? loadError.message : 'This image could not be opened.',
      )
    }
  }, [setError])

  useEffect(() => {
    if (notice) noticeRef.current?.scrollIntoView({ block: 'nearest' })
  }, [notice])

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

  function resetTuning() {
    setBrightness(DEFAULTS.brightness)
    setContrast(DEFAULTS.contrast)
    setDither(DEFAULTS.dither)
  }

  async function connect(another = false) {
    setError(null)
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
    try {
      const bitmap = orientForStock(canvasToBitmap(canvas.current), stock)
      const settings = centeredPrintSettings(bitmap, stock, PRINTER_DPI, heat)
      const printError = await printer.print(buildTsplJob(bitmap, settings))
      if (printError) {
        setError(printError.message)
        return
      }
      setNotice({
        tone: 'success',
        text: `Label sent to ${printer.name ?? 'PL70e-BT'}.`,
      })
    } catch (printError) {
      setError(
        printError instanceof Error ? printError.message : 'The label could not be printed.',
      )
    }
  }

  function savePdf() {
    if (!photo || !canvas.current) return

    setError(null)
    try {
      const label = composeLabel(canvasToBitmap(canvas.current), stock, PRINTER_DPI)
      const name = safeFileName(photo.name, `label-${stock}.pdf`)
      void saveFile(
        new File([buildLabelPdf(label, stock)], name, { type: 'application/pdf' }),
      )
    } catch {
      setError('The label PDF could not be created.')
    }
  }

  function savePng() {
    if (!photo || !canvas.current) return

    canvas.current.toBlob((blob) => {
      if (!blob) {
        setError('The label PNG could not be created.')
        return
      }

      void saveFile(
        new File([blob], safeFileName(photo.name, 'card.png'), { type: 'image/png' }),
      )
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
          <Card tape className="control-sheet setup">
            <section className="control-section" aria-labelledby="photo-title">
              <div className="section-heading">
                <Heading id="photo-title" level={2}>
                  Choose a photo
                </Heading>
                {photo ? <Badge color="green">Ready</Badge> : null}
              </div>
              <Button color="pink" size="lg" onClick={choosePhoto}>
                <Icon name="upload" /> {photo ? 'Change photo' : 'Choose photo'}
              </Button>
              <input
                ref={fileInput}
                className="visually-hidden"
                type="file"
                tabIndex={-1}
                aria-hidden="true"
                accept="image/jpeg,image/png,image/webp,image/avif"
                onChange={handleFileChange}
              />
              {photo ? <Text className="file-name">{photo.name}</Text> : null}
            </section>

            <section className="control-section" aria-labelledby="paper-title">
              <div className="section-heading">
                <Heading id="paper-title" level={2}>
                  Label size
                </Heading>
                {printer.status === 'unsupported' ? null : (
                  <Badge color={printer.status === 'ready' ? 'green' : 'graphite'}>
                    <Icon name={printer.status === 'ready' ? 'check' : 'wave'} />
                    {printer.status === 'ready' ? printer.name : 'Nelko disconnected'}
                  </Badge>
                )}
              </div>
              <SegmentedControl<Stock>
                aria-label="Label size"
                className="stock-options"
                color="purple"
                value={stock}
                onValueChange={setStock}
                options={STOCK_OPTIONS}
                sketchIn
              />
              {printer.status === 'unsupported' ? null : (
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
              )}
            </section>
          </Card>

          <section className="preview-panel" aria-labelledby="preview-title">
            <div className="preview-toolbar">
              <Heading id="preview-title" level={2}>
                Print preview
              </Heading>
              <Text>
                {rotated
                  ? 'The card is taller than 3 inches, so it prints sideways. Its top is on the right.'
                  : 'The card prints upright. Cut along the black outline.'}
              </Text>
            </div>

            <div className={`stock stock--${stock}`}>
              <div className="mat-ruler" aria-hidden="true">
                <span>0</span>
                <span>1</span>
                <span>2</span>
                <span>3</span>
                <span>4 in</span>
              </div>

              <div
                className={`sheet${dragging ? ' is-dragging' : ''}`}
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
                {photo ? (
                  <CardEditor
                    canvasRef={canvas}
                    canvasWidth={CARD_PIXELS.width}
                    canvasHeight={CARD_PIXELS.height}
                    sourceWidth={photo.image.naturalWidth}
                    sourceHeight={photo.image.naturalHeight}
                    rotated={rotated}
                    frame={{ zoom, offsetX, offsetY }}
                    onFrame={applyFrame}
                  />
                ) : (
                  <button
                    type="button"
                    className={`empty-card${rotated ? ' is-rotated' : ''}`}
                    onClick={choosePhoto}
                  >
                    <Icon name="upload" size={36} />
                    <strong>Add a photo</strong>
                    <span>Choose, drop, or paste</span>
                  </button>
                )}
                <span className="sheet-size">{stock.replace('x', ' × ')} in</span>
              </div>
            </div>

            <div className="preview-actions">
              {printer.status === 'unsupported' ? (
                <Button color="pink" size="lg" onClick={savePdf} disabled={!photo}>
                  <Icon name={sharing ? 'external' : 'download'} />
                  {sharing ? 'Share label' : 'Save PDF'}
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
                  <Icon name="bolt" /> Print label
                </Button>
              ) : (
                <Button
                  color="pink"
                  size="lg"
                  loading={printer.status === 'connecting'}
                  onClick={() => void connect(false)}
                >
                  <Icon name="wave" />
                  {printer.status === 'connecting' ? 'Connecting' : 'Connect printer'}
                </Button>
              )}
              <Button
                color="purple"
                variant="outline"
                size="lg"
                onClick={savePng}
                disabled={!photo}
              >
                <Icon name="download" /> Card PNG
              </Button>
            </div>

            {printer.status === 'ready' ? (
              <div className="printer-actions">
                <Button
                  size="sm"
                  color="purple"
                  variant="outline"
                  onClick={() => void connect(true)}
                >
                  Switch printer
                </Button>
                <Button
                  size="sm"
                  color="purple"
                  variant="outline"
                  onClick={printer.disconnect}
                >
                  Disconnect
                </Button>
              </div>
            ) : null}

            <div ref={noticeRef} className="notice" aria-live="polite">
              {notice ? (
                <Callout
                  tone={notice.tone}
                  title={notice.tone === 'error' ? 'Something went wrong' : 'Print sent'}
                >
                  {notice.text}
                </Callout>
              ) : null}
            </div>
          </section>

          <Card className="control-sheet adjust">
            <section className="control-section" aria-labelledby="frame-title">
              <div className="section-heading">
                <Heading id="frame-title" level={2}>
                  Frame the card
                </Heading>
                <Badge color="yellow">
                  {CARD_WIDTH_MM} × {CARD_HEIGHT_MM} mm
                </Badge>
              </div>
              <Text className="frame-hint">
                Drag the photo to move it. Pinch, scroll, or drag a corner to zoom.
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
                <Icon name="undo" /> Recenter photo
              </Button>
            </section>

            <section className="control-section" aria-labelledby="tune-title">
              <Heading id="tune-title" level={2}>
                Tune for thermal paper
              </Heading>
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
              <Button variant="ghost" onClick={resetTuning} disabled={!photo}>
                <Icon name="undo" /> Reset tuning
              </Button>
            </section>
          </Card>

          <Callout tone="info" title="How to print" className="print-note">
            {printer.status !== 'unsupported'
              ? 'Turn on the PL70e-BT, connect once, then print. The label goes straight to the printer over Bluetooth, with no print dialog.'
              : appleMobile
                ? `Safari and Chrome on iPhone can’t reach Bluetooth printers. Tap Share label, open it in Nelko’s Shipping Printer Pro app, and set the paper to ${PAPER_SIZE_HINT[stock]}.`
                : `This browser can’t reach Bluetooth printers. Use Chrome or Edge to print directly, or save the PDF and print it at 100% on ${PAPER_SIZE_HINT[stock]} paper.`}
          </Callout>
        </div>
      </main>
    </Crayons>
  )
}

export default App
