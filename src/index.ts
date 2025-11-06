import { getSmartAccountFromUserId, makeTownsBot } from "@towns-protocol/bot";
import { Hono } from "hono";
import { logger } from "hono/logger";
import commands from "./commands";
import { initDb } from "./db/db";
import { getActiveGameByChannel } from "./db/queries";
import { startGame, attemptClaim } from "./koth/game";
import { formatUSDC, formatTimeRemaining, parseUSDC } from "./utils/format";
import {
  helpMessage,
  readyMessage,
  gameStartedMessage,
  statusMessage,
  newKingMessage,
} from "./messages";
import { startGameMonitor } from "./koth/monitor";
import { USDC_ADDRESS, USDC_ABI } from "./constants/usdc";
import { encodeFunctionData } from "viem";

// Initialize database
initDb();
console.log("Database initialized");

// Track pending game starts (channelId -> pending state)
const pendingStarts = new Map<
  string,
  { smartAccountAddress: string; timestamp: number }
>();

// Track pending claims (requestId -> claim details)
const pendingClaims = new Map<
  string,
  {
    channelId: string;
    spaceId: string;
    userId: string;
    amount: bigint;
    isFirstClaim: boolean;
    timestamp: number;
  }
>();

// Image URL helper (set BASE_URL env var to your Render URL in production)
const BASE_URL = process.env.BASE_URL || "http://localhost:5123";

export const bot = await makeTownsBot(
  process.env.APP_PRIVATE_DATA!,
  process.env.JWT_SECRET!,
  {
    commands,
  }
);

// Start game monitor to check for timer expiry and payout winners
startGameMonitor(bot.sendMessage.bind(bot), bot.viem, bot.appAddress, 5000); // Check every 5 seconds
console.log("Game monitor started");

bot.onSlashCommand("help", async (handler, { channelId }) => {
  await handler.sendMessage(channelId, helpMessage);
});

// /start command - initiate game start (no longer requires tip)
bot.onSlashCommand("start", async (handler, { channelId, userId }) => {
  // Check if game already exists
  const existingGame = await getActiveGameByChannel(channelId);
  if (existingGame) {
    await handler.sendMessage(
      channelId,
      `**Game already active!**\n\nUse \`/status\` to see current state or \`/claim <amount>\` to challenge the king.`
    );
    return;
  }

  // Mark this channel as ready for first claim
  pendingStarts.set(channelId, {
    smartAccountAddress: "",
    timestamp: Date.now(),
  });

  await handler.sendMessage(
    channelId,
    `\`\`\`
═══════════════════════════════════════════════
        ██████╗ ███████╗ █████╗ ██████╗ ██╗   ██╗
        ██╔══██╗██╔════╝██╔══██╗██╔══██╗╚██╗ ██╔╝
        ██████╔╝█████╗  ███████║██║  ██║ ╚████╔╝
        ██╔══██╗██╔══╝  ██╔══██║██║  ██║  ╚██╔╝
        ██║  ██║███████╗██║  ██║██████╔╝   ██║
        ╚═╝  ╚═╝╚══════╝╚═╝  ╚═╝╚═════╝    ╚═╝
═══════════════════════════════════════════════
            ⚔️  GAME READY  ⚔️

Game initialized! Use \`/claim <amount>\` to set
the first bid and become king.

Example: \`/claim 10\` to bid 10 USDC

═══════════════════════════════════════════════
\`\`\``
  );
});

// /claim command - claim crown with USDC via interaction request
bot.onSlashCommand("claim", async (handler, { channelId, userId, args }) => {
  // Parse amount from args
  if (args.length === 0) {
    await handler.sendMessage(
      channelId,
      `**Usage:** \`/claim <amount>\`\n\nExample: \`/claim 10\` to bid 10 USDC`
    );
    return;
  }

  const amountStr = args[0];
  const amountNum = parseFloat(amountStr);

  if (isNaN(amountNum) || amountNum <= 0) {
    await handler.sendMessage(
      channelId,
      `**Invalid amount:** ${amountStr}\n\nPlease specify a positive number (e.g. \`/claim 10\`)`
    );
    return;
  }

  // Convert USDC amount to smallest unit (6 decimals)
  const usdcAmount = parseUSDC(amountNum);

  // Check if game exists
  const existingGame = await getActiveGameByChannel(channelId);

  // If no game exists, check if channel is pending start
  if (!existingGame) {
    const pendingStart = pendingStarts.get(channelId);
    if (!pendingStart) {
      await handler.sendMessage(
        channelId,
        `**No game active!**\n\nUse \`/start\` to begin a new game.`
      );
      return;
    }

    // This will be the first claim - game will start
    // Encode USDC transfer call
    const transferData = encodeFunctionData({
      abi: USDC_ABI,
      functionName: "transfer",
      args: [bot.appAddress, usdcAmount],
    });

    // Send message first
    await handler.sendMessage(
      channelId,
      `**Starting game with ${amountNum} USDC!**\n\nApprove the transaction below to become the first king.`
    );

    const smartAccountAddress = await getSmartAccountFromUserId(bot, {
      userId,
    });

    if (!smartAccountAddress) {
      await handler.sendMessage(
        channelId,
        `**Error:** Could not get your smart account address. Please try again.`
      );
      return;
    }

    // Create interaction request
    await handler.sendInteractionRequest(channelId, {
      content: {
        case: "transaction",
        value: {
          id: crypto.randomUUID(),
          title: `Claim Crown - ${amountNum} USDC`,
          subtitle: "Start the game and become the first king",
          content: {
            case: "evm",
            value: {
              chainId: bot.viem.chain!.id.toString(),
              to: USDC_ADDRESS,
              value: "0",
              data: transferData,
              signerWallet: smartAccountAddress,
            },
          },
        },
      },
    });
    return;
  }

  // Game exists - validate claim amount
  const minBid =
    existingGame.currentBid * (1 + existingGame.minIncrementPercent / 100);

  if (Number(usdcAmount) < minBid) {
    await handler.sendMessage(
      channelId,
      `**Bid too low!**\n\nMinimum bid: ${formatUSDC(
        minBid
      )} USDC\nYour bid: ${amountNum} USDC`
    );
    return;
  }

  // Encode USDC transfer call for claiming crown
  const transferData = encodeFunctionData({
    abi: USDC_ABI,
    functionName: "transfer",
    args: [bot.appAddress, usdcAmount],
  });

  // Send message first
  await handler.sendMessage(
    channelId,
    `**Claiming crown with ${amountNum} USDC!**\n\nApprove the transaction below to dethrone the king.`
  );

  // Create interaction request
  await handler.sendInteractionRequest(channelId, {
    content: {
      case: "transaction",
      value: {
        id: crypto.randomUUID(),
        title: `Claim Crown - ${amountNum} USDC`,
        subtitle: "Dethrone the current king",
        content: {
          case: "evm",
          value: {
            chainId: bot.viem.chain!.id.toString(),
            to: USDC_ADDRESS,
            value: "0",
            data: transferData,
            signerWallet: userId,
          },
        },
      },
    },
  });
});

// /status command
bot.onSlashCommand("status", async (handler, { channelId }) => {
  const game = await getActiveGameByChannel(channelId);

  if (!game) {
    await handler.sendMessage(
      channelId,
      "**No active game in this channel**\n\n" +
        "Use `/start` to begin a new game!"
    );
    return;
  }

  const timeRemaining = formatTimeRemaining(game.timerEnd);
  const minBid = game.currentBid * (1 + game.minIncrementPercent / 100);

  await handler.sendMessage(
    channelId,
    statusMessage(
      game.currentKing,
      formatUSDC(game.currentBid),
      formatUSDC(game.pot),
      timeRemaining,
      formatUSDC(minBid)
    )
  );
});

// Handle interaction responses (transaction confirmations)
bot.onInteractionResponse(async (handler, event) => {
  // Extract transaction hash and request ID
  if (event.response.payload.content?.case !== "transaction") {
    return; // Only handle transaction responses
  }

  const { txHash } = event.response.payload.content.value;
  const { channelId, spaceId, userId } = event;

  console.log(`Transaction confirmed by ${userId}: ${txHash}`);

  // Wait for transaction to be confirmed
  try {
    const { waitForTransactionReceipt } = await import("viem/actions");
    const receipt = await waitForTransactionReceipt(bot.viem, {
      hash: txHash as `0x${string}`,
      confirmations: 1,
    });

    if (receipt.status !== "success") {
      await handler.sendMessage(
        channelId,
        `**Transaction failed!** Please try again.`
      );
      return;
    }

    // Decode the transaction to get the USDC amount
    const transferEvent = receipt.logs.find(
      (log) =>
        log.address.toLowerCase() === USDC_ADDRESS.toLowerCase() &&
        log.topics[0] === "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef"
    );

    if (!transferEvent) {
      console.error("No USDC transfer found in transaction");
      await handler.sendMessage(
        channelId,
        `**Error:** Could not verify USDC transfer.`
      );
      return;
    }

    // Extract amount from Transfer event data
    const usdcAmount = BigInt(transferEvent.data);
    const amountNum = Number(usdcAmount);

    console.log(`[onInteractionResponse] USDC transfer confirmed: ${formatUSDC(usdcAmount)} USDC`);

    // Check if there's an existing game
    const existingGame = await getActiveGameByChannel(channelId);

    if (!existingGame) {
      // This is the first claim - start the game
      const pendingStart = pendingStarts.get(channelId);
      if (!pendingStart) {
        await handler.sendMessage(
          channelId,
          `**No game active!**\n\nUse \`/start\` to begin a new game.`
        );
        return;
      }

      pendingStarts.delete(channelId);

      const game = await startGame({
        channelId,
        spaceId,
        userId,
        amount: amountNum,
      });

      const timeRemaining = formatTimeRemaining(game.timerEnd);
      const minNextBid = game.currentBid * (1 + game.minIncrementPercent / 100);

      await handler.sendMessage(
        channelId,
        gameStartedMessage(
          game.currentKing,
          formatUSDC(game.currentBid),
          formatUSDC(game.pot),
          timeRemaining,
          formatUSDC(minNextBid)
        )
      );
    } else {
      const claimResult = await attemptClaim(existingGame, userId, amountNum, bot.viem, bot.appAddress);

      if (!claimResult.success) {
        await handler.sendMessage(
          channelId,
          `**Claim failed!** ${claimResult.reason}`
        );
        return;
      }

      const game = claimResult.game!;
      const timeRemaining = formatTimeRemaining(game.timerEnd);
      const minNextBid = game.currentBid * (1 + game.minIncrementPercent / 100);

      // Show royalty payment in message if applicable
      const royaltyMessage = claimResult.royaltyPaid
        ? `\n\n💰 Royalty paid: ${formatUSDC(claimResult.royaltyPaid)} USDC to previous king`
        : '';

      await handler.sendMessage(
        channelId,
        newKingMessage(
          game.currentKing,
          formatUSDC(game.currentBid),
          formatUSDC(game.pot),
          timeRemaining,
          formatUSDC(minNextBid)
        ) + royaltyMessage
      );
    }
  } catch (error) {
    console.error("[onInteractionResponse] Error:", error);
    await handler.sendMessage(
      channelId,
      `**Error:** Failed to process transaction.`
    );
  }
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
