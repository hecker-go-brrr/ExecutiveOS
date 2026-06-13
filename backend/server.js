const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { randomUUID } = require("node:crypto");

function loadEnvFile() {
  const envPath = path.resolve(__dirname, "..", ".env");
  if (!fs.existsSync(envPath)) return;

  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const separator = trimmed.indexOf("=");
    if (separator === -1) continue;
    const key = trimmed.slice(0, separator).trim();
    const value = trimmed.slice(separator + 1).trim().replace(/^["']|["']$/g, "");
    if (key && process.env[key] === undefined) process.env[key] = value;
  }
}

loadEnvFile();

const PORT = Number(process.env.PORT || 4173);
const HOST = process.env.HOST || "127.0.0.1";
const ROOT = path.resolve(__dirname, "..");
const DATA_DIR = path.join(ROOT, "data");
const JSON_DB = path.join(DATA_DIR, "debates.json");
const GROQ_MODEL = process.env.GROQ_MODEL || "llama-3.3-70b-versatile";
const ENV_PATH = path.join(ROOT, ".env");

const agents = [
  {
    key: "ceo",
    label: "CEO",
    prompt:
      "You are the CEO. Judge the whole company: urgency, wedge, narrative, team focus, and whether this deserves to exist. Be crisp, decisive, snappy, and boardroom-sharp.",
  },
  {
    key: "market",
    label: "Market",
    prompt:
      "You are the market research lead. Size customer pain, identify buyer segments, alternatives, trends, and adoption friction. Call out saturated positioning.",
  },
  {
    key: "cto",
    label: "CTO",
    prompt:
      "You are the CTO. Reduce the idea to a shippable MVP, name technical risks, and challenge anything that requires fantasy engineering.",
  },
  {
    key: "cfo",
    label: "CFO",
    prompt:
      "You are the CFO. Test pricing, margins, acquisition cost, payback, operating cost, and whether this can become a real business.",
  },
  {
    key: "cmo",
    label: "CMO",
    prompt:
      "You are the CMO. Create the hook, launch motion, channel strategy, and positioning. Make it vivid and commercially sharp.",
  },
  {
    key: "legal",
    label: "Legal",
    prompt:
      "You are legal counsel. Identify compliance, IP, data, liability, and claims risks. Reduce risk without killing momentum.",
  },
];

let pgPoolPromise;

function groqKeyStatus() {
  const key = process.env.GROQ_API_KEY || "";
  if (!key) return "missing";
  if (/your_groq_key_here|placeholder|change_me/i.test(key)) return "placeholder";
  return "configured";
}

function send(res, status, payload, headers = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(body),
    ...headers,
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 1_000_000) {
        reject(new Error("Request body too large"));
        req.destroy();
      }
    });
    req.on("end", () => resolve(body ? JSON.parse(body) : {}));
    req.on("error", reject);
  });
}

function loadLocalDebates() {
  try {
    return JSON.parse(fs.readFileSync(JSON_DB, "utf8"));
  } catch {
    return [];
  }
}

function saveLocalDebate(record) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const debates = loadLocalDebates();
  debates.unshift(record);
  fs.writeFileSync(JSON_DB, JSON.stringify(debates.slice(0, 50), null, 2));
}

async function getPgPool() {
  if (!process.env.DATABASE_URL) return null;
  if (!pgPoolPromise) {
    pgPoolPromise = import("pg")
      .then((pg) => {
        const Pool = pg.Pool || pg.default?.Pool;
        return new Pool({ connectionString: process.env.DATABASE_URL });
      })
      .catch(() => null);
  }
  return pgPoolPromise;
}

async function initDb() {
  const pool = await getPgPool();
  if (!pool) return false;
  await pool.query(`
    create table if not exists debates (
      id uuid primary key,
      idea text not null,
      score integer not null,
      used_groq boolean not null default false,
      created_at timestamptz not null default now()
    );
  `);
  await pool.query(`
    create table if not exists debate_messages (
      id uuid primary key,
      debate_id uuid not null references debates(id) on delete cascade,
      agent text not null,
      line text not null,
      reasoning_summary text,
      turn_index integer not null,
      created_at timestamptz not null default now()
    );
  `);
  return true;
}

async function saveDebate(record) {
  const pool = await getPgPool();
  if (!pool) {
    saveLocalDebate(record);
    return;
  }

  await initDb();
  await pool.query("insert into debates (id, idea, score, used_groq) values ($1, $2, $3, $4)", [
    record.id,
    record.idea,
    record.score,
    record.usedGroq,
  ]);

  for (const [index, message] of record.messages.entries()) {
    await pool.query(
      "insert into debate_messages (id, debate_id, agent, line, reasoning_summary, turn_index) values ($1, $2, $3, $4, $5, $6)",
      [randomUUID(), record.id, message.agent, message.text, message.reasoning || "", index],
    );
  }
}

async function listDebates() {
  const pool = await getPgPool();
  if (!pool) return loadLocalDebates().slice(0, 12);
  await initDb();
  const result = await pool.query(
    "select id, idea, score, used_groq as \"usedGroq\", created_at as \"createdAt\" from debates order by created_at desc limit 12",
  );
  return result.rows;
}

function fallbackDebate(idea) {
  const subject = idea.split(/\s+/).filter((word) => word.length > 4).slice(0, 4).join(", ") || "this idea";
  return [
    {
      agent: "ceo",
      text: `I read it. ${subject} has ambition, but ambition is not a business model. Show me the wedge.`,
      reasoning: "The idea needs a single painful customer and a clear strategic reason to exist.",
    },
    {
      agent: "market",
      text: "The buyer is still blurry. If everyone can use it, no one wakes up needing it.",
      reasoning: "The first market must be narrow enough to reach and urgent enough to pay.",
    },
    {
      agent: "cto",
      text: "Build the smallest boardroom that feels alive. Do not build a platform before one room works.",
      reasoning: "A tight MVP validates behavior before infrastructure work eats the timeline.",
    },
    {
      agent: "cfo",
      text: "I will fund outcomes, not vibes. Tie pricing to saved work, sharper decisions, or revenue acceleration.",
      reasoning: "The revenue model needs a measurable value metric and repeat usage.",
    },
    {
      agent: "cmo",
      text: "The story has heat: your idea gets cross-examined by operators. That is the demo. Lead with that.",
      reasoning: "The clearest go-to-market hook is the vivid boardroom transformation.",
    },
    {
      agent: "legal",
      text: "Keep the claims honest. Strategic guidance is fine; pretending to replace counsel or investors is how lawsuits enter the room.",
      reasoning: "Compliance risk is controlled through boundaries, disclaimers, and audit trails.",
    },
  ];
}

function scoreIdea(idea, messages) {
  const lengthScore = Math.min(18, Math.round(idea.length / 18));
  const riskPenalty = messages.some((message) => /blurry|weak|saturated|lawsuit|not a business/i.test(message.text)) ? 8 : 0;
  return Math.max(38, Math.min(94, 68 + lengthScore - riskPenalty));
}

function parseAgentJson(content, agentKey) {
  const jsonMatch = content.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    return {
      agent: agentKey,
      text: content.replace(/\s+/g, " ").trim().slice(0, 260),
      reasoning: "The agent gave an unstructured response, so StartupOS stored the concise visible answer.",
    };
  }
  try {
    const parsed = JSON.parse(jsonMatch[0]);
    return {
      agent: agentKey,
      text: String(parsed.line || parsed.text || "").slice(0, 300),
      reasoning: String(parsed.reasoning_summary || parsed.rationale || "").slice(0, 360),
    };
  } catch {
    return {
      agent: agentKey,
      text: content.replace(/\s+/g, " ").trim().slice(0, 260),
      reasoning: "The agent response could not be parsed cleanly, so StartupOS preserved the visible answer.",
    };
  }
}

async function callGroqAgent({ apiKey, idea, agent, history }) {
  const historyText = history.map((line) => `${line.agent.toUpperCase()}: ${line.text}`).join("\n");
  const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      authorization: `Bearer ${apiKey}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: GROQ_MODEL,
      temperature: 0.78,
      max_tokens: 260,
      messages: [
        {
          role: "system",
          content: `${agent.prompt}

Style: terse, high-status New York boardroom dialogue. Be witty but useful. Roast weak ideas directly when warranted. Work with the other agents; disagree when needed.

Return only JSON with:
{"line":"one snappy spoken line under 38 words","reasoning_summary":"brief public rationale under 35 words"}

Do not reveal hidden chain-of-thought. The reasoning_summary is a concise public explanation only.`,
        },
        {
          role: "user",
          content: `Startup idea: ${idea}

Boardroom history so far:
${historyText || "No one has spoken yet."}

Speak as ${agent.label}.`,
        },
      ],
    }),
  });

  if (!response.ok) {
    throw new Error(`Groq request failed: ${response.status}`);
  }

  const data = await response.json();
  const content = data.choices?.[0]?.message?.content || "";
  return parseAgentJson(content, agent.key);
}

async function runDebate(idea, apiKey) {
  if (!apiKey) {
    const messages = fallbackDebate(idea);
    return { messages, usedGroq: false };
  }

  const history = [];
  for (const agent of agents) {
    const line = await callGroqAgent({ apiKey, idea, agent, history });
    history.push(line);
  }
  const closer = await callGroqAgent({ apiKey, idea, agent: agents[0], history });
  history.push(closer);
  return { messages: history, usedGroq: true };
}

function serveStatic(req, res) {
  const requested = new URL(req.url, `http://${req.headers.host}`).pathname;
  const pathname = requested === "/" ? "/index.html" : requested;
  const filePath = path.normalize(path.join(ROOT, pathname));

  if (!filePath.startsWith(ROOT)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  fs.readFile(filePath, (error, content) => {
    if (error) {
      res.writeHead(404);
      res.end("Not found");
      return;
    }
    const ext = path.extname(filePath);
    const type =
      ext === ".html"
        ? "text/html; charset=utf-8"
        : ext === ".css"
          ? "text/css; charset=utf-8"
          : ext === ".js"
            ? "text/javascript; charset=utf-8"
            : ext === ".json"
              ? "application/json; charset=utf-8"
              : "application/octet-stream";
    res.writeHead(200, { "content-type": type });
    res.end(content);
  });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);
    if (url.pathname === "/api/health") {
      const postgres = await initDb().catch(() => false);
      send(res, 200, {
        ok: true,
        postgres,
        model: GROQ_MODEL,
        envFileLoaded: fs.existsSync(ENV_PATH),
        groqKeyStatus: groqKeyStatus(),
      });
      return;
    }

    if (url.pathname === "/api/debates" && req.method === "GET") {
      send(res, 200, { debates: await listDebates() });
      return;
    }

    if (url.pathname === "/api/debates" && req.method === "POST") {
      const body = await readBody(req);
      const idea = String(body.idea || "").trim();
      if (!idea) {
        send(res, 400, { error: "Startup idea is required." });
        return;
      }

      const apiKey = req.headers["x-groq-api-key"] || process.env.GROQ_API_KEY || "";
      const debate = await runDebate(idea, apiKey);
      const record = {
        id: randomUUID(),
        idea,
        score: scoreIdea(idea, debate.messages),
        usedGroq: debate.usedGroq,
        messages: debate.messages,
        createdAt: new Date().toISOString(),
      };
      await saveDebate(record);
      send(res, 200, record);
      return;
    }

    serveStatic(req, res);
  } catch (error) {
    send(res, 500, { error: error.message || "Unexpected server error" });
  }
});

server.on("error", (error) => {
  console.error(`StartupOS could not start on ${HOST}:${PORT}: ${error.message}`);
  process.exit(1);
});

server.listen(PORT, HOST, () => {
  console.log(`StartupOS running on http://${HOST === "0.0.0.0" ? "localhost" : HOST}:${PORT}`);
});
