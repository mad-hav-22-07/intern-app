import type { Sqlite3Static } from '@sqlite.org/sqlite-wasm'

/** Values are SQLite's own text, which is how the right answers are written: `24.0`, not `24`. */
export type SqlResult = { columns: string[]; rows: (string | null)[][] } | { error: string }

const MAX_MEMORY = 64 * 1024 * 1024
const MAX_VALUE = 1_000_000
/** Far more than any answer here, and little enough for a phone to show. */
const MAX_SHOWN = 50_000

/** Runs a query on a new database made by `setup`. With several SELECTs, the last one is the answer. */
export function runScript({ capi, oo1, wasm }: Sqlite3Static, setup: string, query: string): SqlResult {
  const db = new oo1.DB(':memory:')
  // Takes `branch = "CSE"` as text, as most SQLite and MySQL do.
  capi.sqlite3_db_config(db, capi.SQLITE_DBCONFIG_DQS_DML, 1, 0)
  db.exec(setup)
  db.exec(`PRAGMA hard_heap_limit = ${MAX_MEMORY}`)
  capi.sqlite3_limit(db, capi.SQLITE_LIMIT_LENGTH, MAX_VALUE)
  // No other database file, wherever this browser might keep one.
  capi.sqlite3_limit(db, capi.SQLITE_LIMIT_ATTACHED, 0)

  // To 15 digits, or `AVG(x)` and `SUM(x) / COUNT(x)` could differ in the last one.
  const read = (stmt: number, i: number) =>
    capi.sqlite3_column_type(stmt, i) === capi.SQLITE_FLOAT
      ? (db.selectValue("SELECT printf('%!.15g', ?)", capi.sqlite3_column_double(stmt, i)) as string)
      : capi.sqlite3_column_text(stmt, i)

  let result: SqlResult = { columns: [], rows: [] }
  let shown = 0
  try {
    return wasm.scopedAllocCall(() => {
      const [statement, rest] = wasm.scopedAllocPtr(2)
      let sql = wasm.scopedAllocCString(query, false)
      while (wasm.peek8(sql)) {
        if (capi.sqlite3_prepare_v2(db, sql, -1, statement, rest)) return { error: capi.sqlite3_errmsg(db) }
        sql = wasm.peekPtr(rest)
        const stmt = wasm.peekPtr(statement)
        // The rest was a comment or blank.
        if (!stmt) continue

        const width = capi.sqlite3_column_count(stmt)
        const rows: (string | null)[][] = []
        let code = capi.sqlite3_step(stmt)
        for (; code === capi.SQLITE_ROW; code = capi.sqlite3_step(stmt)) {
          const row = Array.from({ length: width }, (_, i) => read(stmt, i))
          shown += row.reduce((n, value) => n + (value?.length ?? 0) + 1, 0)
          if (shown > MAX_SHOWN) return { error: 'Your query returns too much, so it was stopped. The answer is much shorter.' }
          rows.push(row)
        }
        if (code !== capi.SQLITE_DONE) return { error: capi.sqlite3_errmsg(db) }
        if (width) result = { columns: Array.from({ length: width }, (_, i) => capi.sqlite3_column_name(stmt, i)), rows }
        capi.sqlite3_finalize(stmt)
      }
      return result
    })
  } finally {
    db.close()
  }
}
