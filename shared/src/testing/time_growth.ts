/**
 * For the tests that say "in linear time": how much longer a function takes
 * on an input sixteen times as large. Measured in processor time of the current
 * thread, which leaves out the time given to the other programs of a busy
 * machine; a duration on the clock would count it.
 */

/** Node.js only, like the tests: this package has no Node.js types. */
declare const process: { threadCpuUsage(): { user: number; system: number } }

/**
 * Sixteen times the input: about 16 for a linear function, 256 for a
 * quadratic one. A smaller step would leave too little room between the two:
 * a large input also costs more per item, once out of the processor's caches.
 */
const scale = 16
/** Four times from each: the highest growth of a linear function. */
export const linearGrowth = 64
/** The best of a few runs: the first ones also pay for the compilation of the code. */
const runs = 5
/** No new run after this time (ms): on a quadratic function, one is already long. */
const longEnough = 1_000
/** Shorter times (ms) are all noise, and count as this one. */
const shortestTime = 1

export interface Growth<Input> {
  /** Size of the large input; the small one is sixteen times as small. */
  size: number
  /** Builds an input, out of the measure: a new one for each run. */
  input: (size: number) => Input
  run: (input: Input) => unknown
}

function cpuTime(): number {
  const { user, system } = process.threadCpuUsage()
  return (user + system) / 1_000
}

function timeOf<Input>({ input, run }: Growth<Input>, size: number): number {
  const value = input(size)
  const start = cpuTime()
  run(value)
  return cpuTime() - start
}

function bestTime<Input>(growth: Growth<Input>, size: number): number {
  const times: number[] = []
  // A loop: whether to run again depends on the runs so far.
  while (times.length < runs && times.reduce((sum, time) => sum + time, 0) < longEnough) {
    times.push(timeOf(growth, size))
  }
  return Math.max(shortestTime, Math.min(...times))
}

/** Processor time on the large input, as a multiple of the time on the small one. */
export function timeGrowth<Input>(growth: Growth<Input>): number {
  return bestTime(growth, growth.size) / bestTime(growth, Math.ceil(growth.size / scale))
}
