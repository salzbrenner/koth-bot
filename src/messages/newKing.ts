export function newKingMessage(
    kingAddress: string,
    bidAmount: string,
    potAmount: string,
    timeRemaining: string,
    minNextBid: string
): string {
    return `\`\`\`
═══════════════════════════════════════════════
    ███╗   ██╗███████╗██╗    ██╗    ██╗  ██╗██╗███╗   ██╗ ██████╗
    ████╗  ██║██╔════╝██║    ██║    ██║ ██╔╝██║████╗  ██║██╔════╝
    ██╔██╗ ██║█████╗  ██║ █╗ ██║    █████╔╝ ██║██╔██╗ ██║██║  ███╗
    ██║╚██╗██║██╔══╝  ██║███╗██║    ██╔═██╗ ██║██║╚██╗██║██║   ██║
    ██║ ╚████║███████╗╚███╔███╔╝    ██║  ██╗██║██║ ╚████║╚██████╔╝
    ╚═╝  ╚═══╝╚══════╝ ╚══╝╚══╝     ╚═╝  ╚═╝╚═╝╚═╝  ╚═══╝ ╚═════╝
                         👑 CROWNED! 👑
═══════════════════════════════════════════════

  KING    ${kingAddress.slice(0, 12)}...
  PAID    ${bidAmount} ETH
  POT     ${potAmount} ETH
  TIMER   ${timeRemaining} ⏱️

───────────────────────────────────────────────
  💰 TIP ${minNextBid} ETH TO CLAIM CROWN
═══════════════════════════════════════════════
\`\`\`
<@${kingAddress}> claimed the crown!`
}
