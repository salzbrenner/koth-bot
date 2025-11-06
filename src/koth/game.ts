import { createGame, type CreateGameParams } from '../db/queries'

export const TIMER_DURATION_MS = 10 * 60 * 1000 // 10 minutes

export async function startGame(params: CreateGameParams) {
    return await createGame(params)
}
