import type { BotHandler } from '@towns-protocol/bot'
import {
    helpMessage,
    readyMessage,
    gameStartedMessage,
    statusMessage,
    newKingMessage,
} from '../messages'

export async function handleTestHelp(
    handler: BotHandler,
    event: { channelId: string }
) {
    await handler.sendMessage(event.channelId, helpMessage)
}

export async function handleTestReady(
    handler: BotHandler,
    event: { channelId: string; userId: string }
) {
    await handler.sendMessage(event.channelId, readyMessage(event.userId))
}

export async function handleTestStarted(
    handler: BotHandler,
    event: { channelId: string; userId: string }
) {
    await handler.sendMessage(
        event.channelId,
        gameStartedMessage(event.userId, "0.0001", "0.0001", "10:00", "0.00012")
    )
}

export async function handleTestStatus(
    handler: BotHandler,
    event: { channelId: string; userId: string }
) {
    await handler.sendMessage(
        event.channelId,
        statusMessage(event.userId, "0.0001", "0.0001", "8:45", "0.00012")
    )
}

export async function handleTestClaim(
    handler: BotHandler,
    event: { channelId: string; userId: string }
) {
    await handler.sendMessage(
        event.channelId,
        newKingMessage(event.userId, "0.00012", "0.00022", "0:30", "0.000144")
    )
}
