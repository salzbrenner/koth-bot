export function gameStartedMessage(
    kingAddress: string,
    bidAmount: string,
    potAmount: string,
    timeRemaining: string,
    minNextBid: string
): string {
    return `\`\`\`
═══════════════════════════════════════════════
     ██████╗  █████╗ ███╗   ███╗███████╗
    ██╔════╝ ██╔══██╗████╗ ████║██╔════╝
    ██║  ███╗███████║██╔████╔██║█████╗
    ██║   ██║██╔══██║██║╚██╔╝██║██╔══╝
    ╚██████╔╝██║  ██║██║ ╚═╝ ██║███████╗
     ╚═════╝ ╚═╝  ╚═╝╚═╝     ╚═╝╚══════╝
           🎮 STARTED! 🎮
═══════════════════════════════════════════════

  KING    ${kingAddress.slice(0, 12)}...
  PAID    ${bidAmount} ETH
  POT     ${potAmount} ETH
  TIMER   ${timeRemaining} ⏱️

───────────────────────────────────────────────
  💰 TIP ${minNextBid} ETH TO CLAIM CROWN
═══════════════════════════════════════════════
\`\`\`
<@${kingAddress}> is the first king! Good luck!`
}
