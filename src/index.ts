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
  await handler.sendMessage(
    channelId,
    "```\n" +
      "═══════════════════════════════════════════════\n" +
      "           ██╗  ██╗ ██████╗ ████████╗██╗  ██╗\n" +
      "           ██║ ██╔╝██╔═══██╗╚══██╔══╝██║  ██║\n" +
      "           █████╔╝ ██║   ██║   ██║   ███████║\n" +
      "           ██╔═██╗ ██║   ██║   ██║   ██╔══██║\n" +
      "           ██║  ██╗╚██████╔╝   ██║   ██║  ██║\n" +
      "           ╚═╝  ╚═╝ ╚═════╝    ╚═╝   ╚═╝  ╚═╝\n" +
      "═══════════════════════════════════════════════\n" +
      "\n" +
      "  HOW TO PLAY:\n" +
      "  • /start then tip ETH to begin\n" +
      "  • Tip to claim crown (20% more)\n" +
      "  • Timer resets to 10min each claim\n" +
      "  • Last king standing wins pot!\n" +
      "\n" +
      "  COMMANDS:\n" +
      "  /start  → Start new game\n" +
      "  /status → Current game status\n" +
      "  /help   → This message\n" +
      "\n" +
      "═══════════════════════════════════════════════\n" +
      "```"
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
    "```\n" +
      "═══════════════════════════════════════════════\n" +
      "        ██████╗ ███████╗ █████╗ ██████╗ ██╗   ██╗\n" +
      "        ██╔══██╗██╔════╝██╔══██╗██╔══██╗╚██╗ ██╔╝\n" +
      "        ██████╔╝█████╗  ███████║██║  ██║ ╚████╔╝ \n" +
      "        ██╔══██╗██╔══╝  ██╔══██║██║  ██║  ╚██╔╝  \n" +
      "        ██║  ██║███████╗██║  ██║██████╔╝   ██║   \n" +
      "        ╚═╝  ╚═╝╚══════╝╚═╝  ╚═╝╚═════╝    ╚═╝   \n" +
      "═══════════════════════════════════════════════\n" +
      "            ⚔️  PREPARE FOR BATTLE  ⚔️\n" +
      "\n" +
      "       .:--:------------::::::--:::::::::::::::\n" +
      "       =----:------------::...::::::::::::::::::\n" +
      "       -------:----==------::::::::::::::::::::\n" +
      "       --------::-:-----------:::::::::::::::::\n" +
      "       ---:---::::::-------------::::::::::+***\n" +
      "       ::::--::::::::-------------------:::+##*\n" +
      "       ::::::-----:::-----------------::--+####\n" +
      "       ::::-------------------------------+####\n" +
      "       :::-----------------------------::-+####\n" +
      "       ----------------------------:::----*####\n" +
      "       ==------------------------::-------+##%%\n" +
      "       =====-===---------------:::------::-*###\n" +
      "       ==========----------:::::---------::+###\n" +
      "       ==========------------::-------:-:::-*=*\n" +
      "       ============-----------------------:-=+*\n" +
      "       ==============-----------------------=*#\n" +
      "       ================--------------------==*#\n" +
      "       =====================---------------+###\n" +
      "       ======================-------------*####\n" +
      "       =======================-----------**####\n" +
      "       =======================-----------=+*###\n" +
      "\n" +
      "═══════════════════════════════════════════════\n" +
      "```\n" +
      `<@${userId}> **TIP ETH TO ENTER THE ARENA**\n\n` +
      `⏱️ You have **5 minutes** to claim your stake`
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
    "```\n" +
      "═══════════════════════════════════════════════\n" +
      "     ██████╗██╗   ██╗██████╗ ██████╗ ███████╗███╗   ██╗████████╗\n" +
      "    ██╔════╝██║   ██║██╔══██╗██╔══██╗██╔════╝████╗  ██║╚══██╔══╝\n" +
      "    ██║     ██║   ██║██████╔╝██████╔╝█████╗  ██╔██╗ ██║   ██║   \n" +
      "    ██║     ██║   ██║██╔══██╗██╔══██╗██╔══╝  ██║╚██╗██║   ██║   \n" +
      "    ╚██████╗╚██████╔╝██║  ██║██║  ██║███████╗██║ ╚████║   ██║   \n" +
      "     ╚═════╝ ╚═════╝ ╚═╝  ╚═╝╚═╝  ╚═╝╚══════╝╚═╝  ╚═══╝   ╚═╝   \n" +
      "                      👑 KING 👑\n" +
      "═══════════════════════════════════════════════\n" +
      "\n" +
      `  KING    ${game.currentKing.slice(0, 12)}...\n` +
      `  PAID    ${formatETH(game.currentBid)} ETH\n` +
      `  POT     ${formatETH(game.pot)} ETH\n` +
      `  TIMER   ${timeRemaining} ⏱️\n` +
      "\n" +
      "───────────────────────────────────────────────\n" +
      `  💰 TIP ${formatETH(minBid)} ETH TO CLAIM CROWN\n` +
      "═══════════════════════════════════════════════\n" +
      "```\n" +
      `<@${game.currentKing}> is the current king!`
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
    "```\n" +
      "═══════════════════════════════════════════════\n" +
      "     ██████╗  █████╗ ███╗   ███╗███████╗\n" +
      "    ██╔════╝ ██╔══██╗████╗ ████║██╔════╝\n" +
      "    ██║  ███╗███████║██╔████╔██║█████╗  \n" +
      "    ██║   ██║██╔══██║██║╚██╔╝██║██╔══╝  \n" +
      "    ╚██████╔╝██║  ██║██║ ╚═╝ ██║███████╗\n" +
      "     ╚═════╝ ╚═╝  ╚═╝╚═╝     ╚═╝╚══════╝\n" +
      "           🎮 STARTED! 🎮\n" +
      "═══════════════════════════════════════════════\n" +
      "\n" +
      `  KING    ${game.currentKing.slice(0, 12)}...\n` +
      `  PAID    ${formatETH(game.currentBid)} ETH\n` +
      `  POT     ${formatETH(game.pot)} ETH\n` +
      `  TIMER   ${timeRemaining} ⏱️\n` +
      "\n" +
      "───────────────────────────────────────────────\n" +
      `  💰 TIP ${formatETH(minNextBid)} ETH TO CLAIM CROWN\n` +
      "═══════════════════════════════════════════════\n" +
      "```\n" +
      `<@${game.currentKing}> is the first king! Good luck!`
  );
});

// ========== TEST COMMANDS FOR STYLING ==========
bot.onSlashCommand("test_help", async (handler, { channelId }) => {
  await handler.sendMessage(
    channelId,
    "```\n" +
      "═══════════════════════════════════════════════\n" +
      "           ██╗  ██╗ ██████╗ ████████╗██╗  ██╗\n" +
      "           ██║ ██╔╝██╔═══██╗╚══██╔══╝██║  ██║\n" +
      "           █████╔╝ ██║   ██║   ██║   ███████║\n" +
      "           ██╔═██╗ ██║   ██║   ██║   ██╔══██║\n" +
      "           ██║  ██╗╚██████╔╝   ██║   ██║  ██║\n" +
      "           ╚═╝  ╚═╝ ╚═════╝    ╚═╝   ╚═╝  ╚═╝\n" +
      "═══════════════════════════════════════════════\n" +
      "\n" +
      "  HOW TO PLAY:\n" +
      "  • /start then tip ETH to begin\n" +
      "  • Tip to claim crown (20% more)\n" +
      "  • Timer resets to 10min each claim\n" +
      "  • Last king standing wins pot!\n" +
      "\n" +
      "  COMMANDS:\n" +
      "  /start  → Start new game\n" +
      "  /status → Current game status\n" +
      "  /help   → This message\n" +
      "\n" +
      "═══════════════════════════════════════════════\n" +
      "```"
  );
});

bot.onSlashCommand("test_ready", async (handler, { channelId, userId }) => {
  // Example: Uncomment and add knight.png to public/images/ to use
  // const attachments = [{
  //   type: 'image' as const,
  //   url: getImageUrl('knight.png'),
  //   alt: 'Medieval knight preparing for battle'
  // }];

  await handler.sendMessage(
    channelId,
    "```\n" +
      "═══════════════════════════════════════════════\n" +
      "        ██████╗ ███████╗ █████╗ ██████╗ ██╗   ██╗\n" +
      "        ██╔══██╗██╔════╝██╔══██╗██╔══██╗╚██╗ ██╔╝\n" +
      "        ██████╔╝█████╗  ███████║██║  ██║ ╚████╔╝ \n" +
      "        ██╔══██╗██╔══╝  ██╔══██║██║  ██║  ╚██╔╝  \n" +
      "        ██║  ██║███████╗██║  ██║██████╔╝   ██║   \n" +
      "        ╚═╝  ╚═╝╚══════╝╚═╝  ╚═╝╚═════╝    ╚═╝   \n" +
      "═══════════════════════════════════════════════\n" +
      "            ⚔️  PREPARE FOR BATTLE  ⚔️\n" +
      "\n" +
      "       .:--:------------::::::--:::::::::::::::\n" +
      "       =----:------------::...::::::::::::::::::\n" +
      "       -------:----==------::::::::::::::::::::\n" +
      "       --------::-:-----------:::::::::::::::::\n" +
      "       ---:---::::::-------------::::::::::+***\n" +
      "       ::::--::::::::-------------------:::+##*\n" +
      "       ::::::-----:::-----------------::--+####\n" +
      "       ::::-------------------------------+####\n" +
      "       :::-----------------------------::-+####\n" +
      "       ----------------------------:::----*####\n" +
      "       ==------------------------::-------+##%%\n" +
      "       =====-===---------------:::------::-*###\n" +
      "       ==========----------:::::---------::+###\n" +
      "       ==========------------::-------:-:::-*=*\n" +
      "       ============-----------------------:-=+*\n" +
      "       ==============-----------------------=*#\n" +
      "       ================--------------------==*#\n" +
      "       =====================---------------+###\n" +
      "       ======================-------------*####\n" +
      "       =======================-----------**####\n" +
      "       =======================-----------=+*###\n" +
      "\n" +
      "═══════════════════════════════════════════════\n" +
      "```\n" +
      `<@${userId}> **TIP ETH TO ENTER THE ARENA**\n\n` +
      `⏱️ You have **5 minutes** to claim your stake`
  );
});

bot.onSlashCommand("test_started", async (handler, { channelId, userId }) => {
  await handler.sendMessage(
    channelId,
    "```\n" +
      "═══════════════════════════════════════════════\n" +
      "     ██████╗  █████╗ ███╗   ███╗███████╗\n" +
      "    ██╔════╝ ██╔══██╗████╗ ████║██╔════╝\n" +
      "    ██║  ███╗███████║██╔████╔██║█████╗  \n" +
      "    ██║   ██║██╔══██║██║╚██╔╝██║██╔══╝  \n" +
      "    ╚██████╔╝██║  ██║██║ ╚═╝ ██║███████╗\n" +
      "     ╚═════╝ ╚═╝  ╚═╝╚═╝     ╚═╝╚══════╝\n" +
      "           🎮 STARTED! 🎮\n" +
      "═══════════════════════════════════════════════\n" +
      "\n" +
      "  KING    0xb2f87c9E9...\n" +
      "  PAID    0.0001 ETH\n" +
      "  POT     0.0001 ETH\n" +
      "  TIMER   10:00 ⏱️\n" +
      "\n" +
      "───────────────────────────────────────────────\n" +
      "  💰 TIP 0.00012 ETH TO CLAIM CROWN\n" +
      "═══════════════════════════════════════════════\n" +
      "```\n" +
      `<@${userId}> is the first king! Good luck!`
  );
});

bot.onSlashCommand("test_status", async (handler, { channelId, userId }) => {
  await handler.sendMessage(
    channelId,
    "```\n" +
      "═══════════════════════════════════════════════\n" +
      "     ██████╗██╗   ██╗██████╗ ██████╗ ███████╗███╗   ██╗████████╗\n" +
      "    ██╔════╝██║   ██║██╔══██╗██╔══██╗██╔════╝████╗  ██║╚══██╔══╝\n" +
      "    ██║     ██║   ██║██████╔╝██████╔╝█████╗  ██╔██╗ ██║   ██║   \n" +
      "    ██║     ██║   ██║██╔══██╗██╔══██╗██╔══╝  ██║╚██╗██║   ██║   \n" +
      "    ╚██████╗╚██████╔╝██║  ██║██║  ██║███████╗██║ ╚████║   ██║   \n" +
      "     ╚═════╝ ╚═════╝ ╚═╝  ╚═╝╚═╝  ╚═╝╚══════╝╚═╝  ╚═══╝   ╚═╝   \n" +
      "                      👑 KING 👑\n" +
      "═══════════════════════════════════════════════\n" +
      "\n" +
      "  KING    0xb2f87c9E9...\n" +
      "  PAID    0.0001 ETH\n" +
      "  POT     0.0001 ETH\n" +
      "  TIMER   8:45 ⏱️\n" +
      "\n" +
      "───────────────────────────────────────────────\n" +
      "  💰 TIP 0.00012 ETH TO CLAIM CROWN\n" +
      "═══════════════════════════════════════════════\n" +
      "```\n" +
      `<@${userId}> is the current king!`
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
