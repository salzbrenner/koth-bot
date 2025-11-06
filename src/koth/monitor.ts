import { getAllActiveGames, endGame } from '../db/queries'
import type { BotHandler } from '@towns-protocol/bot'
import { formatUSDC } from '../utils/format'
import { winnerMessage } from '../messages'
import { execute } from 'viem/experimental/erc7821'
import type { Client } from 'viem'
import { USDC_ADDRESS, USDC_ABI } from '../constants/usdc'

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
            console.log(`Game ${game.id} timer expired. Ending game...`)

            // Payout the pot to the winner
            try {
                console.log(`Paying out ${formatUSDC(game.pot)} USDC to winner ${game.currentKing}`)

                const hash = await execute(viemClient, {
                    address: appAddress,
                    account: viemClient.account!,
                    chain: viemClient.chain,
                    calls: [{
                        to: USDC_ADDRESS,
                        abi: USDC_ABI,
                        functionName: 'transfer',
                        args: [game.currentKing as `0x${string}`, BigInt(game.pot)]
                    }]
                })

                console.log(`Payout transaction sent: ${hash}`)

                // Wait for transaction to be mined
                const { waitForTransactionReceipt } = await import('viem/actions')
                await waitForTransactionReceipt(viemClient, { hash })

                console.log(`Payout transaction confirmed: ${hash}`)
            } catch (error) {
                console.error(`Failed to payout pot for game ${game.id}:`, error)
                // Continue to announce winner even if payout fails
            }

            // Mark game as ended
            await endGame(game.id)

            // Announce winner
            await sendMessage(
                game.channelId,
                winnerMessage(game.currentKing, formatUSDC(game.pot))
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
