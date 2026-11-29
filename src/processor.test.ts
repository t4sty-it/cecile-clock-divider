import { beforeAll, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

// Runs the built bundle the way Cécile does: as plain source (no imports or
// exports), in a scope that provides AudioWorkletProcessor, sampleRate and
// registerProcessor. Generic checks first; add the module's own below.

type Processor = {
  process(i: Float32Array[][], o: Float32Array[][], p: Record<string, Float32Array>): boolean
  onParam?(name: string, value: string): void
}
type Param = { name: string, type: string, dataType: string, value?: number | string }

const root = join(import.meta.dir, '..')
const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).cecile as {
  processor: string, main: string, params: Param[]
}
const signals = (type: string) => manifest.params.filter(p => p.type == type && p.dataType == 'signal')
const numbers = manifest.params.filter(p => p.dataType == 'number')

let Ctor: new () => Processor
let name = ''
const SAMPLE_RATE = 48000

beforeAll(async () => {
  await Bun.$`bun run build`.cwd(root).quiet()
  const source = readFileSync(join(root, manifest.main), 'utf8')
  expect(source).not.toMatch(/^\s*(import|export)\b/m)
  new Function('AudioWorkletProcessor', 'registerProcessor', 'sampleRate', source)(
    class {},
    (n: string, C: typeof Ctor) => { name = n; Ctor = C },
    SAMPLE_RATE,
  )
})

const BLOCK = 128

// one block: `inputs` by inlet index, padded with zeros; stereo outputs
function block(inputs: number[][] = []) {
  const pad = (xs: number[] = []) => Float32Array.from({ length: BLOCK }, (_, i) => xs[i] ?? 0)
  return {
    inputs: signals('input').map((_, k) => [pad(inputs[k])]),
    outputs: signals('output').map(() => [new Float32Array(BLOCK), new Float32Array(BLOCK)]),
  }
}

// the manifest's defaults, or the given values, as k-rate params
const params = (values: Record<string, number> = {}) => Object.fromEntries(
  numbers.map(p => [p.name, Float32Array.of(values[p.name] ?? Number(p.value ?? 0))]))

test('registers under the manifest name', () => {
  expect(name).toBe(manifest.processor)
})

test('runs with nothing connected', () => {
  const p = new Ctor()
  const outputs = signals('output').map(() => [new Float32Array(BLOCK)])
  expect(p.process(signals('input').map(() => []), outputs, params())).toBe(true)
  expect(outputs.every(o => o[0].every(Number.isFinite))).toBe(true)
})

test('writes every channel the same, and finite values', () => {
  const p = new Ctor()
  const { inputs, outputs } = block(signals('input').map(() => Array.from({ length: BLOCK }, (_, i) => Math.sin(i / 8))))
  p.process(inputs, outputs, params())
  for (const [left, right] of outputs) {
    expect(Array.from(right)).toEqual(Array.from(left))
    expect(left.every(Number.isFinite)).toBe(true)
  }
})

test('survives edge values of its params', () => {
  for (const v of [0, -1, 1e6, NaN]) {
    const p = new Ctor()
    const { inputs, outputs } = block()
    expect(p.process(inputs, outputs, params(Object.fromEntries(numbers.map(n => [n.name, v]))))).toBe(true)
  }
})

// module-specific tests: drive `process` over a few blocks and check outputs

// a clock of `pulses` pulses, each `high` samples high then `low` samples low
const clock = (pulses: number, high: number, low: number) =>
  Array.from({ length: pulses * (high + low) }, (_, i) => (i % (high + low) < high ? 1 : 0))

test('lets the clock through on one pulse every division', () => {
  const p = new Ctor()
  // 8 pulses, each 2 samples high and 2 low
  const { inputs, outputs } = block([clock(8, 2, 2)])
  p.process(inputs, outputs, params({ division: 3 }))
  const read = Array.from({ length: 8 }, (_, s) => outputs[0][0][s * 4]).join('')
  expect(read).toBe('10010010')
})

test('keeps the clock pulse width, on every channel', () => {
  const p = new Ctor()
  // 4 pulses, each 5 samples high and 3 low
  const { inputs, outputs } = block([clock(4, 5, 3)])
  p.process(inputs, outputs, params({ division: 2 }))
  const pulse = [1, 1, 1, 1, 1, 0, 0, 0]
  const held = [0, 0, 0, 0, 0, 0, 0, 0]
  const expected = [...pulse, ...held, ...pulse, ...held]
  for (const channel of outputs[0]) expect(Array.from(channel.slice(0, 32))).toEqual(expected)
  expect(outputs[0][0].slice(32).every(x => x == 0)).toBe(true)
})

test('keeps its count across blocks, and resets', () => {
  const p = new Ctor()
  const passed: number[] = []
  // one pulse per block: high on the first sample only
  const pulse = (reset = 0, division = 3) => {
    const { inputs, outputs } = block([[1], [reset]])
    p.process(inputs, outputs, params({ division }))
    passed.push(outputs[0][0][0])
  }
  pulse(); pulse(); pulse(); pulse(); pulse(1); pulse(); pulse(); pulse()
  expect(passed).toEqual([1, 0, 0, 1, 1, 0, 0, 1])
})

test('a reset on the same sample as the clock lets that pulse through', () => {
  const p = new Ctor()
  const { inputs, outputs } = block([clock(3, 1, 1), [0, 0, 0, 0, 1]])
  p.process(inputs, outputs, params({ division: 4 }))
  expect(Array.from(outputs[0][0].slice(0, 6))).toEqual([1, 0, 0, 0, 1, 0])
})

test('reads the division at audio rate, on each clock edge', () => {
  const p = new Ctor()
  const { inputs, outputs } = block([clock(8, 2, 2)])
  // division 1 for the first 4 pulses, then 2: the 4th passed, so the 6th is next
  const division = Float32Array.from({ length: BLOCK }, (_, i) => (i < 16 ? 1 : 2))
  p.process(inputs, outputs, { division })
  const read = Array.from({ length: 8 }, (_, s) => outputs[0][0][s * 4]).join('')
  expect(read).toBe('11110101')
})
