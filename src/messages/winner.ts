export function winnerMessage(
    kingAddress: string,
    potAmount: string,
    royaltiesInfo?: { totalRoyalties: string; recipientCount: number; recipients: string[] }
): string {
    const royaltiesText = royaltiesInfo
        ? `\n\n💰 **Royalties paid:** ${royaltiesInfo.totalRoyalties} USDC to ${royaltiesInfo.recipients.map(addr => `<@${addr}>`).join(', ')}`
        : ''

    return `\`\`\`
═══════════════════════════════════════════════
    ██╗    ██╗██╗███╗   ██╗███╗   ██╗███████╗██████╗
    ██║    ██║██║████╗  ██║████╗  ██║██╔════╝██╔══██╗
    ██║ █╗ ██║██║██╔██╗ ██║██╔██╗ ██║█████╗  ██████╔╝
    ██║███╗██║██║██║╚██╗██║██║╚██╗██║██╔══╝  ██╔══██╗
    ╚███╔███╔╝██║██║ ╚████║██║ ╚████║███████╗██║  ██║
     ╚══╝╚══╝ ╚═╝╚═╝  ╚═══╝╚═╝  ╚═══╝╚══════╝╚═╝  ╚═╝
                    🏆 GAME OVER 🏆
═══════════════════════════════════════════════

  WINNER   ${kingAddress.slice(0, 12)}...
  PRIZE    ${potAmount} USDC

═══════════════════════════════════════════════
\`\`\`
<@${kingAddress}> wins the pot! 🎉${royaltiesText}

Start a new game with \`/claim <amount>\`!

\`\`\`
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
\`\`\``
}
