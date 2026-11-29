# clock-divider

A clock divider for Cécile: it lets through one clock pulse every `division` pulses, to
derive slower rhythms from one clock: half time, a hit on every bar, a pulse every 16th
note... The first pulse passes, then every `division`th one after it, so with
`division` 4 the output plays pulses 1, 5, 9 and so on.

```
#import @t4sty/cecile-clock-divider as divider
oscillator @frequency=110 > gain:vca @gain=0 > out
clock:main @bpm=480 > divider:beat @division=4 > ahr @release=0.1 > gain{ $gain:vca
```

## Inlets

| Name | What it does |
|------|--------------|
| `input` | The clock. Every rising edge (crossing 0.5) counts one pulse. |
| `reset` | A rising edge makes the next clock pulse the first one, so it passes. A reset on the same sample as a clock edge lets that pulse through. |
| `division` | Lets one pulse through every this many, 1 to 64 (1 passes them all). |

`division` can be patched as well as turned. It's rounded to the nearest integer and read
on each clock edge, so modulating it never cuts a gate short. Growing it mid-cycle makes
the current cycle longer. Shrinking it ends the cycle sooner, and if the pulses counted
since the last one that passed already reach the new `division`, the next pulse passes
and starts a new cycle.

## Outlets

| Name | What it does |
|------|--------------|
| `output` | The clock itself (1 while it's high, 0 otherwise) on the pulses that pass, 0 on the others: its gates are as long as the clock's `pulseWidth`. |

To restart the count on a slower clock, e.g. on every bar:

```
clock:bar @bpm=30 > reset{ $divider:beat
```

## Development

```
bun install
bun run dev       # rebuilds on change and serves the module on localhost, from port 5174
bun test          # the divider, and the built processor run as Cécile runs it
bun run build     # src/ → dist/processor.js, the single file Cécile loads
```

With `bun run dev` running, `#import http://localhost:5174 as divider` in Cécile loads the
local build; run the import again after a change to reload it. If 5174 is taken, e.g. by
another module's dev server, it picks the next free port and prints the `#import` to use
(`PORT=…` forces one).

To publish, `npm publish`: `prepublishOnly` typechecks, tests and builds first. `dist/`
isn't committed: Cécile fetches modules from npm (through jsDelivr or unpkg), and
`prepublishOnly` builds it into the package.
