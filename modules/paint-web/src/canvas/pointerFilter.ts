/**
 * Decides which pointer owns the canvas gesture on touch screens: one
 * drawing pointer at a time, with Apple Pencil palm rejection.
 *
 * - The first pointer down owns the gesture; other pointers are ignored
 *   until it lifts or is cancelled (a second finger or a resting palm no
 *   longer restarts the stroke).
 * - A pen touching down while a finger owns the gesture replaces it: the
 *   finger was most likely the palm resting before the Pencil landed. The
 *   caller cancels the finger's stroke and starts the pen's.
 * - While a pen owns the gesture, fingers are ignored.
 *
 * Mouse input behaves as before: a mouse has one pointer.
 */
export type PointerKind = 'mouse' | 'pen' | 'touch'

export interface PointerInfo {
  pointerId: number
  pointerType: string
}

/** What to do with a pointer that went down. */
export type Decision = 'start' | 'replace' | 'ignore'

export class PointerFilter {
  private owner: { id: number; kind: PointerKind } | null = null

  /** A pointer went down: start a gesture, replace the current one, or ignore it. */
  down(e: PointerInfo): Decision {
    const kind = kindOf(e.pointerType)
    if (!this.owner) {
      this.owner = { id: e.pointerId, kind }
      return 'start'
    }
    if (kind === 'pen' && this.owner.kind === 'touch') {
      this.owner = { id: e.pointerId, kind }
      return 'replace'
    }
    return 'ignore'
  }

  /** Whether moves and ups of this pointer belong to the gesture. */
  owns(e: PointerInfo): boolean {
    return this.owner?.id === e.pointerId
  }

  /** Whether some pointer owns the gesture. */
  get busy(): boolean {
    return this.owner !== null
  }

  /** The owning pointer lifted or was cancelled; other pointers are ignored. */
  release(e: PointerInfo): void {
    if (this.owns(e)) this.owner = null
  }
}

function kindOf(pointerType: string): PointerKind {
  return pointerType === 'pen' || pointerType === 'touch' ? pointerType : 'mouse'
}
