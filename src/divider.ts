// Pure divider logic, kept apart from the AudioWorkletProcessor so it can be
// tested without an audio thread.

export const MAX_DIVISION = 64

const clamp = (x: number, lo: number, hi: number) => Math.min(Math.max(x, lo), hi)

export class Divider {
  // the pulse's index in the current cycle, 0 being the one that passes;
  // -1 until the first clock, so the first clock passes
  private count = -1
  private clockHigh = false
  private resetHigh = false

  // the current pulse is let through
  passing = false

  // Feed one sample. The division is read on each clock edge, so modulating
  // it never cuts a gate in half. Returns the output: the clock itself while
  // the current pulse passes, 0 otherwise, so it keeps the clock's pulse width.
  tick(clock: number, reset: number, division: number): number {
    // reset first: a reset and a clock on the same sample let that pulse through
    const resetHigh = reset > 0.5
    if (resetHigh && !this.resetHigh) this.count = -1
    this.resetHigh = resetHigh

    const clockHigh = clock > 0.5
    if (clockHigh && !this.clockHigh) this.advance(division)
    this.clockHigh = clockHigh

    return clockHigh && this.passing ? 1 : 0
  }

  private advance(division: number) {
    const n = clamp(Math.round(division) || 1, 1, MAX_DIVISION)
    // If the division shrank below the count, the cycle is already over: this
    // pulse passes and starts a new one (as if the count had reached n).
    this.count = this.count + 1 >= n ? 0 : this.count + 1
    this.passing = this.count == 0
  }
}
