import { DateTime } from 'luxon'
import type {
  LucidModel,
  ModelAttributes,
  ModelQueryBuilderContract,
} from '@adonisjs/lucid/types/model'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import { errors as lucidErrors } from '@adonisjs/lucid'
import db from '@adonisjs/lucid/services/db'
import { scopeToOwner, type OwnedRow } from '#models/mixins/owned'

/**
 * `deletedAt` is optional: server-only tables (note revisions, stored push
 * results) are owned but never soft-deleted.
 */
export type OwnedModelClass = LucidModel & {
  new (): InstanceType<LucidModel> & OwnedRow & { deletedAt?: DateTime | null }
}
type Row<M extends OwnedModelClass> = InstanceType<M>
type Attributes<M extends OwnedModelClass> = Partial<ModelAttributes<Row<M>>>
type Writable<M extends OwnedModelClass> = Partial<Omit<ModelAttributes<Row<M>>, 'userId' | 'id'>>

/**
 * The single entry point to read or write a user's entities (SPEC §2).
 *
 * - every query is filtered on the owner;
 * - `user_id` always comes from the authenticated user, never from input;
 * - an entity of another user behaves exactly like a missing one, so its
 *   existence cannot be guessed.
 */
export default class OwnedRepository<M extends OwnedModelClass> {
  constructor(
    protected model: M,
    protected ownerId: string,
    protected trx?: TransactionClientContract
  ) {}

  withTransaction(trx: TransactionClientContract): OwnedRepository<M> {
    return new OwnedRepository(this.model, this.ownerId, trx)
  }

  /**
   * Transaction the repository writes in, if any.
   */
  get transaction(): TransactionClientContract | undefined {
    return this.trx
  }

  /**
   * Owner-scoped query selecting the model's columns explicitly (never
   * `SELECT *`). Clear the selection (`clearSelect()`) before an aggregate.
   */
  query(): ModelQueryBuilderContract<M, Row<M>> {
    const query = this.model.query(this.trx ? { client: this.trx } : undefined)
    query.select(this.columns())
    return scopeToOwner(query as ModelQueryBuilderContract<M, Row<M>>, this.ownerId)
  }

  async find(id: string): Promise<Row<M> | null> {
    return this.query().where(`${this.model.table}.id`, id).first()
  }

  async findOrFail(id: string): Promise<Row<M>> {
    const row = await this.find(id)
    if (!row) {
      throw new lucidErrors.E_ROW_NOT_FOUND()
    }
    return row
  }

  async create(data: Writable<M> & { id?: string }): Promise<Row<M>> {
    const row = new this.model() as Row<M>
    row.merge(stripOwner(data) as Attributes<M>)
    row.userId = this.ownerId
    if (this.trx) row.useTransaction(this.trx)
    await row.save()
    return row
  }

  async createMany(rows: readonly Writable<M>[]): Promise<Row<M>[]> {
    const owned = rows.map((data) => ({ ...stripOwner(data), userId: this.ownerId }))
    return this.model.createMany(
      owned as unknown as Attributes<M>[],
      this.trx ? { client: this.trx } : undefined
    )
  }

  async update(id: string, data: Writable<M>): Promise<Row<M>> {
    const row = await this.findOrFail(id)
    row.merge(stripOwner(data, true) as Attributes<M>)
    if (this.trx) row.useTransaction(this.trx)
    await row.save()
    return row
  }

  /**
   * Saves a row loaded through this repository. A row of another owner is
   * refused as missing.
   */
  async save(row: Row<M>): Promise<Row<M>> {
    if (row.userId !== this.ownerId) {
      throw new lucidErrors.E_ROW_NOT_FOUND()
    }
    if (this.trx) row.useTransaction(this.trx)
    await row.save()
    return row
  }

  /**
   * Whether any row of the table, whatever its owner, uses this id. Ids are
   * chosen by clients but the primary key is global: a push on an id held by
   * someone else must be refused (as not found) instead of failing on the
   * key. Only a boolean leaves this method, never the row.
   */
  async idTaken(id: string): Promise<boolean> {
    const client = this.trx ?? db
    const row = await client.from(this.model.table).where('id', id).select('id').first()
    return Boolean(row)
  }

  /**
   * Soft delete (SPEC §5): rows are never removed immediately.
   */
  async softDelete(id: string): Promise<Row<M>> {
    const row = await this.findOrFail(id)
    row.deletedAt = DateTime.now()
    if (this.trx) row.useTransaction(this.trx)
    await row.save()
    return row
  }

  private columns(): string[] {
    return [...this.model.$columnsDefinitions.values()].map(
      (column) => `${this.model.table}.${column.columnName}`
    )
  }
}

function stripOwner<T extends object>(data: T, stripId = false): T {
  const copy: Record<string, unknown> = { ...(data as Record<string, unknown>) }
  delete copy.userId
  delete copy.user_id
  if (stripId) delete copy.id
  return copy as T
}
