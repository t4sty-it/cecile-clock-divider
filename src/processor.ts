import { Divider } from './divider'

// Inputs: 0 clock, 1 reset. Output: 0 the clock, on one pulse every
// `division` (see the `cecile` field of package.json). The parameter
// descriptors come from the manifest: Cécile declares them.
class ClockDividerProcessor extends AudioWorkletProcessor {
  private divider = new Divider()

  process(inputs: Float32Array[][], outputs: Float32Array[][], parameters: Record<string, Float32Array>): boolean {
    // a disconnected input is an empty array
    const clock = inputs[0]?.[0]
    const reset = inputs[1]?.[0]
    const [out] = outputs
    const { division } = parameters
    const length = out?.[0]?.length ?? 128

    for (let i = 0; i < length; i++) {
      const value = this.divider.tick(
        clock?.[i] ?? 0,
        reset?.[i] ?? 0,
        division.length > 1 ? division[i] : division[0],
      )
      write(out, i, value)
    }

    // Cécile stops the processor when the node is deleted
    return true
  }
}

function write(output: Float32Array[] | undefined, i: number, value: number) {
  if (!output) return
  for (let ch = 0; ch < output.length; ch++) output[ch][i] = value
}

// the same name as `processor` in the manifest
registerProcessor('clock-divider', ClockDividerProcessor)
