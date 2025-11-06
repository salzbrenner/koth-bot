import { createGame, type CreateGameParams } from '../db/queries'

export const TIMER_DURATION_MS = 30 * 1000 // 30 seconds (dev mode)

export async function startGame(params: CreateGameParams) {
    return await createGame(params)
}
