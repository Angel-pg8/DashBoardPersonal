import { forwardRef, useEffect, useImperativeHandle, useRef, useState, type CSSProperties, type MutableRefObject, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { resolveSheetDrag, sheetDragThreshold } from '../../lib/sheet'

const closeAnimationMs = 250
const releaseAnimationMs = 250

type SheetProps = {
  open: boolean
  title: string
  children: ReactNode
  onClose: () => void
  /** Devuelve false para cancelar el cierre (por ejemplo, si hay datos sin guardar). */
  onBeforeClose?: () => boolean
  /** Recibe el elemento que se desplaza; útil para subir el scroll desde fuera. */
  contentRef?: MutableRefObject<HTMLElement | null>
}

export type SheetHandle = { close: () => void }

export const Sheet = forwardRef<SheetHandle, SheetProps>(function Sheet({ open, title, children, onClose, onBeforeClose, contentRef }, ref): JSX.Element | null {
  const sheetRef = useRef<HTMLElement | null>(null)
  const [closing, setClosing] = useState(false)
  const [drag, setDrag] = useState<{ y: number; active: boolean } | null>(null)
  const dragStartY = useRef(0)
  const dragMoved = useRef(false)
  const dragActive = useRef(false)
  const dragLast = useRef<{ y: number; t: number } | null>(null)
  const dragVelocity = useRef(0)
  const dragBaseY = useRef(0)
  const closeTimer = useRef<number | null>(null)

  // Congela el fondo mientras el sheet está abierto (incluido Safari iOS) y lo restaura al cerrar.
  useEffect(() => {
    if (!open) return
    const scrollY = window.scrollY
    const { body } = document
    const previous = {
      overflow: body.style.overflow,
      position: body.style.position,
      top: body.style.top,
      left: body.style.left,
      right: body.style.right,
      width: body.style.width,
    }
    body.style.overflow = 'hidden'
    body.style.position = 'fixed'
    body.style.top = `-${scrollY}px`
    body.style.left = '0'
    body.style.right = '0'
    body.style.width = '100%'
    return () => {
      body.style.overflow = previous.overflow
      body.style.position = previous.position
      body.style.top = previous.top
      body.style.left = previous.left
      body.style.right = previous.right
      body.style.width = previous.width
      window.scrollTo(0, scrollY)
    }
  }, [open])

  useEffect(() => () => {
    if (closeTimer.current !== null) window.clearTimeout(closeTimer.current)
  }, [])

  function requestClose(): void {
    if (closing) return
    if (onBeforeClose && !onBeforeClose()) return
    setDrag(null)
    setClosing(true)
    closeTimer.current = window.setTimeout(() => {
      closeTimer.current = null
      setClosing(false)
      onClose()
    }, closeAnimationMs)
  }

  // Cierre programático (p. ej. al guardar): mismo camino que la ×, el fondo o la muesca.
  useImperativeHandle(ref, () => ({ close: requestClose }))

  // Posición visual actual del sheet (px desde su sitio). Agarrarlo a mitad
  // de la entrada, de una vuelta atrás o del cierre parte de aquí, sin saltos.
  function currentSheetOffsetY(): number {
    const node = sheetRef.current
    if (!node) return 0
    const transform = window.getComputedStyle(node).transform
    if (!transform || transform === 'none') return 0
    const parts = transform.match(/-?\d*\.?\d+(?:e[+-]?\d+)?/gi)
    if (!parts) return 0
    if (parts.length === 6) return Math.max(0, Number(parts[5]))
    if (parts.length === 16) return Math.max(0, Number(parts[13]))
    return 0
  }

  function onHandlePointerDown(event: ReactPointerEvent<HTMLDivElement>): void {
    if (dragActive.current) return
    event.currentTarget.setPointerCapture(event.pointerId)
    const baseY = currentSheetOffsetY()
    // Si venía cerrándose, el agarre cancela el cierre en curso.
    if (closeTimer.current !== null) {
      window.clearTimeout(closeTimer.current)
      closeTimer.current = null
    }
    if (closing) setClosing(false)
    dragBaseY.current = baseY
    dragStartY.current = event.clientY
    // Un sheet en vuelo no es un toque en la muesca: soltarlo quieto lo deja volver.
    dragMoved.current = baseY > 4
    dragActive.current = true
    dragLast.current = { y: event.clientY, t: event.timeStamp }
    dragVelocity.current = 0
    setDrag({ y: baseY, active: true })
  }

  function onHandlePointerMove(event: ReactPointerEvent<HTMLDivElement>): void {
    if (!dragActive.current) return
    if (dragLast.current && event.timeStamp > dragLast.current.t) {
      const inst = (event.clientY - dragLast.current.y) / (event.timeStamp - dragLast.current.t)
      dragVelocity.current = dragVelocity.current * 0.7 + inst * 0.3
      dragLast.current = { y: event.clientY, t: event.timeStamp }
    }
    const deltaY = event.clientY - dragStartY.current
    if (Math.abs(deltaY) > 4) dragMoved.current = true
    setDrag({ y: Math.max(0, dragBaseY.current + deltaY), active: true })
  }

  function releaseDrag(y: number): void {
    dragActive.current = false
    dragLast.current = null
    dragVelocity.current = 0
    dragBaseY.current = 0
    setDrag({ y, active: false })
    window.setTimeout(() => setDrag((current) => current && !current.active ? null : current), releaseAnimationMs)
  }

  function onHandlePointerUp(event: ReactPointerEvent<HTMLDivElement>): void {
    if (!dragActive.current) return
    const deltaY = event.clientY - dragStartY.current
    const y = Math.max(0, dragBaseY.current + deltaY)
    const threshold = sheetDragThreshold(sheetRef.current?.offsetHeight ?? 0)
    // Con el dedo quieto un rato antes de soltar, la velocidad guardada ya no manda.
    const heldStill = dragLast.current ? event.timeStamp - dragLast.current.t > 100 : false
    const velocity = heldStill ? 0 : dragVelocity.current
    const result = resolveSheetDrag(Math.max(0, deltaY), dragMoved.current, threshold, velocity)
    if (result === 'close') { releaseDrag(y); requestClose(); return }
    if (result === 'tap') { releaseDrag(0); requestClose(); return }
    // Volver al sitio desde ya: transform 0 transiciona desde la posición del dedo, sin pausa previa.
    releaseDrag(0)
  }

  function onHandlePointerCancel(): void {
    if (!dragActive.current) return
    releaseDrag(0)
  }

  let sheetStyle: CSSProperties | undefined
  if (!closing && drag) {
    sheetStyle = drag.active
      ? { transform: `translateY(${drag.y}px)`, transition: 'none' }
      : { transform: `translateY(${drag.y}px)` }
  }

  if (!open) return null
  return (
    <div className={`sheet-backdrop${closing ? ' sheet-backdrop--closing' : ''}`} role="presentation" onPointerDown={requestClose}>
      <section
        ref={(node) => { sheetRef.current = node; if (contentRef) contentRef.current = node }}
        className={`sheet${closing ? ' sheet--closing' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="sheet-title"
        style={sheetStyle}
        onPointerDown={(event) => event.stopPropagation()}
      >
        <div className="sheet__handle" aria-hidden="true"
          onPointerDown={onHandlePointerDown} onPointerMove={onHandlePointerMove}
          onPointerUp={onHandlePointerUp} onPointerCancel={onHandlePointerCancel} />
        <div className="sheet__header">
          <h2 id="sheet-title">{title}</h2>
          <button type="button" className="icon-button" onClick={requestClose} aria-label="Cerrar">×</button>
        </div>
        {children}
      </section>
    </div>
  )
})
