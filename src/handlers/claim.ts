import type { BotHandler } from '@towns-protocol/bot'
import { getSmartAccountFromUserId } from '@towns-protocol/bot'
import { encodeFunctionData } from 'viem'
import { getActiveGameByChannel } from '../db/queries'
import { parseUSDC, formatUSDC } from '../utils/format'
import { USDC_ADDRESS, USDC_ABI } from '../constants/usdc'

// Track pending game starts (channelId -> pending state)
export const pendingStarts = new Map<
    string,
    { smartAccountAddress: `0x${string}`; timestamp: number }
>()

export async function handleClaim(
    handler: BotHandler,
    event: {
        channelId: string
        userId: string
        args: string[]
    },
    bot: any // Bot instance for accessing viem and appAddress
) {
    // Check if game exists first (to determine default amount)
    const existingGame = await getActiveGameByChannel(event.channelId)

    // Parse amount from args, or use default
    let amountNum: number
    let usdcAmount: bigint

    if (event.args.length === 0) {
        // No amount specified - use minimum required bid
        if (!existingGame) {
            // No game exists and no amount specified - need an amount to start
            await handler.sendMessage(
                event.channelId,
                `**No game active!**\n\nTo start a game, specify an amount: \`/claim <amount>\`\n\nExample: \`/claim 10\` to start with 10 USDC`
            )
            return
        }

        // Game exists - use minimum required bid
        const minBid = existingGame.currentBid * (1 + existingGame.minIncrementPercent / 100)
        usdcAmount = BigInt(Math.ceil(minBid))
        amountNum = Number(formatUSDC(usdcAmount))
    } else {
        // Amount specified - parse and validate
        const amountStr = event.args[0]
        amountNum = parseFloat(amountStr)

        if (isNaN(amountNum) || amountNum <= 0) {
            await handler.sendMessage(
                event.channelId,
                `**Invalid amount:** ${amountStr}\n\nPlease specify a positive number (e.g. \`/claim 10\`)`
            )
            return
        }

        // Convert USDC amount to smallest unit (6 decimals)
        usdcAmount = parseUSDC(amountNum)
    }

    // Get smart account address (needed for both cases)
    const smartAccountAddress = (await getSmartAccountFromUserId(bot, {
        userId: event.userId as `0x${string}`,
    })) as `0x${string}` | null

    if (!smartAccountAddress) {
        await handler.sendMessage(
            event.channelId,
            `**Error:** Could not get your smart account address. Please try again.`
        )
        return
    }

    // If no game exists, start a new game
    if (!existingGame) {
        // Mark channel as having a pending start
        pendingStarts.set(event.channelId, {
            smartAccountAddress,
            timestamp: Date.now(),
        })

        // Encode USDC transfer call
        const transferData = encodeFunctionData({
            abi: USDC_ABI,
            functionName: "transfer",
            args: [bot.appAddress as `0x${string}`, usdcAmount],
        })

        // Send message first
        await handler.sendMessage(
            event.channelId,
            `**Starting game with ${amountNum} USDC!**\n\nApprove the transaction below to become the first king.`
        )

        // Create interaction request
        await handler.sendInteractionRequest(event.channelId, {
            content: {
                case: "transaction",
                value: {
                    id: crypto.randomUUID(),
                    title: `Claim Crown - ${amountNum} USDC`,
                    subtitle: "Start the game and become the first king",
                    content: {
                        case: "evm",
                        value: {
                            chainId: bot.viem.chain!.id.toString(),
                            to: USDC_ADDRESS,
                            value: "0",
                            data: transferData,
                            signerWallet: smartAccountAddress,
                        },
                    },
                },
            },
        })
        return
    }

    // Game exists - validate claim amount BEFORE sending transaction
    const minBid =
        existingGame.currentBid * (1 + existingGame.minIncrementPercent / 100)

    if (Number(usdcAmount) < minBid) {
        await handler.sendMessage(
            event.channelId,
            `**Bid too low!**\n\nMinimum bid: ${formatUSDC(
                minBid
            )} USDC\nYour bid: ${amountNum} USDC\n\nYou need to bid at least ${existingGame.minIncrementPercent}% more than the current bid.`
        )
        return
    }

    // Encode USDC transfer call for claiming crown
    const transferData = encodeFunctionData({
        abi: USDC_ABI,
        functionName: "transfer",
        args: [bot.appAddress as `0x${string}`, usdcAmount],
    })

    // Send message first (indicate if using default minimum)
    const isDefaultAmount = event.args.length === 0
    const claimMessage = isDefaultAmount
        ? `**Claiming crown with ${amountNum} USDC (minimum bid)!**\n\nApprove the transaction below to dethrone the king.`
        : `**Claiming crown with ${amountNum} USDC!**\n\nApprove the transaction below to dethrone the king.`

    await handler.sendMessage(event.channelId, claimMessage)

    // Create interaction request
    await handler.sendInteractionRequest(event.channelId, {
        content: {
            case: "transaction",
            value: {
                id: crypto.randomUUID(),
                title: `Claim Crown - ${amountNum} USDC`,
                subtitle: "Dethrone the current king",
                content: {
                    case: "evm",
                    value: {
                        chainId: bot.viem.chain!.id.toString(),
                        to: USDC_ADDRESS,
                        value: "0",
                        data: transferData,
                        signerWallet: smartAccountAddress,
                    },
                },
            },
        },
    })
}
