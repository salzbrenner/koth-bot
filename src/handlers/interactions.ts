import type { BotHandler } from '@towns-protocol/bot'
import { getActiveGameByChannel } from '../db/queries'
import { startGame, attemptClaim } from '../koth/game'
import { formatTimeRemaining, formatUSDC } from '../utils/format'
import { gameStartedMessage, newKingMessage } from '../messages'
import { USDC_ADDRESS } from '../constants/usdc'
import { pendingStarts } from './claim'

export async function handleInteractionResponse(
    handler: BotHandler,
    event: any,
    bot: any // Bot instance for accessing viem and appAddress
) {
    // Extract transaction hash and request ID
    if (event.response.payload.content?.case !== "transaction") {
        return // Only handle transaction responses
    }

    const { txHash } = event.response.payload.content.value
    const { channelId, spaceId, userId } = event

    console.log(`Transaction confirmed by ${userId}: ${txHash}`)

    // Wait for transaction to be confirmed
    try {
        const { waitForTransactionReceipt } = await import("viem/actions")
        const receipt = await waitForTransactionReceipt(bot.viem, {
            hash: txHash as `0x${string}`,
            confirmations: 1,
        })

        if (receipt.status !== "success") {
            await handler.sendMessage(
                channelId,
                `**Transaction failed!** Please try again.`
            )
            return
        }

        // Decode the transaction to get the USDC amount
        const transferEvent = receipt.logs.find(
            (log) =>
                log.address.toLowerCase() === USDC_ADDRESS.toLowerCase() &&
                log.topics[0] === "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef"
        )

        if (!transferEvent) {
            console.error("No USDC transfer found in transaction")
            await handler.sendMessage(
                channelId,
                `**Error:** Could not verify USDC transfer.`
            )
            return
        }

        // Extract amount from Transfer event data
        const usdcAmount = BigInt(transferEvent.data)
        const amountNum = Number(usdcAmount)

        console.log(`[onInteractionResponse] USDC transfer confirmed: ${formatUSDC(usdcAmount)} USDC`)

        // Use mutex to prevent race conditions when multiple claims happen simultaneously
        const { gameMutex } = await import('../utils/mutex')

        await gameMutex.runExclusive(channelId, async () => {
            // Check if there's an existing game (inside mutex to get fresh data)
            const existingGame = await getActiveGameByChannel(channelId)

            if (!existingGame) {
            // This is the first claim - start the game
            const pendingStart = pendingStarts.get(channelId)
            if (!pendingStart) {
                await handler.sendMessage(
                    channelId,
                    `**No game active!**\n\nUse \`/claim <amount>\` to begin a new game.`
                )
                return
            }

            pendingStarts.delete(channelId)

            const game = await startGame({
                channelId,
                spaceId,
                userId,
                amount: amountNum,
            })

            // Record the initial claim
            const { addClaim } = await import('../db/queries')
            await addClaim(game.id, userId, amountNum, true)

            const timeRemaining = formatTimeRemaining(game.timerEnd)
            const minNextBid = game.currentBid * (1 + game.minIncrementPercent / 100)

            await handler.sendMessage(
                channelId,
                gameStartedMessage(
                    game.currentKing,
                    formatUSDC(game.currentBid),
                    formatUSDC(game.pot),
                    timeRemaining,
                    formatUSDC(minNextBid)
                )
            )
        } else {
            const claimResult = await attemptClaim(existingGame, userId, amountNum)

            if (!claimResult.success) {
                // Claim failed but USDC was already transferred - refund the user
                console.log(`[REFUND] Claim failed, initiating refund for ${userId}`)
                console.log(`[REFUND] Refund amount: ${amountNum} USDC (${usdcAmount} wei)`)
                console.log(`[REFUND] Reason: ${claimResult.reason}`)

                try {
                    const { execute } = await import('viem/experimental/erc7821')
                    const { USDC_ADDRESS, USDC_ABI } = await import('../constants/usdc')

                    const refundHash = await execute(bot.viem, {
                        address: bot.appAddress,
                        account: bot.viem.account,
                        chain: bot.viem.chain,
                        calls: [{
                            to: USDC_ADDRESS,
                            abi: USDC_ABI,
                            functionName: 'transfer',
                            args: [userId as `0x${string}`, usdcAmount]
                        }]
                    })

                    console.log(`[REFUND] Transaction submitted: ${refundHash}`)

                    // Wait for refund confirmation
                    const { waitForTransactionReceipt } = await import('viem/actions')
                    await waitForTransactionReceipt(bot.viem, { hash: refundHash })

                    console.log(`[REFUND] ✅ SUCCESS - Refund confirmed`)

                    await handler.sendMessage(
                        channelId,
                        `**Claim failed!** ${claimResult.reason}\n\n✅ Your ${formatUSDC(usdcAmount)} USDC has been refunded.`
                    )
                } catch (refundError) {
                    console.error(`[REFUND] ❌ FAILED - Could not refund user`, refundError)
                    await handler.sendMessage(
                        channelId,
                        `**Claim failed!** ${claimResult.reason}\n\n⚠️ Refund failed - please contact support. Amount: ${formatUSDC(usdcAmount)} USDC`
                    )
                }
                return
            }

            const game = claimResult.game!
            const timeRemaining = formatTimeRemaining(game.timerEnd)
            const minNextBid = game.currentBid * (1 + game.minIncrementPercent / 100)

            await handler.sendMessage(
                channelId,
                newKingMessage(
                    game.currentKing,
                    formatUSDC(game.currentBid),
                    formatUSDC(game.pot),
                    timeRemaining,
                    formatUSDC(minNextBid)
                )
            )
            }
        }) // End of mutex.runExclusive
    } catch (error) {
        console.error("[onInteractionResponse] Error:", error)
        await handler.sendMessage(
            channelId,
            `**Error:** Failed to process transaction.`
        )
    }
}
