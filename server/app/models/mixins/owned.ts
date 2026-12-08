import type { BaseModel } from '@adonisjs/lucid/orm'
import type { NormalizeConstructor } from '@adonisjs/core/types/helpers'
import type { ModelQueryBuilderContract } from '@adonisjs/lucid/types/model'
import UnscopedOwnedQueryException from '#exceptions/unscoped_owned_query_exception'

/**
 * Query builders that went through `scopeToOwner`. A WeakSet keeps the marker
 * off the builder object itself and lets the builders be garbage collected.
 */
const scopedQueries = new WeakSet<object>()

export interface OwnedRow {
  userId: string
}

/**
 * Restricts a query to the rows of one owner and marks it as scoped. This is
 * the only way to read an owned model: unscoped `find`/`fetch` queries throw.
 *
 * Prefer `OwnedRepository`, which calls this for you.
 */
export function scopeToOwner<Q extends ModelQueryBuilderContract<any, any>>(
  query: Q,
  ownerId: string
): Q {
  scopedQueries.add(query)
  query.where(`${query.model.table}.user_id`, ownerId)
  return query
}

function assertScoped(query: ModelQueryBuilderContract<any, any>) {
  if (!scopedQueries.has(query)) {
    throw new UnscopedOwnedQueryException(query.model.name)
  }
}

/**
 * Mixin for every model that belongs to a user (SPEC §2, §5): reading it
 * without an owner scope is a programming error, caught at runtime and by
 * the isolation tests.
 */
export function withOwner() {
  return <Model extends NormalizeConstructor<typeof BaseModel>>(superclass: Model) => {
    class OwnedModel extends superclass {
      static boot() {
        /**
         * `booted` is inherited from the parent class: only an own flag
         * means this exact model already registered its hooks.
         */
        const alreadyBooted = Object.hasOwn(this, 'booted') && this.booted
        super.boot()
        if (alreadyBooted) {
          return
        }
        this.before('find', assertScoped)
        this.before('fetch', assertScoped)
        this.before('paginate', ([, query]) => assertScoped(query))
        this.before('save', (row: OwnedModel & Partial<OwnedRow>) => {
          if (!row.userId) {
            throw new UnscopedOwnedQueryException(this.name)
          }
        })
      }
    }
    return OwnedModel
  }
}
