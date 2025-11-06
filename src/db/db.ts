import { Database } from 'bun:sqlite'
import { drizzle as drizzleBunSqlite } from 'drizzle-orm/bun-sqlite'
import { drizzle as drizzleLibsql } from 'drizzle-orm/libsql'
import { createClient } from '@libsql/client'
import * as schema from './schema'

// Use Turso in production (Render), local SQLite in development
const useTurso = !!process.env.TURSO_DATABASE_URL

let db: ReturnType<typeof drizzleBunSqlite> | ReturnType<typeof drizzleLibsql>
let sqliteClient: Database | ReturnType<typeof createClient>

if (useTurso) {
    console.log('Using Turso database (production)')
    sqliteClient = createClient({
        url: process.env.TURSO_DATABASE_URL!,
        authToken: process.env.TURSO_AUTH_TOKEN!,
    })
    db = drizzleLibsql(sqliteClient, { schema })
} else {
    console.log('Using local SQLite database (development)')
    sqliteClient = new Database('koth.db')
    db = drizzleBunSqlite(sqliteClient, { schema })
}

export { db }

// Initialize tables on first run
export function initDb() {
    const sql = `
    CREATE TABLE IF NOT EXISTS games (
      id TEXT PRIMARY KEY,
      channel_id TEXT NOT NULL,
      space_id TEXT NOT NULL,
      current_king TEXT NOT NULL,
      current_bid INTEGER NOT NULL,
      pot INTEGER NOT NULL,
      timer_end INTEGER NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      house_fee_percent INTEGER NOT NULL DEFAULT 10,
      royalty_percent INTEGER NOT NULL DEFAULT 5,
      min_increment_percent INTEGER NOT NULL DEFAULT 20,
      created_at INTEGER NOT NULL,
      ended_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS claims (
      id TEXT PRIMARY KEY,
      game_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      amount INTEGER NOT NULL,
      successful INTEGER NOT NULL,
      timestamp INTEGER NOT NULL,
      FOREIGN KEY (game_id) REFERENCES games(id)
    );

    CREATE TABLE IF NOT EXISTS pending_claims (
      id TEXT PRIMARY KEY,
      game_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      amount INTEGER NOT NULL,
      created_at INTEGER NOT NULL,
      processed INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (game_id) REFERENCES games(id)
    );

    CREATE INDEX IF NOT EXISTS idx_games_channel_active ON games(channel_id, active);
    CREATE INDEX IF NOT EXISTS idx_claims_game ON claims(game_id);
    CREATE INDEX IF NOT EXISTS idx_pending_claims_game ON pending_claims(game_id, processed);
  `

    if (useTurso) {
        // Turso uses libsql client
        const client = sqliteClient as ReturnType<typeof createClient>
        client.executeMultiple(sql)
    } else {
        // Local SQLite uses bun:sqlite
        const client = sqliteClient as Database
        client.exec(sql)
    }
}
