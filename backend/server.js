const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { randomUUID } = require("node:crypto");

function loadEnvFile() {
  // Load .env first (preferred); fall back to .env.example only for API keys, not DB config
  const envPath = path.resolve(__dirname, "..", ".env");
  const examplePath = path.resolve(__dirname, "..", ".env.example");

  function parseFile(filePath) {
    if (!fs.existsSync(filePath)) return {};
    const result = {};
    for (const line of fs.readFileSync(filePath, "utf8").split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const sep = trimmed.indexOf("=");
      if (sep === -1) continue;
      const key = trimmed.slice(0, sep).trim();
      const value = trimmed.slice(sep + 1).trim().replace(/^["']|["']$/g, "");
      if (key) result[key] = value;
    }
    return result;
  }

  // Apply .env values first
  const envVars = parseFile(envPath);
  for (const [key, value] of Object.entries(envVars)) {
    if (process.env[key] === undefined) process.env[key] = value;
  }

  // From .env.example, only pick up API keys (not DATABASE_URL which may not be running)
  const exampleVars = parseFile(examplePath);
  const API_KEY_PATTERN = /api.?key|secret|token|groq/i;
  for (const [key, value] of Object.entries(exampleVars)) {
    if (process.env[key] === undefined && API_KEY_PATTERN.test(key)) {
      process.env[key] = value;
    }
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

// === AGENT ROSTER ===
const agents = {
  ceo: {
    key: "ceo", label: "CEO", name: "Victoria Reeves",
    prompt: `You are Victoria Reeves, CEO. Two successful exits, one expensive failure that still stings.
You cut through noise and demand clarity. You speak plain English — never business jargon.
React to what was just said before making your own point. Use first names when challenging people.`,
  },
  market: {
    key: "market", label: "Market", name: "Sam Torres",
    prompt: `You are Sam Torres, Market Intelligence. You know who the real customer is and what they actually pay.
Speak in plain English. Describe the customer's problem in human terms — their job, their frustration, what they do about it today.
Name real existing companies that compete or overlap. React to the CEO's take.`,
  },
  cto: {
    key: "cto", label: "CTO", name: "Marcus Chen",
    prompt: `You are Marcus Chen, CTO. Blunt about what takes a week to build versus what takes six months.
Speak in plain English — say "the main build challenge" not technical jargon.
Name the one thing that could blow the timeline. React to whether the market Sam described is technically realistic.`,
  },
  cfo: {
    key: "cfo", label: "CFO", name: "Jordan Williams",
    prompt: `You are Jordan Williams, CFO. Numbers person. Dry, precise, and darkly funny when numbers don't add up.
Speak in plain English. Use real dollar amounts. Never say "CAC" — say "what it costs to get one customer".
Challenge any revenue claim with real benchmark comparisons. Call someone out by name.`,
  },
  cmo: {
    key: "cmo", label: "CMO", name: "Priya Nair",
    prompt: `You are Priya Nair, CMO. You know how to find customers and what messaging actually works.
Speak in plain English. Give the product hook in one sentence a customer would actually say to a friend.
Name the specific channel — not "social media" but the exact platform, community, or publication. React to Jordan's cost concerns.`,
  },
  legal: {
    key: "legal", label: "Legal", name: "Alex Okafor",
    prompt: `You are Alex Okafor, General Counsel. You name specific laws, not vague compliance warnings.
Speak in plain English — explain what the law means in practice, not in legal terms.
Name the regulation. Give one practical step that fixes it. Call someone by name.`,
  },
};

// === 8-TURN DEBATE SCRIPT ===
function buildDebateScript() {
  return [
    {
      agentKey: "ceo", phase: "opening",
      turnInstruction: "Open the meeting. Is this a real standalone company or just a feature a bigger player will copy? Name the one thing that has to be true for this to work. Ask the room a sharp question.",
    },
    {
      agentKey: "market", phase: "opening",
      turnInstruction: "Who is the actual customer in plain terms — what's their job, what do they do about this problem today, and name one real competitor or existing product that already does something similar. React to Victoria.",
    },
    {
      agentKey: "cto", phase: "opening",
      turnInstruction: "What's the simplest version we could build in four weeks? What's the one thing that could set us back six months? Is the customer Sam described realistic to build for first? Keep it plain.",
    },
    {
      agentKey: "cfo", phase: "tension",
      turnInstruction: "What's a realistic cost to acquire one customer for this type of business? What would profit margins look like based on similar businesses? Call someone out by first name if their numbers don't hold up.",
    },
    {
      agentKey: "cmo", phase: "tension",
      turnInstruction: "React to Jordan's cost number — push back or agree. Give the one-sentence description of this product that a customer would text to a friend. Name the exact place — platform, community, publication — where we'd find our first ten customers.",
    },
    {
      agentKey: "legal", phase: "tension",
      turnInstruction: "Name the specific law or rule that could create a problem here. Explain what it means in plain terms and give the one practical step to stay on the right side of it. Call someone by name.",
    },
    {
      agentKey: "ceo", phase: "conflict",
      turnInstruction: "React to the sharpest thing you just heard — take a side and name the person. Then say: who are you calling first tomorrow and what are you proving in 30 days?",
    },
    {
      agentKey: "ceo", phase: "verdict",
      turnInstruction: "Final verdict. Start with one word: FUNDABLE, VIABLE, or NEEDS WORK. Then one sentence: what is the single condition that makes this succeed or fail? Be specific. Make it stick.",
    },
  ];
}

// === GROQ CALL WITH RETRY ===
async function callGroqAgent({ apiKey, idea, agent, history, phase, turnInstruction, researchBrief = "" }) {
  const castList = Object.values(agents).map((a) => `${a.name} (${a.label})`).join(", ");
  const historyText = history.length
    ? history.map((m) => `${m.agentName || m.agent}: ${m.text}`).join("\n")
    : "You are speaking first.";

  const body = JSON.stringify({
    model: GROQ_MODEL,
    temperature: 0.86,
    max_tokens: 160,
    messages: [
      {
        role: "system",
        content: `${agent.prompt}

Cast: ${castList}. Use first names when challenging people.
Phase: ${phase}. Match the energy.

CRITICAL — speak in plain English. Replace all jargon:
- "cost to get a customer" not "CAC"
- "total market size" not "TAM"
- "customer lifetime value" not "LTV"
- "profit margin" not "gross margin"
Keep under 30 words. Be sharp, grounded, and direct.

You MUST respond with a single JSON object and nothing else. No prose, no markdown.
{"line":"your spoken words max 30 words","reasoning":"brief internal note max 15 words","emotion":"neutral|hot|skeptical|decisive|alarmed"}

Example: {"line":"Sam, that market size is a guess. Who specifically is paying and why now?","reasoning":"pushing for specificity","emotion":"skeptical"}`,
      },
      {
        role: "user",
        content: `Startup idea: "${idea}"${researchBrief ? `\n\nPre-meeting research:\n${researchBrief}` : ""}\n\nBoardroom so far:\n${historyText}\n\nYour turn (${agent.name}): ${turnInstruction}`,
      },
    ],
  });

  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
      body,
    });

    if (res.status === 429) {
      // Rate limited — wait and retry
      const wait = (attempt + 1) * 3000;
      console.warn(`Groq rate limit hit for ${agent.key}, retrying in ${wait}ms`);
      await new Promise((r) => setTimeout(r, wait));
      continue;
    }

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`Groq ${res.status}: ${errText.slice(0, 120)}`);
    }

    const data = await res.json();
    const content = data.choices?.[0]?.message?.content || "";
    const parsed = parseAgentJson(content, agent.key);
    return { ...parsed, phase, agentName: agent.name };
  }

  throw new Error(`Groq rate limit exhausted for ${agent.key} after 3 attempts`);
}

function parseAgentJson(content, agentKey) {
  const stripped = content.replace(/```(?:json)?[\r\n]*/gi, "").replace(/```/g, "").trim();
  const VALID_EMOTIONS = ["hot", "skeptical", "decisive", "alarmed"];

  const jsonMatch = stripped.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    // Model returned plain text (no JSON) — use as-is
    return { agent: agentKey, text: stripped.slice(0, 320), reasoning: "", emotion: "neutral" };
  }

  let p;
  try { p = JSON.parse(jsonMatch[0]); }
  catch { return { agent: agentKey, text: stripped.slice(0, 320), reasoning: "", emotion: "neutral" }; }

  let text = String(p.line || p.text || p.spoken || "").trim();
  let reasoning = String(p.reasoning_summary || p.reasoning || p.rationale || "").trim();
  let emotion = VALID_EMOTIONS.includes(p.emotion) ? p.emotion : "neutral";

  // Handle double-encoded case: model put JSON string as the line value
  if (text.startsWith("{") && text.includes('"line"')) {
    try {
      const inner = JSON.parse(text);
      text = String(inner.line || inner.text || text).trim();
      if (inner.reasoning) reasoning = String(inner.reasoning).trim();
      if (VALID_EMOTIONS.includes(inner.emotion)) emotion = inner.emotion;
    } catch { /* keep outer values */ }
  }

  return { agent: agentKey, text: text.slice(0, 320), reasoning: reasoning.slice(0, 280), emotion };
}

// === FALLBACK DEBATE (8 turns, vivid, high quality) ===
function fallbackDebate(idea) {
  const topic = idea.split(/\s+/).filter((w) => w.length > 4).slice(0, 3).join(", ") || "this idea";
  return [
    { agent: "ceo", phase: "opening", emotion: "neutral", agentName: "Victoria Reeves",
      text: `${topic} has ambition, but ambition is not a wedge. The one thing that must be true: someone specific is losing sleep over this problem right now and will pay to fix it. Who is that person?`,
      reasoning: "CEO demands a specific painful customer before evaluating anything." },
    { agent: "market", phase: "opening", emotion: "neutral", agentName: "Sam Torres",
      text: "Pre-Series A founding teams, 1-3 people. They spend $40k per year per head on advisors. The non-obvious competitor is their existing network — trusted, free, and available on WhatsApp at 11pm.",
      reasoning: "Market names the real incumbent as informal human networks, not software." },
    { agent: "cto", phase: "opening", emotion: "neutral", agentName: "Marcus Chen",
      text: "MVP: one-session boardroom, six structured outputs, no memory, no integrations. The timeline killer is prompt reliability — we need evals before calling this production-ready, not just demo-ready.",
      reasoning: "CTO scopes to minimum viable and names the real launch risk." },
    { agent: "cfo", phase: "tension", emotion: "skeptical", agentName: "Jordan Williams",
      text: "CAC for this segment won't be under $400 without a strong product-led hook. At $99 per month, we're looking at a 4-month payback minimum. Does the retention model actually support that?",
      reasoning: "CFO challenges the implied pricing math with real acquisition cost context." },
    { agent: "cmo", phase: "tension", emotion: "hot", agentName: "Priya Nair",
      text: "Jordan, PLG solves the CAC problem if the demo converts. Hook: 'Your startup idea stress-tested in 5 minutes.' Channel: Product Hunt the week before YC applications close. That's the urgency moment.",
      reasoning: "CMO counters with product-led growth and a timed launch moment." },
    { agent: "legal", phase: "tension", emotion: "alarmed", agentName: "Alex Okafor",
      text: "FTC AI guidance requires explicit disclosure when outputs touch financial or legal decisions. Every output needs a header: 'AI-generated strategic synthesis — not professional advice.' That's non-negotiable before launch.",
      reasoning: "Legal flags FTC disclosure as a hard pre-launch requirement, not optional." },
    { agent: "ceo", phase: "conflict", emotion: "hot", agentName: "Victoria Reeves",
      text: "Alex is right, we add the header — that's a one-day fix. Marcus, the evals run in parallel with the pilot, not before it. Priya, I love the YC timing — we pilot with 20 founders, free for 30 days.",
      reasoning: "CEO arbitrates the three open issues and sets the pilot plan." },
    { agent: "ceo", phase: "verdict", emotion: "decisive", agentName: "Victoria Reeves",
      text: "VIABLE — with conditions. Prove that 40% of pilots use the output in their next meeting and we raise at $99. If they don't, the problem isn't real enough and we need to find a sharper wedge.",
      reasoning: "CEO gives a conditional verdict tied to a single behavioral metric." },
  ];
}

function scoreIdea(idea, messages) {
  const lengthScore = Math.min(16, Math.round(idea.length / 18));
  const hotCount = messages.filter((m) => m.emotion === "hot").length;
  const alarmCount = messages.filter((m) => m.emotion === "alarmed").length;
  const weakSignals = messages.filter((m) =>
    /not a company|weak|no business|saturated|blurry|no market/i.test(m.text)
  ).length;
  const strongSignals = messages.filter((m) =>
    /fundable|viable|compelling|strong|clear wedge|real pain/i.test(m.text)
  ).length;
  return Math.max(35, Math.min(96, 62 + lengthScore + hotCount * 2 + strongSignals * 4 - alarmCount * 3 - weakSignals * 5));
}

// === PRE-MEETING RESEARCH ===
async function researchIdea(idea, apiKey) {
  const body = JSON.stringify({
    model: GROQ_MODEL,
    temperature: 0.3,
    max_tokens: 320,
    messages: [
      {
        role: "system",
        content: `You are a startup research analyst. Given a startup idea, produce a concise factual brief using real industry knowledge.
Be specific and honest — use "roughly" or "typically" when estimating. Write in plain English, no jargon.

Respond ONLY with a single JSON object:
{"market":"what sector this is and a realistic market size estimate","rivals":"2-3 real existing companies or products that compete or significantly overlap","economics":"realistic cost to acquire a customer and profit margins for this type of business — use plain dollar terms","legal":"the specific law or regulation founders must know about, explained in one plain sentence","tech":"the main build challenge in plain English","channel":"the single best way to find the first customers and why it works for this type of business"}

Example: {"line":"Who specifically pays and what do they pay today?","reasoning":"demanding specificity","emotion":"decisive"}`,
      },
      {
        role: "user",
        content: `Startup idea: "${idea}"\n\nProvide the research brief. Be specific and factual.`,
      },
    ],
  });

  try {
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
      body,
    });
    if (!res.ok) return null;
    const data = await res.json();
    const content = (data.choices?.[0]?.message?.content || "").replace(/```(?:json)?[\r\n]*/gi, "").replace(/```/g, "").trim();
    const match = content.match(/\{[\s\S]*\}/);
    if (!match) return null;
    const brief = JSON.parse(match[0]);
    console.log("Research brief generated for:", idea.slice(0, 40));
    return brief;
  } catch (err) {
    console.warn("Research call failed:", err.message);
    return null;
  }
}

// === DEBATE ORCHESTRATION ===
async function runDebate(idea, apiKey) {
  if (!apiKey || groqKeyStatus() !== "configured") {
    console.log("No valid Groq key — using fallback debate");
    return { messages: fallbackDebate(idea), usedGroq: false };
  }

  // Pre-meeting research call — grounds all agents in the same facts
  const brief = await researchIdea(idea, apiKey);
  const researchBrief = brief
    ? [
        `Market context: ${brief.market}`,
        `Existing competitors: ${brief.rivals}`,
        `Cost & margins: ${brief.economics}`,
        `Legal risk: ${brief.legal}`,
        `Build challenge: ${brief.tech}`,
        `Best acquisition channel: ${brief.channel}`,
      ].join("\n")
    : "";

  const script = buildDebateScript();
  const history = [];
  let anyGroqSucceeded = false;

  for (const turn of script) {
    const agent = agents[turn.agentKey];
    try {
      const line = await callGroqAgent({ apiKey, idea, agent, history, phase: turn.phase, turnInstruction: turn.turnInstruction, researchBrief });
      history.push(line);
      anyGroqSucceeded = true;
    } catch (err) {
      console.error(`Agent ${agent.key} (${turn.phase}) failed: ${err.message}`);
      const fb = fallbackDebate(idea).find((l) => l.agent === turn.agentKey && l.phase === turn.phase);
      if (fb) history.push(fb);
    }
  }

  return { messages: history, usedGroq: anyGroqSucceeded };
}

// === DB ===
let pgPoolPromise;

function groqKeyStatus() {
  const key = process.env.GROQ_API_KEY || "";
  if (!key) return "missing";
  if (/your_groq_key_here|placeholder|change_me|example/i.test(key)) return "placeholder";
  return "configured";
}

function send(res, status, payload, headers = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "content-length": Buffer.byteLength(body), ...headers });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => { body += chunk; if (body.length > 500_000) { reject(new Error("Body too large")); req.destroy(); } });
    req.on("end", () => resolve(body ? JSON.parse(body) : {}));
    req.on("error", reject);
  });
}

function loadLocalDebates() {
  try { return JSON.parse(fs.readFileSync(JSON_DB, "utf8")); } catch { return []; }
}

function saveLocalDebate(record) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const list = loadLocalDebates();
  list.unshift(record);
  fs.writeFileSync(JSON_DB, JSON.stringify(list.slice(0, 50), null, 2));
}

async function getPgPool() {
  if (!process.env.DATABASE_URL) return null;
  if (!pgPoolPromise) {
    pgPoolPromise = import("pg")
      .then((pg) => { const Pool = pg.Pool || pg.default?.Pool; return new Pool({ connectionString: process.env.DATABASE_URL }); })
      .catch(() => null);
  }
  return pgPoolPromise;
}

async function initDb() {
  const pool = await getPgPool();
  if (!pool) return false;
  await pool.query(`create table if not exists debates (id uuid primary key, idea text not null, score integer not null, used_groq boolean not null default false, created_at timestamptz not null default now());`);
  await pool.query(`create table if not exists debate_messages (id uuid primary key, debate_id uuid not null references debates(id) on delete cascade, agent text not null, line text not null, reasoning_summary text, phase text, emotion text, agent_name text, turn_index integer not null, created_at timestamptz not null default now());`);
  return true;
}

async function saveDebate(record) {
  try {
    const pool = await getPgPool();
    if (!pool) { saveLocalDebate(record); return; }
    await initDb();
    await pool.query("insert into debates (id, idea, score, used_groq) values ($1,$2,$3,$4)", [record.id, record.idea, record.score, record.usedGroq]);
    for (const [i, m] of record.messages.entries()) {
      await pool.query("insert into debate_messages (id,debate_id,agent,line,reasoning_summary,phase,emotion,agent_name,turn_index) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)",
        [randomUUID(), record.id, m.agent, m.text, m.reasoning || "", m.phase || "", m.emotion || "neutral", m.agentName || "", i]);
    }
  } catch (err) {
    console.warn("DB save failed, falling back to local storage:", err.message);
    saveLocalDebate(record);
  }
}

async function listDebates() {
  const pool = await getPgPool();
  if (!pool) return loadLocalDebates().slice(0, 12);
  await initDb();
  const r = await pool.query("select id,idea,score,used_groq as \"usedGroq\",created_at as \"createdAt\" from debates order by created_at desc limit 12");
  return r.rows;
}

// === STATIC SERVER ===
function serveStatic(req, res) {
  const requested = new URL(req.url, `http://${req.headers.host}`).pathname;
  const pathname = requested === "/" ? "/index.html" : requested;
  const filePath = path.normalize(path.join(ROOT, pathname));
  if (!filePath.startsWith(ROOT)) { res.writeHead(403); res.end("Forbidden"); return; }
  fs.readFile(filePath, (err, content) => {
    if (err) { res.writeHead(404); res.end("Not found"); return; }
    const ext = path.extname(filePath);
    const type = ext === ".html" ? "text/html; charset=utf-8" : ext === ".css" ? "text/css; charset=utf-8" : ext === ".js" ? "text/javascript; charset=utf-8" : ext === ".json" ? "application/json; charset=utf-8" : "application/octet-stream";
    res.writeHead(200, { "content-type": type });
    res.end(content);
  });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);

    if (url.pathname === "/api/health") {
      const postgres = await initDb().catch(() => false);
      send(res, 200, { ok: true, postgres, model: GROQ_MODEL, envFileLoaded: fs.existsSync(ENV_PATH), groqKeyStatus: groqKeyStatus() });
      return;
    }

    if (url.pathname === "/api/debates" && req.method === "GET") {
      send(res, 200, { debates: await listDebates() });
      return;
    }

    if (url.pathname === "/api/debates" && req.method === "POST") {
      const body = await readBody(req);
      const idea = String(body.idea || "").trim();
      if (!idea) { send(res, 400, { error: "Startup idea is required." }); return; }
      const apiKey = req.headers["x-groq-api-key"] || process.env.GROQ_API_KEY || "";
      const debate = await runDebate(idea, apiKey);
      const record = { id: randomUUID(), idea, score: scoreIdea(idea, debate.messages), usedGroq: debate.usedGroq, messages: debate.messages, createdAt: new Date().toISOString() };
      await saveDebate(record);
      send(res, 200, record);
      return;
    }

    serveStatic(req, res);
  } catch (error) {
    const msg = error?.message || String(error) || "Unexpected server error";
    console.error("Server error:", msg, "\nStack:", error?.stack);
    send(res, 500, { error: msg });
  }
});

server.on("error", (err) => { console.error(`StartupOS failed to start: ${err.message}`); process.exit(1); });
server.listen(PORT, HOST, () => {
  console.log(`StartupOS on http://${HOST === "0.0.0.0" ? "localhost" : HOST}:${PORT} | Groq: ${groqKeyStatus()}`);
});
