/**
 * The current time, behind a class so that tests replace it
 * (`app.container.swap(Clock, …)`) instead of sleeping.
 */
export default class Clock {
  /** Unix time in seconds. */
  now(): number {
    return Math.floor(Date.now() / 1000)
  }
}
