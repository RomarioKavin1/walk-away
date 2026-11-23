// The lens: 8 fixed text rows (36 px each). Only rows whose text or brightness changed are sent over BLE.

import {
  CreateStartUpPageContainer,
  TextContainerProperty,
  TextContainerUpgrade,
  type EvenAppBridge,
} from '@evenrealities/even_hub_sdk'

export const ROWS = 8
const ROW_H = 36

export interface LensRow {
  text: string
  level: number
}

export class Lens {
  private current: LensRow[] = Array.from({ length: ROWS }, () => ({ text: '', level: 1 }))

  constructor(private readonly bridge: EvenAppBridge) {}

  async init(first: LensRow[]): Promise<void> {
    const rows = this.normalise(first)
    const containers = rows.map(
      (r, i) =>
        new TextContainerProperty({
          xPosition: 0,
          yPosition: i * ROW_H,
          width: 576,
          height: ROW_H,
          borderWidth: 0,
          paddingLength: 2,
          containerID: i + 1,
          containerName: `r${i}`,
          content: r.text,
          textColor: r.level,
          // One capturing container; gestures arrive regardless of which row is "focused".
          isEventCapture: i === ROWS - 1 ? 1 : 0,
        }),
    )
    await this.bridge.createStartUpPageContainer(new CreateStartUpPageContainer({ containerTotalNum: ROWS, textObject: containers }))
    this.current = rows
  }

  /** Draw a full frame; unchanged rows cost nothing. */
  draw(rows: LensRow[]): void {
    this.normalise(rows).forEach((r, i) => this.set(i, r))
  }

  set(i: number, r: LensRow): void {
    const cur = this.current[i]!
    if (cur.text === r.text && cur.level === r.level) return
    this.current[i] = r
    // A failed BLE write forgets the row so the next frame resends it (review S8).
    const forget = () => {
      if (this.current[i] === r) this.current[i] = { text: '\u0000', level: -1 }
    }
    this.bridge
      .textContainerUpgrade(
        // An empty string can leave the old text on screen, so blank rows get a single space.
        new TextContainerUpgrade({ containerID: i + 1, containerName: `r${i}`, content: r.text || ' ', textColor: r.level }),
      )
      .then(ok => {
        if (ok === false) forget()
      })
      .catch(forget)
  }

  /** Forget everything drawn so the next frame repaints every row (periodic self-heal). */
  invalidate(): void {
    this.current = this.current.map(() => ({ text: '\u0000', level: -1 }))
  }

  private normalise(rows: LensRow[]): LensRow[] {
    return Array.from({ length: ROWS }, (_, i) => rows[i] ?? { text: '', level: 1 })
  }
}
