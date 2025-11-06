import { makeTownsBot, getSmartAccountFromUserId } from "@towns-protocol/bot";
import { Hono } from "hono";
import { logger } from "hono/logger";
import commands from "./commands";
import { initDb } from "./db/db";
import { getActiveGameByChannel } from "./db/queries";
import { startGame } from "./koth/game";
import { formatETH, formatTimeRemaining } from "./utils/format";

// Initialize database
initDb();
console.log("Database initialized");

// Track pending game starts (channelId -> smart account address who called /start)
const pendingStarts = new Map<string, { smartAccountAddress: string; timestamp: number }>();
const PENDING_START_TIMEOUT = 5 * 60 * 1000; // 5 minutes

export const bot = await makeTownsBot(
  process.env.APP_PRIVATE_DATA!,
  process.env.JWT_SECRET!,
  {
    commands,
  }
);

bot.onSlashCommand("help", async (handler, { channelId }) => {
  await handler.sendMessage(
    channelId,
    "**King of the Hill Bot**\n\n" +
      "**How to Play:**\n" +
      "• Use `/start` then tip me ETH to start a game\n" +
      "• Tip me to claim the crown (must be 20% more)\n" +
      "• Timer resets to 10 minutes on each claim\n" +
      "• Last king standing when timer expires wins the pot!\n\n" +
      "**Commands:**\n" +
      "• `/start` - Start a new game (then tip to set initial bid)\n" +
      "• `/status` - Show current game status\n" +
      "• `/help` - Show this message"
  );
});

// /start command - initiate game start
bot.onSlashCommand("start", async (handler, { channelId, userId }) => {
  // Check if game already exists
  const existingGame = await getActiveGameByChannel(channelId);
  if (existingGame) {
    await handler.sendMessage(
      channelId,
      `**Game already active!**\n\nUse \`/status\` to see current state.`
    );
    return;
  }

  // Get user's smart account address (this is what will be in tip event)
  const smartAccountAddress = await getSmartAccountFromUserId(bot, { userId });
  if (!smartAccountAddress) {
    await handler.sendMessage(
      channelId,
      `**Error:** Could not get your smart account address. Please try again.`
    );
    return;
  }

  // Mark this channel as pending start with smart account address
  pendingStarts.set(channelId, { smartAccountAddress, timestamp: Date.now() });

  // Auto-cleanup after timeout
  setTimeout(() => {
    const pending = pendingStarts.get(channelId);
    if (pending && pending.smartAccountAddress === smartAccountAddress) {
      pendingStarts.delete(channelId);
    }
  }, PENDING_START_TIMEOUT);

  await handler.sendMessage(
    channelId,
    `**👑 Ready to start King of the Hill!**\n\n` +
      `<@${userId}> Tip me ETH to set the initial bid and start the game.\n\n` +
      `⏱️ You have 5 minutes to tip, or this will expire.`
  );
});

// /status command
bot.onSlashCommand("status", async (handler, { channelId }) => {
  const game = await getActiveGameByChannel(channelId);

  if (!game) {
    await handler.sendMessage(
      channelId,
      "**No active game in this channel**\n\n" +
        "Tip me ETH to start a King of the Hill game!"
    );
    return;
  }

  const timeRemaining = formatTimeRemaining(game.timerEnd);
  const minBid = game.currentBid * (1 + game.minIncrementPercent / 100);

  await handler.sendMessage(
    channelId,
    `**👑 KING OF THE HILL**\n\n` +
      `**Current King:** <@${game.currentKing}>\n` +
      `**Paid:** ${formatETH(game.currentBid)} ETH\n` +
      `**Pot:** ${formatETH(game.pot)} ETH\n` +
      `**Timer:** ${timeRemaining} ⏱️\n\n` +
      `💡 **Tip me at least ${formatETH(minBid)} ETH to claim the crown!**`
  );
});

// Tip handler - start game or claim crown
bot.onTip(async (handler, event) => {
  // Only process tips sent to the bot
  if (event.receiverAddress.toLowerCase() !== bot.appAddress.toLowerCase()) {
    return;
  }

  const { senderAddress, amount, channelId, spaceId } = event;

  // Check if there's already a game in this channel
  const existingGame = await getActiveGameByChannel(channelId);

  if (existingGame) {
    // Game already exists - will handle claims in Stage 3
    await handler.sendMessage(
      channelId,
      `**Tip received!** Game already active - claiming will be enabled in Stage 3.\n\nUse \`/status\` to see current state.`
    );
    return;
  }

  // Check if there's a pending start for this channel
  const pendingStart = pendingStarts.get(channelId);

  if (!pendingStart) {
    // No pending start - ignore tip or inform user
    await handler.sendMessage(
      channelId,
      `**Thanks for the tip!**\n\nTo start a game, use \`/start\` first, then tip to set the initial bid.`
    );
    return;
  }

  // Check if tip is from the user who called /start
  if (pendingStart.smartAccountAddress !== senderAddress) {
    await handler.sendMessage(
      channelId,
      `**Thanks for the tip!** Only the user who called \`/start\` can start the game.`
    );
    return;
  }

  // Check if pending start has expired
  if (Date.now() - pendingStart.timestamp > PENDING_START_TIMEOUT) {
    pendingStarts.delete(channelId);
    await handler.sendMessage(
      channelId,
      `**Game start expired!** Use \`/start\` again to begin.`
    );
    return;
  }

  // Clear pending start
  pendingStarts.delete(channelId);

  // Start a new game
  const game = await startGame({
    channelId,
    spaceId,
    userId: senderAddress,
    amount: Number(amount),
  });

  const timeRemaining = formatTimeRemaining(game.timerEnd);
  const minNextBid = game.currentBid * (1 + game.minIncrementPercent / 100);

  await handler.sendMessage(
    channelId,
    `**👑 KING OF THE HILL STARTED!**\n\n` +
      `**Current King:** <@${game.currentKing}>\n` +
      `**Paid:** ${formatETH(game.currentBid)} ETH\n` +
      `**Pot:** ${formatETH(game.pot)} ETH\n` +
      `**Timer:** ${timeRemaining} ⏱️\n\n` +
      `💡 **Tip me at least ${formatETH(minNextBid)} ETH to claim the crown!**`
  );
});
const { jwtMiddleware, handler } = bot.start();

const app = new Hono();
app.use(logger());
app.post("/webhook", jwtMiddleware, handler);

export default app;
