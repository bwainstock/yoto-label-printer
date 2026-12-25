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
  Banner,
  Button,
  Callout,
  Card,
  Crayons,
  Heading,
  Icon,
  Input,
  SegmentedControl,
  Slider,
  Text,
} from 'crayons.css'
import 'crayons.css/styles.css'
import './App.css'
import { CardEditor } from './components/CardEditor'
import { Dock, type DockItem } from './components/Dock'
import { useKeyboardInset } from './hooks/useKeyboardInset'
import { useMediaQuery } from './hooks/useMediaQuery'
import { usePrinter } from './hooks/usePrinter'
import { canvasToBitmap } from './printer/bitmap'
import {
  buildLabelPdf,
  composeLabel,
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
import { titleFont, type TitlePlace } from './title'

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

const TITLE_PLACE_OPTIONS = [
  { value: 'top', label: 'Top' },
  { value: 'bottom', label: 'Bottom' },
] as const

const DEFAULTS = {
  zoom: 1,
  offsetX: 0,
  offsetY: 0,
  brightness: 0,
  contrast: 12,
  dither: 'photo' as DitherMode,
}

// The preview keeps the card upright, so 4 × 3 stock stands on its 3-inch edge.
const RULER_MARKS: Record<Stock, readonly string[]> = {
  '4x6': ['0', '1', '2', '3', '4 in'],
  '4x3': ['0', '1', '2', '3 in'],
}

const PAPER_SIZE_HINT: Record<Stock, string> = {
  '4x6': '4 × 6 inch (102 × 152 mm)',
  '4x3': '4 × 3 inch (102 × 76 mm)',
}

// Phones, tablets held upright, and phones on their side.
const COMPACT_QUERY = '(max-width: 58rem), (max-height: 30rem)'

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
  const base = name.replace(/[^a-z0-9]+/gi, '-')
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
  const [title, setTitle] = useState('')
  const [titlePlace, setTitlePlace] = useState<TitlePlace>('bottom')
  const [heat, setHeat] = useState(8)
  const [dragging, setDragging] = useState(false)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [sharing] = useState(prefersSharing)
  const [appleMobile] = useState(isAppleMobile)
  const noticeRef = useRef<HTMLDivElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)

  const setError = useCallback(
    (text: string | null) => setNotice(text ? { tone: 'error', text } : null),
    [],
  )

  const handlePrinterLost = useCallback(() => {
    setError('The printer disconnected. Check that it is on and close by.')
  }, [setError])
  const printer = usePrinter(handlePrinterLost)
  const canPrint = printer.status !== 'unsupported'
  const compact = useMediaQuery(COMPACT_QUERY)
  useKeyboardInset()

  const cardTitle = title.trim()
  const hasCard = photo !== null || cardTitle !== ''
  const cardName = photo ? photo.name.replace(/\.[^.]+$/, '') : cardTitle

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
    if (!hasCard) return

    const draw = () => {
      if (!canvas.current) return
      renderThermalCard(photo?.image ?? null, canvas.current, {
        dpi: PRINTER_DPI,
        zoom,
        offsetX,
        offsetY,
        brightness,
        contrast,
        dither,
        title: cardTitle,
        titlePlace,
      })
    }
    draw()

    // The lettering may still be downloading the first time a title is typed.
    const font = titleFont(48)
    if (!cardTitle || document.fonts.check(font, cardTitle)) return
    let stale = false
    void document.fonts.load(font, cardTitle).then(
      () => {
        if (!stale) draw()
      },
      () => undefined,
    )
    return () => {
      stale = true
    }
  }, [
    brightness,
    cardTitle,
    contrast,
    dither,
    hasCard,
    offsetX,
    offsetY,
    photo,
    titlePlace,
    zoom,
  ])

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
    if (!hasCard || !canvas.current) return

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
    if (!hasCard || !canvas.current) return

    setError(null)
    try {
      const label = composeLabel(canvasToBitmap(canvas.current), stock, PRINTER_DPI)
      const name = safeFileName(cardName, `label-${stock}.pdf`)
      void saveFile(
        new File([buildLabelPdf(label, stock)], name, { type: 'application/pdf' }),
      )
    } catch {
      setError('The label PDF could not be created.')
    }
  }

  function savePng() {
    if (!hasCard || !canvas.current) return

    canvas.current.toBlob((blob) => {
      if (!blob) {
        setError('The label PNG could not be created.')
        return
      }

      void saveFile(
        new File([blob], safeFileName(cardName, 'card.png'), { type: 'image/png' }),
      )
    }, 'image/png')
  }

  const sizeControl = (
    <SegmentedControl<Stock>
      aria-label="Label size"
      className="stock-options"
      color="purple"
      value={stock}
      onValueChange={setStock}
      options={STOCK_OPTIONS}
      sketchIn
    />
  )

  const titleControls = (
    <>
      <Input
        className="title-input"
        aria-label="Title"
        placeholder={compact ? 'Title' : undefined}
        value={title}
        maxLength={60}
        autoFocus={compact}
        autoComplete="off"
        enterKeyHint="done"
        onChange={(event) => setTitle(event.currentTarget.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.currentTarget.blur()
        }}
      />
      {photo && cardTitle ? (
        <SegmentedControl<TitlePlace>
          aria-label="Title position"
          className="stock-options"
          color="purple"
          value={titlePlace}
          onValueChange={setTitlePlace}
          options={TITLE_PLACE_OPTIONS}
          sketchIn
        />
      ) : null}
    </>
  )

  const heatControl = (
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
  )

  const tuneControls = (
    <>
      <SegmentedControl<DitherMode>
        aria-label="Dot style"
        className="dither-options"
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
    </>
  )

  const recenterButton = (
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
      <Icon name="undo" /> Recenter
    </Button>
  )

  const resetButton = (
    <Button variant="ghost" onClick={resetTuning} disabled={!photo}>
      <Icon name="undo" /> Reset
    </Button>
  )

  const printButton =
    printer.status === 'unsupported' ? (
      <Button color="pink" size="lg" onClick={savePdf} disabled={!hasCard}>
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
        disabled={!hasCard}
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
    )

  const pngButton = (
    <Button
      color="purple"
      variant="outline"
      size="lg"
      onClick={savePng}
      disabled={!hasCard}
    >
      <Icon name="download" /> Card PNG
    </Button>
  )

  const printerActions =
    printer.status === 'ready' ? (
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
    ) : null

  const printerBadge = (
    <Badge color={printer.status === 'ready' ? 'green' : 'graphite'}>
      <Icon name={printer.status === 'ready' ? 'check' : 'wave'} />
      {printer.status === 'ready' ? printer.name : 'Nelko disconnected'}
    </Badge>
  )

  const printHelp = appleMobile
    ? `Tap Share label, open it in Shipping Printer Pro, and set the paper to ${PAPER_SIZE_HINT[stock]}.`
    : `Open this page in Chrome or Edge, or save the PDF and print it at 100% on ${PAPER_SIZE_HINT[stock]} paper.`

  const noticeArea = (
    <div ref={noticeRef} className="notice" aria-live="polite">
      {notice ? (
        <Banner
          tone={notice.tone}
          title={notice.tone === 'error' ? 'Something went wrong' : 'Print sent'}
          onDismiss={() => setNotice(null)}
        >
          {notice.text}
        </Banner>
      ) : null}
    </div>
  )

  const dockItems: DockItem[] = [
    {
      id: 'photo',
      label: 'Photo',
      icon: <Icon name="upload" />,
      onSelect: choosePhoto,
    },
    {
      id: 'title',
      label: 'Title',
      icon: <Icon name="pencil" />,
      panel: titleControls,
    },
    {
      id: 'size',
      label: 'Size',
      icon: <span className={`size-icon size-icon--${stock}`} aria-hidden="true" />,
      panel: sizeControl,
    },
    {
      id: 'adjust',
      label: 'Adjust',
      icon: <Icon name="settings" />,
      disabled: !photo,
      panel: (
        <>
          {tuneControls}
          <div className="dock-row">
            {recenterButton}
            {resetButton}
          </div>
        </>
      ),
    },
    {
      id: 'print',
      label: canPrint ? 'Print' : sharing ? 'Share' : 'Save',
      icon: <Icon name={canPrint ? 'bolt' : sharing ? 'external' : 'download'} />,
      accent: true,
      disabled: !hasCard,
      panel: (
        <>
          {canPrint ? heatControl : <Text>{printHelp}</Text>}
          <div className="dock-row">
            {printButton}
            {pngButton}
          </div>
          {printerActions}
        </>
      ),
    },
  ]

  return (
    <Crayons color="blue">
      <main className={compact ? 'compact-shell' : 'app-shell'}>
        <Heading level={1} className="visually-hidden">
          Yoto label maker
        </Heading>
        <input
          ref={fileInput}
          className="visually-hidden"
          type="file"
          tabIndex={-1}
          aria-hidden="true"
          accept="image/jpeg,image/png,image/webp,image/avif"
          onChange={handleFileChange}
        />

        {compact ? null : (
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
              {photo ? <Text className="file-name">{photo.name}</Text> : null}
            </section>

            <section className="control-section" aria-labelledby="title-title">
              <Heading id="title-title" level={2}>
                Title
              </Heading>
              {titleControls}
            </section>

            <section className="control-section" aria-labelledby="paper-title">
              <div className="section-heading">
                <Heading id="paper-title" level={2}>
                  Label size
                </Heading>
                {canPrint ? printerBadge : null}
              </div>
              {sizeControl}
              {canPrint ? heatControl : null}
            </section>
          </Card>
        )}

        {/* Keeps its place in both layouts so turning a phone never resets the canvas. */}
        <section className="preview-panel" aria-labelledby="preview-title">
          <Heading id="preview-title" level={2} className="visually-hidden">
            Print preview
          </Heading>

          <div className={`stock stock--${stock}`}>
            <div className="mat-ruler" aria-hidden="true">
              {RULER_MARKS[stock].map((mark) => (
                <span key={mark}>{mark}</span>
              ))}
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
                  frame={{ zoom, offsetX, offsetY }}
                  onFrame={applyFrame}
                />
              ) : hasCard ? (
                <div className="title-card">
                  <canvas
                    ref={canvas}
                    className="label-canvas"
                    width={CARD_PIXELS.width}
                    height={CARD_PIXELS.height}
                    role="img"
                    aria-label="Black and white thermal print preview"
                  />
                </div>
              ) : (
                <button
                  type="button"
                  className="empty-card"
                  onClick={choosePhoto}
                >
                  <Icon name="upload" size={36} />
                  <strong>Add a photo</strong>
                  {compact ? null : <span>Choose, drop, or paste</span>}
                </button>
              )}
              <span className="sheet-size">{stock.replace('x', ' × ')} in</span>
            </div>
          </div>

          {compact ? null : (
            <>
              <div className="preview-actions">
                {printButton}
                {pngButton}
              </div>
              {printerActions}
              {noticeArea}
            </>
          )}
        </section>

        {compact ? (
          <Dock items={dockItems} notice={noticeArea} />
        ) : (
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
              <Text className="frame-hint">Drag to move. Pinch or scroll to zoom.</Text>
              {recenterButton}
            </section>

            <section className="control-section" aria-labelledby="tune-title">
              <Heading id="tune-title" level={2}>
                Tune for thermal paper
              </Heading>
              {tuneControls}
              {resetButton}
            </section>
          </Card>
        )}

        {compact || canPrint ? null : (
          <Callout tone="info" title="How to print" className="print-note">
            {printHelp}
          </Callout>
        )}
      </main>
    </Crayons>
  )
}

export default App
