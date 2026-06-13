const agents = {
  ceo: {
    label: "CEO",
    role: "Visionary operator",
    title: "CEO readout",
    prompt:
      "You are the CEO. Judge the whole company: urgency, wedge, narrative, team focus, and whether this deserves to exist. Be crisp, decisive, and boardroom-sharp.",
    rationale:
      "The CEO looks for a fundable strategic spine: a painful customer problem, a memorable wedge, and an execution path that does not collapse under its own ambition.",
    summary: "The thesis is strong if we keep the first promise narrow and measurable.",
  },
  market: {
    label: "Market",
    role: "Market intelligence",
    title: "Market readout",
    prompt:
      "You are the market research lead. Size the customer pain, identify buyer segments, alternatives, trends, and adoption friction. Call out saturated positioning.",
    rationale:
      "Market checks whether the user is solving a real, frequent, expensive problem or just describing a feature that sounds interesting in a demo.",
    summary: "The buying trigger is founder panic: uncertainty, deadline pressure, and no full team.",
  },
  cto: {
    label: "CTO",
    role: "Product and engineering",
    title: "CTO readout",
    prompt:
      "You are the CTO. Reduce the idea to a shippable MVP, name the technical risks, and challenge anything that requires fantasy engineering.",
    rationale:
      "The CTO pushes toward the smallest believable product that proves behavior before the team burns months on integrations and polish.",
    summary: "The MVP should be a controlled simulation first, then real integrations after users trust the workflow.",
  },
  cfo: {
    label: "CFO",
    role: "Finance and pricing",
    title: "CFO readout",
    prompt:
      "You are the CFO. Test pricing, margins, acquisition cost, payback, operational cost, and whether the business can become more than a nice prototype.",
    rationale:
      "The CFO looks past excitement and asks whether someone pays repeatedly, whether delivery costs scale, and whether the model survives real customers.",
    summary: "Charge for saved decision cycles, not generic AI tokens. Price the boardroom as a premium operating system.",
  },
  cmo: {
    label: "CMO",
    role: "Go-to-market",
    title: "CMO readout",
    prompt:
      "You are the CMO. Create the hook, channels, launch motion, and distribution story. Make the positioning vivid, not generic.",
    rationale:
      "The CMO turns the product into a story a buyer can repeat, then tests whether the first audience is reachable without magical distribution.",
    summary: "The hook is simple: enter one messy idea, watch a founding team argue it into a plan.",
  },
  legal: {
    label: "Legal",
    role: "Legal and compliance",
    title: "Legal readout",
    prompt:
      "You are legal counsel. Identify compliance, IP, data, liability, and claims risks. Be practical: reduce risk without killing the product.",
    rationale:
      "Legal keeps the product honest by separating strategic guidance from regulated advice, preserving audit trails, and catching dangerous claims early.",
    summary: "Position outputs as strategic guidance, preserve audit trails, and keep regulated advice clearly bounded.",
  },
};

const fallbackDialogue = [
  {
    agent: "ceo",
    text: "I see the ambition. Now prove the wedge. If this is just a prettier chatbot, it dies in the lobby.",
    reasoning: "The idea needs a sharp category and a reason users choose it repeatedly.",
  },
  {
    agent: "market",
    text: "The pain is real, but the buyer is fuzzy. Pick one room first: hackathon teams, solo founders, or accelerators.",
    reasoning: "A narrow first segment makes messaging, demos, and pricing easier to validate.",
  },
  {
    agent: "cto",
    text: "We can ship the boardroom before the empire. Simulated rounds, structured outputs, then real integrations after usage proves itself.",
    reasoning: "The fastest MVP validates behavior without requiring a large data or integration layer.",
  },
  {
    agent: "cfo",
    text: "I am allergic to vague productivity pricing. Charge for decisions saved, decks created, and investor-readiness under pressure.",
    reasoning: "Pricing should map to an urgent business outcome rather than raw AI usage.",
  },
  {
    agent: "cmo",
    text: "The line is clean: your startup idea walks into a Manhattan boardroom and leaves with a battle plan.",
    reasoning: "The product needs a memorable demo promise that users can describe in one sentence.",
  },
  {
    agent: "legal",
    text: "Fine, but no fake certainty. Confidence levels, audit trails, and clear disclaimers keep the boardroom credible.",
    reasoning: "Generated advice should be bounded and traceable, especially around finance, legal, and hiring claims.",
  },
  {
    agent: "ceo",
    text: "Verdict: feasible if the first version is ruthless. Delight first, workflow second, platform later.",
    reasoning: "The product should earn expansion by making the core meeting unforgettable.",
  },
];

const tabCopy = {
  brief: {
    title: "Boardroom brief",
    body: "The agents will debate feasibility, buildability, market pull, pricing, launch, and legal risk. Use a Groq key for live AI or run the built-in fallback debate.",
  },
  risks: {
    title: "Risk board",
    body: "Watch for generic AI positioning, unclear buyer urgency, fake precision, weak pricing, and overbuilding before the boardroom moment earns trust.",
  },
  plan: {
    title: "Next moves",
    body: "Start the meeting, inspect each agent's prompt, then use the transcript to tighten the MVP, positioning, and revenue story.",
  },
};

const state = {
  dialogue: fallbackDialogue,
  lineIndex: 0,
  timer: null,
  activeAgent: "ceo",
  lastLines: {},
  apiKey: sessionStorage.getItem("groqKey") || "",
  debateId: null,
};

const agentNodes = [...document.querySelectorAll(".agent")].reduce((map, node) => {
  map[node.dataset.agent] = node;
  return map;
}, {});

const titleScreen = document.querySelector("#titleScreen");
const enterAppButton = document.querySelector("#enterAppButton");
const ideaInput = document.querySelector("#ideaInput");
const apiKeyInput = document.querySelector("#apiKeyInput");
const saveKeyButton = document.querySelector("#saveKeyButton");
const startButton = document.querySelector("#startButton");
const nextButton = document.querySelector("#nextButton");
const transcriptList = document.querySelector("#transcriptList");
const outputCard = document.querySelector("#outputCard");
const scoreNode = document.querySelector("#score");
const runwayNode = document.querySelector("#runway");
const signalNode = document.querySelector("#signal");
const verdictNode = document.querySelector("#verdict");
const roundNode = document.querySelector("#round");
const statusLine = document.querySelector("#statusLine");
const liveState = document.querySelector("#liveState");
const drawer = document.querySelector("#agentDrawer");
const drawerClose = document.querySelector("#drawerClose");
const drawerRole = document.querySelector("#drawerRole");
const drawerName = document.querySelector("#drawerName");
const drawerPrompt = document.querySelector("#drawerPrompt");
const drawerReasoning = document.querySelector("#drawerReasoning");
const drawerLastLine = document.querySelector("#drawerLastLine");

apiKeyInput.value = state.apiKey;

function safeText(value) {
  return String(value || "").trim();
}

function setStatus(text) {
  statusLine.textContent = text;
  liveState.textContent = text.toLowerCase().includes("thinking") ? "AI" : "LIVE";
}

function setOutput(agentKey, override) {
  const agent = agents[agentKey] || agents.ceo;
  outputCard.innerHTML = "";
  const title = document.createElement("strong");
  title.textContent = override?.title || agent.title;
  const body = document.createElement("p");
  body.textContent = override?.body || agent.summary;
  outputCard.append(title, body);
}

function setScore(scoreValue) {
  const text = ideaInput.value.trim();
  const score = scoreValue || Math.min(94, Math.max(48, 62 + Math.round(text.length / 16)));
  const signal = Math.min(98, score + 5);
  scoreNode.textContent = score;
  signalNode.textContent = `${signal}%`;
  runwayNode.textContent = score > 82 ? "20 mo" : score > 68 ? "16 mo" : "10 mo";
  verdictNode.textContent = score > 82 ? "Strong" : score > 68 ? "Mixed" : "Roast";
}

function clearSpeech() {
  Object.values(agentNodes).forEach((node) => {
    node.classList.remove("speaking");
    node.querySelector(".bubble").textContent = "";
  });
}

function addTranscript(line) {
  const transcriptItem = document.createElement("li");
  const speaker = document.createElement("b");
  speaker.textContent = agents[line.agent]?.label || "Agent";
  const text = document.createTextNode(line.text);
  transcriptItem.append(speaker, text);
  transcriptList.prepend(transcriptItem);
}

function speak(line) {
  const agentKey = line.agent || "ceo";
  clearSpeech();
  const node = agentNodes[agentKey];
  if (!node) return;

  node.classList.add("speaking");
  node.querySelector(".bubble").textContent = line.text;
  state.activeAgent = agentKey;
  state.lastLines[agentKey] = line;
  setOutput(agentKey, { body: line.reasoning || agents[agentKey].summary });
  addTranscript(line);
  roundNode.textContent = `Round ${Math.floor(state.lineIndex / 6) + 1}`;

  if (drawer.classList.contains("open") && drawerName.textContent === agents[agentKey].label) {
    renderDrawer(agentKey);
  }
}

function nextLine() {
  if (!state.dialogue.length) return;
  if (state.lineIndex >= state.dialogue.length) state.lineIndex = 0;
  speak(state.dialogue[state.lineIndex]);
  state.lineIndex += 1;
}

function playDialogue(dialogue) {
  window.clearInterval(state.timer);
  transcriptList.innerHTML = "";
  state.lastLines = {};
  state.dialogue = dialogue.length ? dialogue : fallbackDialogue;
  state.lineIndex = 0;
  nextLine();
  state.timer = window.setInterval(nextLine, 4100);
}

function localFallbackForIdea() {
  const core = ideaInput.value
    .trim()
    .split(/\s+/)
    .filter((word) => word.length > 4)
    .slice(0, 4)
    .join(", ") || "the idea";

  return fallbackDialogue.map((line, index) => {
    if (index === 0) {
      return {
        ...line,
        text: `I read the pitch. The spine is ${core}. Now prove it is a company, not a feature wearing a suit.`,
      };
    }
    if (index === fallbackDialogue.length - 1) {
      return {
        ...line,
        text: `Verdict on ${core}: feasible if the first customer is painfully specific. Otherwise, nice demo, weak business.`,
      };
    }
    return line;
  });
}

async function startMeeting() {
  window.clearInterval(state.timer);
  setStatus("Agents thinking");
  setScore();
  startButton.disabled = true;
  startButton.textContent = "Boardroom Working";

  try {
    const response = await fetch("/api/debates", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(state.apiKey ? { "x-groq-api-key": state.apiKey } : {}),
      },
      body: JSON.stringify({ idea: ideaInput.value.trim() }),
    });

    if (!response.ok) {
      const errorBody = await response.json().catch(() => ({}));
      throw new Error(errorBody.error || `Debate failed with ${response.status}`);
    }
    const data = await response.json();
    state.debateId = data.id;
    setScore(data.score);
    playDialogue(data.messages || []);
    setStatus(data.usedGroq ? "Groq debate live" : "Fallback debate live");
  } catch (error) {
    playDialogue(localFallbackForIdea());
    setStatus("Local fallback live");
    setOutput("ceo", {
      title: "Local fallback",
      body: `The AI call did not complete, so the boardroom is running a built-in debate script. ${error.message}`,
    });
  } finally {
    startButton.disabled = false;
    startButton.textContent = "Start AI Meeting";
  }
}

function renderDrawer(agentKey) {
  const agent = agents[agentKey] || agents.ceo;
  const lastLine = state.lastLines[agentKey];
  drawerRole.textContent = agent.role;
  drawerName.textContent = agent.label;
  drawerPrompt.textContent = agent.prompt;
  drawerReasoning.textContent = lastLine?.reasoning || agent.rationale;
  drawerLastLine.textContent = lastLine?.text || "This agent has not spoken in the current meeting yet.";
  drawer.classList.add("open");
  drawer.setAttribute("aria-hidden", "false");
}

document.querySelectorAll(".tab").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((tab) => tab.classList.remove("active"));
    button.classList.add("active");
    const copy = tabCopy[button.dataset.tab];
    setOutput("ceo", copy);
  });
});

document.querySelectorAll(".agent").forEach((button) => {
  button.addEventListener("click", () => renderDrawer(button.dataset.agent));
});

drawerClose.addEventListener("click", () => {
  drawer.classList.remove("open");
  drawer.setAttribute("aria-hidden", "true");
});

saveKeyButton.addEventListener("click", () => {
  state.apiKey = apiKeyInput.value.trim();
  if (state.apiKey) {
    sessionStorage.setItem("groqKey", state.apiKey);
    setStatus("Groq key ready");
  } else {
    sessionStorage.removeItem("groqKey");
    setStatus("Groq key cleared");
  }
});

enterAppButton.addEventListener("click", () => {
  titleScreen.classList.add("hidden");
  window.setTimeout(() => titleScreen.remove(), 520);
  startMeeting();
});

startButton.addEventListener("click", startMeeting);
nextButton.addEventListener("click", () => {
  window.clearInterval(state.timer);
  nextLine();
});

document.querySelector("#themeButton").addEventListener("click", () => {
  document.body.classList.toggle("lights-out");
});

document.querySelector("#exportButton").addEventListener("click", () => {
  const lines = [...transcriptList.querySelectorAll("li")]
    .reverse()
    .map((item) => item.innerText)
    .join("\n\n");
  navigator.clipboard?.writeText(lines);
  setStatus("Transcript copied");
});

document.querySelector("#historyButton").addEventListener("click", async () => {
  try {
    const response = await fetch("/api/debates");
    const data = await response.json();
    const latest = data.debates?.[0];
    setOutput("ceo", {
      title: "Saved debates",
      body: latest ? `Latest saved idea: ${latest.idea}` : "No saved debates yet. Start a meeting to create one.",
    });
  } catch {
    setOutput("ceo", {
      title: "Saved debates",
      body: "History is available when the local app server is running.",
    });
  }
});

setScore();
setOutput("ceo", tabCopy.brief);
