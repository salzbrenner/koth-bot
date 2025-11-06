import type { PlainMessage, SlashCommand } from '@towns-protocol/proto'

const commands = [
    {
        name: 'help',
        description: 'Get help with bot commands',
    },
    {
        name: 'claim',
        description: 'Start game or claim crown with USDC (e.g. /claim 10)',
    },
    {
        name: 'status',
        description: 'Show current King of the Hill game status',
    },
    {
        name: 'test_help',
        description: '[TEST] Preview help message styling',
    },
    {
        name: 'test_ready',
        description: '[TEST] Preview ready-to-start message styling',
    },
    {
        name: 'test_started',
        description: '[TEST] Preview game-started message styling',
    },
    {
        name: 'test_status',
        description: '[TEST] Preview status message styling',
    },
    {
        name: 'test_claim',
        description: '[TEST] Preview crown claim message styling',
    },
] as const satisfies PlainMessage<SlashCommand>[]

export default commands
