import { makeTownsBot } from "@towns-protocol/bot";
import { Hono } from "hono";
import { logger } from "hono/logger";
import commands from "./commands";
import { initDb } from "./db/db";
import { startGameMonitor } from "./koth/monitor";
import {
  handleHelp,
  handleStatus,
  handleClaim,
  handleInteractionResponse,
  handleTestHelp,
  handleTestReady,
  handleTestStarted,
  handleTestStatus,
  handleTestClaim,
} from "./handlers";

// Initialize database
initDb();
console.log("Database initialized");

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

// ========== MAIN COMMANDS ==========
bot.onSlashCommand("help", (handler, event) => handleHelp(handler, event));

bot.onSlashCommand("claim", (handler, event) =>
  handleClaim(handler, event, bot)
);

bot.onSlashCommand("status", (handler, event) => handleStatus(handler, event));

// Handle interaction responses (transaction confirmations)
bot.onInteractionResponse((handler, event) =>
  handleInteractionResponse(handler, event, bot)
);

// // ========== TEST COMMANDS FOR STYLING ==========
bot.onSlashCommand("test_help", (handler, event) =>
  handleTestHelp(handler, event)
);

bot.onSlashCommand("test_ready", (handler, event) =>
  handleTestReady(handler, event)
);

bot.onSlashCommand("test_started", (handler, event) =>
  handleTestStarted(handler, event)
);

bot.onSlashCommand("test_status", (handler, event) =>
  handleTestStatus(handler, event)
);

bot.onSlashCommand("test_claim", (handler, event) =>
  handleTestClaim(handler, event)
);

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
