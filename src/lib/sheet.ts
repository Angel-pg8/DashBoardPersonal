export type SheetDragResult = 'close' | 'tap' | 'revert'

/** Umbral mínimo y proporción de la altura del sheet para considerar el arrastre como cierre. */
export function sheetDragThreshold(sheetHeightPx: number): number {
  if (sheetHeightPx <= 0) return 72
  return Math.max(72, Math.round(sheetHeightPx * 0.18))
}

/** Velocidad mínima de bajada (px/ms) para cerrar con un flick aunque no se alcance el umbral de distancia. */
export const SHEET_FLICK_VELOCITY_PX_PER_MS = 0.11

/**
 * Decide qué hacer al soltar la muesca del sheet.
 * Sin movimiento real es un toque (cerrar); con movimiento se cierra si se
 * superó el umbral hacia abajo o si la bajada fue un flick rápido; en otro
 * caso vuelve a su sitio. Un flick hacia arriba nunca cierra.
 */
export function resolveSheetDrag(deltaYPx: number, moved: boolean, thresholdPx: number, velocityPxPerMs = 0): SheetDragResult {
  if (!moved) return 'tap'
  if (deltaYPx >= thresholdPx || (deltaYPx > 0 && velocityPxPerMs > SHEET_FLICK_VELOCITY_PX_PER_MS)) return 'close'
  return 'revert'
}
