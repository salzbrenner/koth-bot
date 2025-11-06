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
  PAID    ${bidAmount} USDC
  POT     ${potAmount} USDC
  TIMER   ${timeRemaining} ⏱️

───────────────────────────────────────────────
  💰 /claim ${minNextBid} TO CLAIM CROWN
═══════════════════════════════════════════════
\`\`\`
<@${kingAddress}> is the first king! Good luck!

\`\`\`
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
\`\`\``
}
