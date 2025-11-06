import type { PlainMessage, SlashCommand } from '@towns-protocol/proto'

const commands = [
    {
        name: 'help',
        description: 'Get help with bot commands',
    },
    {
        name: 'start',
        description: 'Start a new King of the Hill game (then tip to set initial bid)',
    },
    {
        name: 'status',
        description: 'Show current King of the Hill game status',
    },
] as const satisfies PlainMessage<SlashCommand>[]

export default commands
