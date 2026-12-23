/**
 * Decides what each pointer on the work area does on touch screens: one
 * drawing pointer at a time, two fingers move and zoom the view, and Apple
 * Pencil palm rejection.
 *
 * - The first pointer down on the canvas owns the gesture (it draws).
 * - A second finger turns a finger gesture that has barely begun into a view
 *   gesture (`canPinch`); later it is ignored, so a resting palm doesn't
 *   break a stroke.
 * - Fingers beside the canvas (`outside`) only move the view.
 * - A pen touching down while fingers own the gesture replaces them: they
 *   were most likely the palm resting before the Pencil landed. The caller
 *   drops the finger's stroke and starts the pen's.
 * - While a pen owns the gesture, fingers are ignored.
 * - A pen or mouse has one tip: when it goes down again while it still owns
 *   the gesture, the system lost its last pointer-up, and the new press
 *   starts a new gesture (the caller commits the old stroke) instead of
 *   being ignored.
 *
 * Mouse input behaves as before: a mouse has one pointer.
 */
export type PointerKind = 'mouse' | 'pen' | 'touch'

export interface PointerInfo {
  pointerId: number
  pointerType: string
}

/** What to do with a pointer that went down. */
export type Decision = 'start' | 'replace' | 'view' | 'ignore'

export class PointerFilter {
  private owner: { id: number; kind: PointerKind } | null = null
  /** The fingers (one or two) moving the view. */
  private viewers: number[] = []

  /**
   * A pointer went down: start a gesture, replace the current one, move the
   * view (`viewing` lists the fingers), or ignore it.
   */
  down(e: PointerInfo, { canPinch = false, outside = false } = {}): Decision {
    const kind = kindOf(e.pointerType)
    if (outside) {
      if (kind !== 'touch') return 'ignore'
      if (!this.busy) return this.view([e.pointerId])
    }
    if (!this.busy || (kind !== 'touch' && this.owner?.kind === kind)) {
      this.owner = { id: e.pointerId, kind }
      this.viewers = []
      return 'start'
    }
    if (kind === 'pen' && this.owner?.kind !== 'pen' && this.owner?.kind !== 'mouse') {
      this.owner = { id: e.pointerId, kind }
      this.viewers = []
      return 'replace'
    }
    if (kind === 'touch') {
      if (this.viewers.length === 1) return this.view([this.viewers[0], e.pointerId])
      if (this.owner?.kind === 'touch' && canPinch) return this.view([this.owner.id, e.pointerId])
    }
    return 'ignore'
  }

  private view(ids: number[]): Decision {
    this.owner = null
    this.viewers = ids
    return 'view'
  }

  /** Whether moves and ups of this pointer belong to the drawing gesture. */
  owns(e: PointerInfo): boolean {
    return this.owner?.id === e.pointerId
  }

  /** The fingers moving the view, in the order they landed. */
  get viewing(): readonly number[] {
    return this.viewers
  }

  /** Whether some pointer draws or moves the view. */
  get busy(): boolean {
    return this.owner !== null || this.viewers.length > 0
  }

  /**
   * A pointer lifted or was cancelled. The finger left over from a pinch
   * keeps moving the view and never draws.
   */
  release(e: PointerInfo): void {
    if (this.owns(e)) this.owner = null
    this.viewers = this.viewers.filter((id) => id !== e.pointerId)
  }
}

function kindOf(pointerType: string): PointerKind {
  return pointerType === 'pen' || pointerType === 'touch' ? pointerType : 'mouse'
}
