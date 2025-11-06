import { createGame, updateGame, addClaim, type CreateGameParams, type Game } from '../db/queries'

export const TIMER_DURATION_MS = 30 * 1000 // 30 seconds (dev mode)
export const ROYALTY_PERCENT = 5 // 5% royalty to previous king

export async function startGame(params: CreateGameParams) {
    return await createGame(params)
}

export interface ClaimResult {
    success: boolean
    reason?: string
    game?: Game
    royaltyPaid?: number
}

export async function attemptClaim(
    game: Game,
    userId: string,
    amount: number
): Promise<ClaimResult> {
    // Calculate minimum bid required (current bid + minIncrementPercent)
    const minBid = game.currentBid * (1 + game.minIncrementPercent / 100)

    // Validate bid amount
    if (amount < minBid) {
        await addClaim(game.id, userId, amount, false)
        return {
            success: false,
            reason: `Bid too low! Minimum bid is ${minBid} wei (you bid ${amount} wei)`,
        }
    }

    // Calculate royalty for previous king (5% of new bid)
    const royalty = Math.floor(amount * (ROYALTY_PERCENT / 100))

    // Calculate house fee (taken from the new bid)
    const houseFee = Math.floor(amount * (game.houseFeePercent / 100))

    // Remaining amount goes to pot (new bid - royalty - house fee)
    const amountToPot = amount - royalty - houseFee

    console.log(`[CLAIM] Game ${game.id}: ${userId} claiming with ${amount} wei`)
    console.log(`[CLAIM]   Royalty to previous king (${game.currentKing}): ${royalty} wei (will be paid at game end)`)
    console.log(`[CLAIM]   House fee: ${houseFee} wei`)
    console.log(`[CLAIM]   Adding to pot: ${amountToPot} wei`)

    // Update game state
    const newTimerEnd = new Date(Date.now() + TIMER_DURATION_MS)
    const newPot = game.pot + amountToPot

    await updateGame(game.id, {
        currentKing: userId,
        currentBid: amount,
        pot: newPot,
        timerEnd: newTimerEnd,
    })

    // Record successful claim
    await addClaim(game.id, userId, amount, true)

    return {
        success: true,
        royaltyPaid: royalty,
        game: {
            ...game,
            currentKing: userId,
            currentBid: amount,
            pot: newPot,
            timerEnd: newTimerEnd,
        },
    }
}
