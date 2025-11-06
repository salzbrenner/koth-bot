import { createGame, updateGame, addClaim, type CreateGameParams, type Game } from '../db/queries'
import { execute } from 'viem/experimental/erc7821'
import { USDC_ADDRESS, USDC_ABI } from '../constants/usdc'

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
    amount: number,
    viemClient: any,
    appAddress: `0x${string}`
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

    // Send royalty to previous king via USDC transfer
    try {
        console.log(`Sending ${royalty} USDC royalty to previous king ${game.currentKing}`)
        const hash = await execute(viemClient, {
            address: appAddress,
            account: viemClient.account,
            chain: viemClient.chain,
            calls: [{
                to: USDC_ADDRESS,
                abi: USDC_ABI,
                functionName: 'transfer',
                args: [game.currentKing as `0x${string}`, BigInt(royalty)]
            }]
        })

        console.log(`Royalty payment transaction: ${hash}`)

        // Wait for confirmation
        const { waitForTransactionReceipt } = await import('viem/actions')
        await waitForTransactionReceipt(viemClient, { hash })
        console.log(`Royalty payment confirmed`)
    } catch (error) {
        console.error('Failed to send royalty payment:', error)
        return {
            success: false,
            reason: 'Failed to send royalty payment to previous king',
        }
    }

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
