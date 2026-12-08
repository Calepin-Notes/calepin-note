import db from '@adonisjs/lucid/services/db'

const preservedTables = new Set(['adonis_schema', 'adonis_schema_versions'])

/**
 * Empties every application table. Used by HTTP (functional) tests, which
 * cannot rely on a global transaction.
 */
export async function truncateDb(): Promise<void> {
  const rows: Array<{ tablename: string }> = await db
    .from('pg_tables')
    .where('schemaname', 'public')
    .select('tablename')
  const tables = rows.map((row) => row.tablename).filter((name) => !preservedTables.has(name))
  if (tables.length === 0) {
    return
  }
  await db.rawQuery(
    `TRUNCATE ${tables.map((name) => `"${name}"`).join(', ')} RESTART IDENTITY CASCADE`
  )
}
