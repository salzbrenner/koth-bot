export function statusMessage(
    kingAddress: string,
    bidAmount: string,
    potAmount: string,
    timeRemaining: string,
    minNextBid: string
): string {
    return `\`\`\`
═══════════════════════════════════════════════
     ██████╗██╗   ██╗██████╗ ██████╗ ███████╗███╗   ██╗████████╗
    ██╔════╝██║   ██║██╔══██╗██╔══██╗██╔════╝████╗  ██║╚══██╔══╝
    ██║     ██║   ██║██████╔╝██████╔╝█████╗  ██╔██╗ ██║   ██║
    ██║     ██║   ██║██╔══██╗██╔══██╗██╔══╝  ██║╚██╗██║   ██║
    ╚██████╗╚██████╔╝██║  ██║██║  ██║███████╗██║ ╚████║   ██║
     ╚═════╝ ╚═════╝ ╚═╝  ╚═╝╚═╝  ╚═╝╚══════╝╚═╝  ╚═══╝   ╚═╝
                      👑 KING 👑
═══════════════════════════════════════════════

  KING    ${kingAddress.slice(0, 12)}...
  PAID    ${bidAmount} USDC
  POT     ${potAmount} USDC
  TIMER   ${timeRemaining} ⏱️

───────────────────────────────────────────────
  💰 /claim ${minNextBid} TO CLAIM CROWN
═══════════════════════════════════════════════
\`\`\`
<@${kingAddress}> is the current king!`
}
