import {
  useEffect,
  useMemo,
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
import {
  CARD_HEIGHT_MM,
  CARD_WIDTH_MM,
  cardPixelSize,
  renderThermalCard,
  type DitherMode,
} from './thermal'

type Stock = '4x6' | '4x3'
type Dpi = '203' | '300'

interface LoadedPhoto {
  image: HTMLImageElement
  name: string
}

const STOCK_OPTIONS = [
  { value: '4x6', label: '4 × 6' },
  { value: '4x3', label: '4 × 3' },
] as const

const DPI_OPTIONS = [
  { value: '203', label: '203 dpi' },
  { value: '300', label: '300 dpi' },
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
  const [dpi, setDpi] = useState<Dpi>('203')
  const [zoom, setZoom] = useState(DEFAULTS.zoom)
  const [offsetX, setOffsetX] = useState(DEFAULTS.offsetX)
  const [offsetY, setOffsetY] = useState(DEFAULTS.offsetY)
  const [brightness, setBrightness] = useState(DEFAULTS.brightness)
  const [contrast, setContrast] = useState(DEFAULTS.contrast)
  const [dither, setDither] = useState<DitherMode>(DEFAULTS.dither)
  const [dragging, setDragging] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)

  const pixels = useMemo(() => cardPixelSize(Number(dpi)), [dpi])
  const stockHeight = stock === '4x6' ? 6 : 3

  useEffect(() => {
    const pageStyle =
      document.querySelector<HTMLStyleElement>('#print-page-size') ??
      document.createElement('style')
    pageStyle.id = 'print-page-size'
    pageStyle.textContent = `@page { size: 4in ${stockHeight}in; margin: 0; }`
    document.head.append(pageStyle)
  }, [stockHeight])

  useEffect(() => {
    if (!photo || !canvas.current) return

    renderThermalCard(
      photo.image,
      photo.image.naturalWidth,
      photo.image.naturalHeight,
      canvas.current,
      {
        dpi: Number(dpi),
        zoom,
        offsetX,
        offsetY,
        brightness,
        contrast,
        dither,
      },
    )
  }, [brightness, contrast, dither, dpi, offsetX, offsetY, photo, zoom])

  async function loadPhoto(file: File) {
    if (!file.type.startsWith('image/')) {
      setError('Choose an image file, such as a JPEG, PNG, or WebP.')
      return
    }

    try {
      const image = await openImage(file)
      setPhoto({ image, name: file.name })
      setZoom(DEFAULTS.zoom)
      setOffsetX(DEFAULTS.offsetX)
      setOffsetY(DEFAULTS.offsetY)
      setError(null)
    } catch (loadError) {
      setError(
        loadError instanceof Error ? loadError.message : 'This image could not be opened.',
      )
    }
  }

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

  function printLabel() {
    if (!photo) return
    window.print()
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
      URL.revokeObjectURL(url)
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
                  {photo ? photo.name : 'JPEG, PNG, WebP, or AVIF'}
                </Text>
              </section>

              <section className="control-section">
                <Heading level={2}>Paper and printer</Heading>
                <label className="control-label">Label stock</label>
                <SegmentedControl<Stock>
                  aria-label="Label stock"
                  color="purple"
                  value={stock}
                  onValueChange={setStock}
                  options={STOCK_OPTIONS}
                  sketchIn
                />
                <label className="control-label">Printer detail</label>
                <SegmentedControl<Dpi>
                  aria-label="Printer detail"
                  color="teal"
                  value={dpi}
                  onValueChange={setDpi}
                  options={DPI_OPTIONS}
                  sketchIn
                />
              </section>

              <section className="control-section">
                <div className="section-heading">
                  <Heading level={2}>Frame the card</Heading>
                  <Badge color="yellow">
                    {CARD_WIDTH_MM} × {CARD_HEIGHT_MM} mm
                  </Badge>
                </div>
                <Slider<number>
                  label="Zoom"
                  min={1}
                  max={2}
                  step={0.01}
                  value={zoom}
                  onValueChange={setZoom}
                  showValue
                  sketchIn
                  disabled={!photo}
                  getAriaValueText={(_, value) => `${Math.round(value * 100)} percent`}
                />
                <Slider<number>
                  label="Move left / right"
                  min={-100}
                  max={100}
                  value={offsetX}
                  onValueChange={setOffsetX}
                  showValue
                  disabled={!photo}
                />
                <Slider<number>
                  label="Move up / down"
                  min={-100}
                  max={100}
                  value={offsetY}
                  onValueChange={setOffsetY}
                  showValue
                  disabled={!photo}
                />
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
                  The black outline is the exact edge of a standard Yoto card.
                </Text>
              </div>
              <Badge color="purple">
                {stock === '4x6' ? '4 × 6 inch stock' : '4 × 3 inch stock'}
              </Badge>
            </div>

            {error ? (
              <Callout tone="error" title="Photo not loaded">
                {error}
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
              {photo ? null : (
                <div className="empty-card">
                  <Icon name="upload" size={42} />
                  <strong>Drop a photo here</strong>
                  <span>or use the button on the left</span>
                </div>
              )}
              <canvas
                ref={canvas}
                className="label-canvas"
                width={pixels.width}
                height={pixels.height}
                hidden={!photo}
                role="img"
                aria-label="Black and white thermal print preview"
              />
              <span className="sheet-size">{stock.replace('x', ' × ')} in</span>
            </div>

            <div className="preview-actions">
              <Button color="pink" size="lg" onClick={printLabel} disabled={!photo}>
                <Icon name="copy" /> Print label
              </Button>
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

            <Callout tone="info" title="Print at actual size" className="print-note">
              In the print dialog, choose 100% scale and no margins. The app already centers the
              {stock === '4x6' ? ' 3.37 × 2.13 inch card on 4 × 6 stock.' : ' 3.37 × 2.13 inch card on 4 × 3 stock.'}
            </Callout>
          </section>
        </div>
      </main>
    </Crayons>
  )
}

export default App
