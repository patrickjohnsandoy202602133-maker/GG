import cors from "cors";
import dotenv from "dotenv";
import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = path.dirname(fileURLToPath(import.meta.url));
const publicRoot = path.join(projectRoot, "public");
dotenv.config({ path: path.join(projectRoot, ".env") });

const API_BASE_URL = "https://api.xkiro.com/v1";
const DEFAULT_FREE_MODEL = "mistralai/ministral-14b";
const rawPort = process.env.PORT || "3000";
const port = Number(rawPort);
const host = process.env.HOST || "127.0.0.1";
const apiKey = process.env.XKIRO_API_KEY?.trim() || "";
const model = process.env.XKIRO_MODEL?.trim() || DEFAULT_FREE_MODEL;

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PORT must be an integer between 1 and 65535.");
}

const localOrigins = [
  `http://localhost:${port}`,
  `http://127.0.0.1:${port}`,
];
const allowedOrigins = new Set([
  ...localOrigins,
  ...(process.env.CORS_ORIGINS || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
]);

const app = express();
app.disable("x-powered-by");
app.use(cors({
  origin(origin, callback) {
    callback(null, !origin || allowedOrigins.has(origin));
  },
  methods: ["GET", "POST"],
  allowedHeaders: ["Content-Type"],
}));
app.use(express.json({ limit: "40kb" }));

let freeChatModels;
let catalogExpiresAt = 0;

async function getFreeChatModels() {
  if (freeChatModels && Date.now() < catalogExpiresAt) return freeChatModels;

  const response = await fetch(`${API_BASE_URL}/models`, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error("xKiro model catalog request failed.");

  const catalog = await response.json();
  if (!Array.isArray(catalog.data)) throw new Error("xKiro model catalog was invalid.");

  freeChatModels = new Set(
    catalog.data
      .filter((entry) => (
        entry?.access_tier === "free"
        && entry.pricing?.input === 0
        && entry.pricing?.output === 0
        && typeof entry.id === "string"
      ))
      .map((entry) => entry.id),
  );
  catalogExpiresAt = Date.now() + 5 * 60 * 1000;
  return freeChatModels;
}

app.get("/api/health", (_request, response) => {
  response.json({
    status: "ok",
    xkiroConfigured: Boolean(apiKey),
    model,
  });
});

app.post("/api/chat", async (request, response) => {
  const incomingMessages = request.body?.messages;
  if (!Array.isArray(incomingMessages) || incomingMessages.length < 1 || incomingMessages.length > 16) {
    return response.status(400).json({ error: "Send between 1 and 16 chat messages." });
  }

  let totalCharacters = 0;
  const messages = [];
  for (const entry of incomingMessages) {
    if (!entry || !["user", "assistant"].includes(entry.role) || typeof entry.content !== "string") {
      return response.status(400).json({ error: "Each message must have a user or assistant role and text content." });
    }
    const content = entry.content.trim();
    if (!content || content.length > 2000) {
      return response.status(400).json({ error: "Messages must contain 1 to 2000 characters." });
    }
    totalCharacters += content.length;
    messages.push({ role: entry.role, content });
  }
  if (totalCharacters > 24000 || messages[messages.length - 1].role !== "user") {
    return response.status(400).json({ error: "The conversation is too long or does not end with a user message." });
  }

  if (!apiKey) {
    return response.status(503).json({
      error: "AI chat is not configured. Add your key to XKIRO_API_KEY in .env, then restart the server.",
    });
  }

  try {
    const freeModels = await getFreeChatModels();
    if (!freeModels.has(model)) {
      return response.status(503).json({
        error: "The configured xKiro model is not currently listed as free. Set XKIRO_MODEL in .env to a model marked Free, then restart.",
      });
    }
  } catch (error) {
    console.error("Could not verify the xKiro free-model catalog.");
    return response.status(503).json({
      error: "Could not verify xKiro model availability right now. Please try again shortly.",
    });
  }

  let upstream;
  try {
    upstream = await fetch(`${API_BASE_URL}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        messages: [
          {
            role: "system",
            content: "You are a helpful Dota 2 field guide. Explain heroes, items, roles, and game concepts clearly. Be honest about uncertainty and do not invent current patch details; recommend checking official sources when facts may have changed.",
          },
          ...messages,
        ],
        max_tokens: 500,
      }),
      signal: AbortSignal.timeout(90000),
    });
  } catch (error) {
    if (error.name === "TimeoutError" || error.name === "AbortError") {
      return response.status(504).json({ error: "The AI service took too long to respond. Please try again." });
    }
    console.error("Could not reach the xKiro chat endpoint.");
    return response.status(502).json({ error: "Could not reach the AI service. Please try again shortly." });
  }

  if (!upstream.ok) {
    console.error(`xKiro chat endpoint returned HTTP ${upstream.status}.`);
    if (upstream.status === 401) {
      return response.status(502).json({ error: "xKiro rejected the server credentials. Check XKIRO_API_KEY in .env." });
    }
    if ([402, 429].includes(upstream.status)) {
      return response.status(503).json({ error: "The xKiro service is currently unavailable for this account. Check its usage limits and try again." });
    }
    if ([403, 404].includes(upstream.status)) {
      return response.status(503).json({ error: "This model is unavailable for the xKiro account. Choose a currently available free model in .env." });
    }
    return response.status(502).json({ error: "The AI service could not complete that request. Please try again shortly." });
  }

  let result;
  try {
    result = await upstream.json();
  } catch (error) {
    console.error("xKiro returned an unreadable chat response.");
    return response.status(502).json({ error: "The AI service returned an invalid response. Please try again." });
  }

  const reply = result.choices?.[0]?.message?.content;
  if (typeof reply !== "string" || !reply.trim()) {
    console.error("xKiro returned no text for the chat response.");
    return response.status(502).json({ error: "The AI service returned an empty response. Please try again." });
  }
  return response.json({ reply: reply.trim() });
});

app.use(express.static(publicRoot, { dotfiles: "deny" }));

app.use((error, _request, response, _next) => {
  if (error.type === "entity.parse.failed") {
    return response.status(400).json({ error: "Request body must be valid JSON." });
  }
  if (error.type === "entity.too.large") {
    return response.status(413).json({ error: "Request body is too large." });
  }
  console.error("An unexpected server error occurred.");
  return response.status(500).json({ error: "An unexpected server error occurred." });
});

const server = app.listen(port, host, () => {
  console.log(`DOTA 2 HUB is running at http://localhost:${port}`);
  if (!apiKey) console.log("xKiro chat is awaiting a key in the local .env file.");
});

server.on("error", (error) => {
  console.error(`Server could not start: ${error.message}`);
  process.exitCode = 1;
});
