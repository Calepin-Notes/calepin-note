import EntityWriteService from '#services/entity_write_service'
import type PlanService from '#services/plan_service'
import type OwnedRepository from '#services/owned_repository'
import type { EntityWriteInput } from '#services/entity_write_service'
import type { SyncedModel } from '#types/sync'

/**
 * Writer whose creation of one id really writes, then hits a genuine
 * PostgreSQL data error (division by zero, SQLSTATE 22012) in the same
 * transaction: stands for any value the database refuses past validation.
 */
export class FailingCreateWriter extends EntityWriteService {
  constructor(
    plans: PlanService,
    private failingId: string
  ) {
    super(plans)
  }

  async create<M extends SyncedModel>(
    repository: OwnedRepository<M>,
    input: EntityWriteInput
  ): Promise<InstanceType<M>> {
    const row = await super.create(repository, input)
    if (row.id === this.failingId) {
      await repository.transaction!.rawQuery('SELECT 1 / 0')
    }
    return row
  }
}
