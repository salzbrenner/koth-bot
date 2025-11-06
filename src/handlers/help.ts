import type { BotHandler } from '@towns-protocol/bot'
import { helpMessage } from '../messages'

export async function handleHelp(
    handler: BotHandler,
    event: { channelId: string }
) {
    await handler.sendMessage(event.channelId, helpMessage)
}
