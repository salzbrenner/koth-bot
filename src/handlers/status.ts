import type { BotHandler } from '@towns-protocol/bot'
import { getActiveGameByChannel } from '../db/queries'
import { formatTimeRemaining, formatUSDC } from '../utils/format'
import { statusMessage } from '../messages'

export async function handleStatus(
    handler: BotHandler,
    event: { channelId: string }
) {
    const game = await getActiveGameByChannel(event.channelId)

    if (!game) {
        await handler.sendMessage(
            event.channelId,
            "**No active game in this channel**\n\n" +
            "Use `/claim <amount>` to start a new game!\n\nExample: `/claim 10` to start with 10 USDC"
        )
        return
    }

    const timeRemaining = formatTimeRemaining(game.timerEnd)
    const minBid = game.currentBid * (1 + game.minIncrementPercent / 100)

    await handler.sendMessage(
        event.channelId,
        statusMessage(
            game.currentKing,
            formatUSDC(game.currentBid),
            formatUSDC(game.pot),
            timeRemaining,
            formatUSDC(minBid)
        )
    )
}
