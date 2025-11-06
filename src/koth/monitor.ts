import { getAllActiveGames, endGame, getGameClaims } from '../db/queries'
import type { BotHandler } from '@towns-protocol/bot'
import { formatUSDC } from '../utils/format'
import { winnerMessage } from '../messages'
import { execute } from 'viem/experimental/erc7821'
import type { Client } from 'viem'
import { USDC_ADDRESS, USDC_ABI } from '../constants/usdc'
import { ROYALTY_PERCENT } from './game'

/**
 * Monitors all active games and ends them when timer expires
 * Called periodically by the main bot
 */
export async function monitorGames(
    sendMessage: BotHandler['sendMessage'],
    viemClient: Client,
    appAddress: `0x${string}`
): Promise<void> {
    const activeGames = await getAllActiveGames()

    for (const game of activeGames) {
        const now = Date.now()
        const timerEnd = new Date(game.timerEnd).getTime()

        // Check if timer has expired
        if (now >= timerEnd) {
            console.log(`[MONITOR] Game ${game.id} timer expired. Ending game...`)
            console.log(`[MONITOR] Game details: channel=${game.channelId}, winner=${game.currentKing}, pot=${formatUSDC(game.pot)} USDC`)

            // Get all successful claims to calculate royalties
            const claims = await getGameClaims(game.id)
            console.log(`[ROYALTY] Found ${claims.length} successful claims for game ${game.id}`)

            // Calculate royalties owed to each previous king
            // Map of userId -> total royalties owed
            const royaltiesOwed = new Map<string, number>()

            for (let i = 0; i < claims.length - 1; i++) {
                const claim = claims[i]
                const nextClaim = claims[i + 1]

                // This king gets royalty from the next claim
                const royalty = Math.floor(nextClaim.amount * (ROYALTY_PERCENT / 100))
                const currentTotal = royaltiesOwed.get(claim.userId) || 0
                royaltiesOwed.set(claim.userId, currentTotal + royalty)

                console.log(`[ROYALTY] ${claim.userId} earned ${formatUSDC(royalty)} USDC from next claim (${formatUSDC(nextClaim.amount)} USDC)`)
            }

            // Build batch transaction: pot payout + all royalty payouts
            const calls = []

            // Add pot payout to winner
            calls.push({
                to: USDC_ADDRESS,
                abi: USDC_ABI,
                functionName: 'transfer' as const,
                args: [game.currentKing as `0x${string}`, BigInt(game.pot)]
            })

            console.log(`[PAYOUT] Will pay ${formatUSDC(game.pot)} USDC pot to winner ${game.currentKing}`)

            // Add royalty payouts
            let totalRoyalties = 0
            for (const [userId, amount] of royaltiesOwed.entries()) {
                calls.push({
                    to: USDC_ADDRESS,
                    abi: USDC_ABI,
                    functionName: 'transfer' as const,
                    args: [userId as `0x${string}`, BigInt(amount)]
                })
                totalRoyalties += amount
                console.log(`[ROYALTY] Will pay ${formatUSDC(amount)} USDC royalty to ${userId}`)
            }

            // Execute batch payout
            try {
                console.log(`[PAYOUT] Initiating batch payout for game ${game.id}`)
                console.log(`[PAYOUT] Total calls: ${calls.length} (1 pot + ${calls.length - 1} royalties)`)
                console.log(`[PAYOUT] Total amount: ${formatUSDC(game.pot + totalRoyalties)} USDC`)
                console.log(`[PAYOUT] Bot address: ${appAddress}`)
                console.log(`[PAYOUT] USDC contract: ${USDC_ADDRESS}`)

                const hash = await execute(viemClient, {
                    address: appAddress,
                    account: viemClient.account!,
                    chain: viemClient.chain,
                    calls
                })

                console.log(`[PAYOUT] Transaction submitted: ${hash}`)
                console.log(`[PAYOUT] Waiting for confirmation...`)

                // Wait for transaction to be mined
                const { waitForTransactionReceipt } = await import('viem/actions')
                const receipt = await waitForTransactionReceipt(viemClient, { hash })

                console.log(`[PAYOUT] ✅ SUCCESS - Batch transaction confirmed`)
                console.log(`[PAYOUT] Receipt:`)
                console.log(`[PAYOUT]   Transaction Hash: ${receipt.transactionHash}`)
                console.log(`[PAYOUT]   Block Number: ${receipt.blockNumber}`)
                console.log(`[PAYOUT]   Gas Used: ${receipt.gasUsed.toString()}`)
                console.log(`[PAYOUT]   Status: ${receipt.status}`)
                console.log(`[PAYOUT]   Pot to winner: ${formatUSDC(game.pot)} USDC`)
                console.log(`[PAYOUT]   Total royalties: ${formatUSDC(totalRoyalties)} USDC to ${royaltiesOwed.size} users`)
            } catch (error) {
                console.error(`[PAYOUT] ❌ FAILED - Could not execute batch payout for game ${game.id}`)
                console.error(`[PAYOUT] Error details:`, error)
                console.error(`[PAYOUT] Game info: channel=${game.channelId}, winner=${game.currentKing}, pot=${formatUSDC(game.pot)} USDC`)

                // Log specific error types
                if (error instanceof Error) {
                    console.error(`[PAYOUT] Error message: ${error.message}`)
                    console.error(`[PAYOUT] Error stack:`, error.stack)
                }

                // Continue to announce winner even if payout fails
            }

            // Mark game as ended
            await endGame(game.id)

            // Announce winner with royalties info
            const royaltiesInfo = totalRoyalties > 0
                ? {
                    totalRoyalties: formatUSDC(totalRoyalties),
                    recipientCount: royaltiesOwed.size,
                    recipients: Array.from(royaltiesOwed.keys())
                }
                : undefined

            await sendMessage(
                game.channelId,
                winnerMessage(game.currentKing, formatUSDC(game.pot), royaltiesInfo)
            )

            console.log(`Game ${game.id} ended. Winner: ${game.currentKing}`)
        }
    }
}

/**
 * Start the game monitor interval
 * @param sendMessage - Bot's sendMessage function
 * @param viemClient - Viem client for blockchain transactions
 * @param appAddress - Bot's app contract address
 * @param intervalMs - How often to check (default 5 seconds)
 * @returns The interval ID (can be used to stop monitoring)
 */
export function startGameMonitor(
    sendMessage: BotHandler['sendMessage'],
    viemClient: Client,
    appAddress: `0x${string}`,
    intervalMs: number = 5000
): NodeJS.Timeout {
    console.log(`Starting game monitor with ${intervalMs}ms interval`)

    // Run immediately on start
    monitorGames(sendMessage, viemClient, appAddress).catch((error) => {
        console.error('Error in initial game monitor run:', error)
    })

    // Then run on interval
    const interval = setInterval(() => {
        monitorGames(sendMessage, viemClient, appAddress).catch((error) => {
            console.error('Error monitoring games:', error)
        })
    }, intervalMs)

    return interval
}
