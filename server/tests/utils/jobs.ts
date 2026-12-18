import app from '@adonisjs/core/services/app'
import type { Job } from '@adonisjs/queue'

/**
 * Runs a job the way the worker does: built by the container (so its
 * services can be swapped), given its payload, then executed once.
 */
export async function runJob<Payload>(
  JobClass: new (...args: any[]) => Job<Payload>,
  payload: Payload
): Promise<void> {
  const job = await app.container.make(JobClass)
  job.$hydrate(payload, {
    jobId: 'test-job',
    name: JobClass.name,
    attempt: 1,
    queue: 'default',
    priority: 5,
    acquiredAt: new Date(),
    stalledCount: 0,
  })
  await job.execute()
}
