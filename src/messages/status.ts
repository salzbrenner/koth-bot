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
  PAID    ${bidAmount} ETH
  POT     ${potAmount} ETH
  TIMER   ${timeRemaining} ⏱️

───────────────────────────────────────────────
  💰 TIP ${minNextBid} ETH TO CLAIM CROWN
═══════════════════════════════════════════════
\`\`\`
<@${kingAddress}> is the current king!`
}
