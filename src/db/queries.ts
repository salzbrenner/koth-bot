import { eq, and, asc } from 'drizzle-orm'
import { db } from './db'
import { games, claims, pendingClaims } from './schema'
import { randomUUID } from 'crypto'
import { TIMER_DURATION_MS } from '../koth/game'

export interface Game {
    id: string
    channelId: string
    spaceId: string
    currentKing: string
    currentBid: number
    pot: number
    timerEnd: Date
    active: boolean
    houseFeePercent: number
    royaltyPercent: number
    minIncrementPercent: number
    createdAt: Date
    endedAt: Date | null
}

export interface CreateGameParams {
    channelId: string
    spaceId: string
    userId: string
    amount: number // wei
}

export async function getActiveGameByChannel(channelId: string): Promise<Game | null> {
    const result = await db
        .select()
        .from(games)
        .where(and(eq(games.channelId, channelId), eq(games.active, true)))
        .limit(1)

    return result[0] || null
}

export async function getAllActiveGames(): Promise<Game[]> {
    return await db.select().from(games).where(eq(games.active, true))
}

export async function createGame(params: CreateGameParams): Promise<Game> {
    const id = randomUUID()
    const now = new Date()
    const timerEnd = new Date(now.getTime() + TIMER_DURATION_MS)

    const newGame = {
        id,
        channelId: params.channelId,
        spaceId: params.spaceId,
        currentKing: params.userId,
        currentBid: params.amount,
        pot: params.amount,
        timerEnd,
        active: true,
        houseFeePercent: 10,
        royaltyPercent: 5,
        minIncrementPercent: 20,
        createdAt: now,
        endedAt: null,
    }

    await db.insert(games).values(newGame)
    return newGame
}

export interface UpdateGameParams {
    currentKing?: string
    currentBid?: number
    pot?: number
    timerEnd?: Date
    active?: boolean
    endedAt?: Date
}

export async function updateGame(gameId: string, updates: UpdateGameParams): Promise<void> {
    await db.update(games).set(updates).where(eq(games.id, gameId))
}

export async function getGame(gameId: string): Promise<Game | null> {
    const result = await db.select().from(games).where(eq(games.id, gameId)).limit(1)
    return result[0] || null
}

export async function addClaim(
    gameId: string,
    userId: string,
    amount: number,
    successful: boolean,
): Promise<void> {
    await db.insert(claims).values({
        id: randomUUID(),
        gameId,
        userId,
        amount,
        successful,
        timestamp: new Date(),
    })
}

export async function addPendingClaim(
    gameId: string,
    userId: string,
    amount: number,
): Promise<void> {
    await db.insert(pendingClaims).values({
        id: randomUUID(),
        gameId,
        userId,
        amount,
        createdAt: new Date(),
        processed: false,
    })
}

export async function getPendingClaims(gameId: string): Promise<
    Array<{
        id: string
        userId: string
        amount: number
        createdAt: Date
    }>
> {
    return await db
        .select()
        .from(pendingClaims)
        .where(and(eq(pendingClaims.gameId, gameId), eq(pendingClaims.processed, false)))
}

export async function markPendingClaimsProcessed(gameId: string): Promise<void> {
    await db
        .update(pendingClaims)
        .set({ processed: true })
        .where(eq(pendingClaims.gameId, gameId))
}

export async function getGameClaims(gameId: string): Promise<
    Array<{
        id: string
        gameId: string
        userId: string
        amount: number
        successful: boolean
        timestamp: Date
    }>
> {
    return await db
        .select()
        .from(claims)
        .where(and(eq(claims.gameId, gameId), eq(claims.successful, true)))
        .orderBy(asc(claims.timestamp))
}

export async function endGame(gameId: string): Promise<void> {
    await db.update(games).set({
        active: false,
        endedAt: new Date(),
    }).where(eq(games.id, gameId))
}
