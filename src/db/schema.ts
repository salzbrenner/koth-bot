import { sqliteTable, text, integer, int } from 'drizzle-orm/sqlite-core'

export const games = sqliteTable('games', {
    id: text('id').primaryKey(),
    channelId: text('channel_id').notNull(),
    spaceId: text('space_id').notNull(),
    currentKing: text('current_king').notNull(), // userId
    currentBid: integer('current_bid', { mode: 'number' }).notNull(), // wei as number (JS can handle up to 2^53)
    pot: integer('pot', { mode: 'number' }).notNull(), // wei
    timerEnd: integer('timer_end', { mode: 'timestamp' }).notNull(), // unix timestamp
    active: int('active', { mode: 'boolean' }).notNull().default(true),
    houseFeePercent: int('house_fee_percent').notNull().default(10),
    royaltyPercent: int('royalty_percent').notNull().default(5),
    minIncrementPercent: int('min_increment_percent').notNull().default(20),
    createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
    endedAt: integer('ended_at', { mode: 'timestamp' }),
})

export const claims = sqliteTable('claims', {
    id: text('id').primaryKey(),
    gameId: text('game_id')
        .notNull()
        .references(() => games.id),
    userId: text('user_id').notNull(),
    amount: integer('amount', { mode: 'number' }).notNull(), // wei
    successful: int('successful', { mode: 'boolean' }).notNull(),
    timestamp: integer('timestamp', { mode: 'timestamp' }).notNull(),
})

export const pendingClaims = sqliteTable('pending_claims', {
    id: text('id').primaryKey(),
    gameId: text('game_id')
        .notNull()
        .references(() => games.id),
    userId: text('user_id').notNull(),
    amount: integer('amount', { mode: 'number' }).notNull(), // wei
    createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
    processed: int('processed', { mode: 'boolean' }).notNull().default(false),
})
