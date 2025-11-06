import { formatEther } from 'viem'

export function formatETH(wei: number | bigint | string): string {
    if (typeof wei === 'bigint') {
        return formatEther(wei)
    }
    if (typeof wei === 'string') {
        return formatEther(BigInt(wei))
    }
    // For numbers, ensure it's an integer by rounding
    return formatEther(BigInt(Math.floor(wei)))
}

export function formatTimeRemaining(timerEnd: Date): string {
    const now = Date.now()
    const remaining = timerEnd.getTime() - now

    if (remaining <= 0) {
        return '0:00'
    }

    const minutes = Math.floor(remaining / 60000)
    const seconds = Math.floor((remaining % 60000) / 1000)

    return `${minutes}:${seconds.toString().padStart(2, '0')}`
}
