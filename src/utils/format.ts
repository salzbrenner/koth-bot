import { formatEther, formatUnits } from 'viem'
import { USDC_DECIMALS } from '../constants/usdc'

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

export function formatUSDC(amount: number | bigint | string): string {
    if (typeof amount === 'bigint') {
        return formatUnits(amount, USDC_DECIMALS)
    }
    if (typeof amount === 'string') {
        return formatUnits(BigInt(amount), USDC_DECIMALS)
    }
    // For numbers, ensure it's an integer by rounding
    return formatUnits(BigInt(Math.floor(amount)), USDC_DECIMALS)
}

export function parseUSDC(amount: string | number): bigint {
    // Convert to string and parse as USDC (6 decimals)
    const amountStr = typeof amount === 'number' ? amount.toString() : amount
    const [whole, decimal = ''] = amountStr.split('.')
    const paddedDecimal = decimal.padEnd(USDC_DECIMALS, '0').slice(0, USDC_DECIMALS)
    return BigInt(whole + paddedDecimal)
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
