import { makeTownsBot, getSmartAccountFromUserId } from "@towns-protocol/bot";
import { Hono } from "hono";
import { logger } from "hono/logger";
import commands from "./commands";
import { initDb } from "./db/db";
import { getActiveGameByChannel } from "./db/queries";
import { startGame, attemptClaim } from "./koth/game";
import { formatETH, formatTimeRemaining } from "./utils/format";
import { helpMessage, readyMessage, gameStartedMessage, statusMessage, newKingMessage } from "./messages";

// Initialize database
initDb();
console.log("Database initialized");

// Track pending game starts (channelId -> smart account address who called /start)
const pendingStarts = new Map<
  string,
  { smartAccountAddress: string; timestamp: number }
>();
const PENDING_START_TIMEOUT = 5 * 60 * 1000; // 5 minutes

// Image URL helper (set BASE_URL env var to your Render URL in production)
const BASE_URL = process.env.BASE_URL || "http://localhost:5123";

export const bot = await makeTownsBot(
  process.env.APP_PRIVATE_DATA!,
  process.env.JWT_SECRET!,
  {
    commands,
  }
);

bot.onSlashCommand("help", async (handler, { channelId }) => {
  await handler.sendMessage(channelId, helpMessage);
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

  await handler.sendMessage(channelId, readyMessage(userId));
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
    statusMessage(
      game.currentKing,
      formatETH(game.currentBid),
      formatETH(game.pot),
      timeRemaining,
      formatETH(minBid)
    )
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
    // Attempt to claim the crown
    const claimResult = await attemptClaim(existingGame, senderAddress, Number(amount));

    if (!claimResult.success) {
      // Claim failed - bid too low
      await handler.sendMessage(
        channelId,
        `**Claim failed!** ${claimResult.reason}\n\nUse \`/status\` to see minimum bid.`
      );
      return;
    }

    // Claim successful! Announce new king
    const game = claimResult.game!;
    const timeRemaining = formatTimeRemaining(game.timerEnd);
    const minNextBid = game.currentBid * (1 + game.minIncrementPercent / 100);

    await handler.sendMessage(
      channelId,
      newKingMessage(
        game.currentKing,
        formatETH(game.currentBid),
        formatETH(game.pot),
        timeRemaining,
        formatETH(minNextBid)
      )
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
    gameStartedMessage(
      game.currentKing,
      formatETH(game.currentBid),
      formatETH(game.pot),
      timeRemaining,
      formatETH(minNextBid)
    )
  );
});

// ========== TEST COMMANDS FOR STYLING ==========
bot.onSlashCommand("test_help", async (handler, { channelId }) => {
  await handler.sendMessage(channelId, helpMessage);
});

bot.onSlashCommand("test_ready", async (handler, { channelId, userId }) => {
  await handler.sendMessage(channelId, readyMessage(userId));
});

bot.onSlashCommand("test_started", async (handler, { channelId, userId }) => {
  await handler.sendMessage(
    channelId,
    gameStartedMessage(userId, "0.0001", "0.0001", "10:00", "0.00012")
  );
});

bot.onSlashCommand("test_status", async (handler, { channelId, userId }) => {
  await handler.sendMessage(
    channelId,
    statusMessage(userId, "0.0001", "0.0001", "8:45", "0.00012")
  );
});

bot.onSlashCommand("test_claim", async (handler, { channelId, userId }) => {
  await handler.sendMessage(
    channelId,
    newKingMessage(userId, "0.00012", "0.00022", "0:30", "0.000144")
  );
});

const { jwtMiddleware, handler } = bot.start();

const app = new Hono();
app.use(logger());

// Serve static files from public directory
app.get("/images/*", async (c) => {
  const path = c.req.path.replace("/images/", "");
  try {
    const file = Bun.file(`./public/images/${path}`);
    if (await file.exists()) {
      return new Response(file);
    }
    return c.notFound();
  } catch (error) {
    return c.notFound();
  }
});

app.post("/webhook", jwtMiddleware, handler);

export default app;
