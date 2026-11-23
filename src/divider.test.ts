import { describe, expect, test } from 'bun:test'
import { Divider } from './divider'

// one clock pulse per character: high for one sample, then low
function run(d: Divider, pulses: number, division: number) {
  let out = ''
  for (let i = 0; i < pulses; i++) {
    out += d.tick(1, 0, division) ? 'x' : '.'
    d.tick(0, 0, division)
  }
  return out
}

describe('Divider', () => {
  test('passes the first pulse, then every Nth', () => {
    expect(run(new Divider(), 8, 2)).toBe('x.x.x.x.')
    expect(run(new Divider(), 9, 3)).toBe('x..x..x..')
    expect(run(new Divider(), 10, 4)).toBe('x...x...x.')
    expect(run(new Divider(), 4, 1)).toBe('xxxx')
  })

  test('passes exactly one pulse in every N, for every division', () => {
    for (let n = 1; n <= 64; n++) {
      const out = run(new Divider(), n * 3, n)
      expect(out).toBe(('x' + '.'.repeat(n - 1)).repeat(3))
    }
  })

  test('counts rising edges only, and follows the clock while it is high', () => {
    const d = new Divider()
    expect(d.tick(1, 0, 2)).toBe(1)
    expect(d.tick(1, 0, 2)).toBe(1)
    expect(d.tick(0.7, 0, 2)).toBe(1)
    expect(d.tick(0.3, 0, 2)).toBe(0)
    // second pulse: held
    expect(d.tick(1, 0, 2)).toBe(0)
    expect(d.tick(1, 0, 2)).toBe(0)
    expect(d.tick(0, 0, 2)).toBe(0)
    // third pulse: passes
    expect(d.tick(1, 0, 2)).toBe(1)
  })

  test('a division change mid-gate does not cut it', () => {
    const d = new Divider()
    expect(d.tick(1, 0, 2)).toBe(1)
    expect(d.tick(1, 0, 64)).toBe(1)
    expect(d.tick(1, 0, NaN)).toBe(1)
  })

  test('reset makes the next clock pulse pass', () => {
    const d = new Divider()
    expect(run(d, 2, 4)).toBe('x.')
    d.tick(0, 1, 4)
    d.tick(0, 0, 4)
    expect(run(d, 5, 4)).toBe('x...x')
  })

  test('a held reset only resets once', () => {
    const d = new Divider()
    d.tick(0, 1, 3)
    let out = ''
    for (let i = 0; i < 4; i++) {
      out += d.tick(1, 1, 3) ? 'x' : '.'
      d.tick(0, 1, 3)
    }
    expect(out).toBe('x..x')
  })

  test('reset and clock on the same sample let that pulse through', () => {
    const d = new Divider()
    expect(run(d, 2, 4)).toBe('x.')
    expect(d.tick(1, 1, 4)).toBe(1)
    d.tick(0, 0, 4)
    expect(run(d, 4, 4)).toBe('...x')
  })

  test('rounds and clamps the division', () => {
    expect(run(new Divider(), 6, 2.6)).toBe('x..x..')
    expect(run(new Divider(), 6, 2.4)).toBe('x.x.x.')
    expect(run(new Divider(), 3, 0)).toBe('xxx')
    expect(run(new Divider(), 3, -5)).toBe('xxx')
    expect(run(new Divider(), 3, NaN)).toBe('xxx')
    expect(run(new Divider(), 3, Infinity)).toBe('x..')
    const out = run(new Divider(), 130, 1000)
    expect(out).toBe(('x' + '.'.repeat(63)).repeat(2) + 'x.')
  })

  test('growing the division mid-cycle extends the current cycle', () => {
    const d = new Divider()
    expect(run(d, 2, 2)).toBe('x.')
    // count 1, now dividing by 4: two more held pulses, then one passes
    expect(run(d, 6, 4)).toBe('..x...')
  })

  test('shrinking the division below the count passes the next pulse', () => {
    const d = new Divider()
    expect(run(d, 6, 8)).toBe('x.....')
    // count 5, now dividing by 3: the cycle is over, the next pulse passes
    // and a new cycle of 3 starts from it
    expect(run(d, 7, 3)).toBe('x..x..x')
  })

  test('shrinking the division above the count ends the cycle sooner', () => {
    const d = new Divider()
    expect(run(d, 3, 8)).toBe('x..')
    // count 2, now dividing by 4: one more held pulse, then one passes
    expect(run(d, 6, 4)).toBe('.x...x')
  })
})
