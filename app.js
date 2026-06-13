// === AUDIO ENGINE ===
const AudioEngine = (() => {
  const PROFILES = {
    ceo:    { rate: 1.06, pitch: 0.88 },
    market: { rate: 0.97, pitch: 0.98 },
    cto:    { rate: 1.03, pitch: 1.06 },
    cfo:    { rate: 0.86, pitch: 0.81 },
    cmo:    { rate: 1.16, pitch: 1.10 },
    legal:  { rate: 0.92, pitch: 0.86 },
  };
  const GENDER = { ceo: "f", market: "m", cto: "m", cfo: "m", cmo: "f", legal: "m" };
  let voiceMap = {};
  let muted = false;
  let gen = 0; // incremented on every cancel/toggle so stale onend callbacks don't fire
  const synth = typeof speechSynthesis !== "undefined" ? speechSynthesis : null;

  function pickVoices() {
    if (!synth) return;
    const all = synth.getVoices().filter((v) => v.lang.startsWith("en"));
    if (!all.length) return;
    const female = all.filter((v) => /samantha|karen|victoria|fiona|tessa|moira|allison|ava|zira|hazel|female/i.test(v.name));
    const male = all.filter((v) => /alex|daniel|david|james|george|tom|oliver|fred|rishi|male/i.test(v.name));
    Object.keys(PROFILES).forEach((key, i) => {
      const pool = GENDER[key] === "f" ? (female.length ? female : all) : (male.length ? male : all);
      voiceMap[key] = pool[i % pool.length] ?? all[0];
    });
  }

  if (synth) {
    pickVoices();
    if (typeof synth.addEventListener === "function") synth.addEventListener("voiceschanged", pickVoices);
    else if (synth.onvoiceschanged !== undefined) synth.onvoiceschanged = pickVoices;
  }

  return {
    get muted() { return muted; },
    // onEnd is called when the utterance finishes (or immediately if muted/unavailable)
    say(text, agentKey, onEnd) {
      if (!synth || muted) {
        // When muted: use reading-speed delay so the user can follow the transcript
        if (onEnd) setTimeout(onEnd, Math.max(1400, text.length * 42));
        return;
      }
      synth.cancel();
      const myGen = ++gen;
      const utt = new SpeechSynthesisUtterance(text);
      const p = PROFILES[agentKey] ?? {};
      const voice = voiceMap[agentKey];
      if (voice) utt.voice = voice;
      utt.rate = p.rate ?? 1;
      utt.pitch = p.pitch ?? 1;
      utt.volume = 0.88;

      let fired = false;
      const fire = () => {
        // Only advance if this utterance is still the current one (not cancelled)
        if (!fired && myGen === gen) { fired = true; if (onEnd) onEnd(); }
      };
      utt.onend = fire;
      utt.onerror = fire;
      // Failsafe: browser speech can hang — force advance after generous timeout
      setTimeout(fire, 2800 + text.length * 70);
      synth.speak(utt);
    },
    cancel() { ++gen; synth?.cancel(); },
    toggle() {
      muted = !muted;
      if (muted) { ++gen; synth?.cancel(); }
      return muted;
    },
  };
})();

// === AGENT CONFIG ===
const AGENTS = {
  ceo:    { label: "CEO",    name: "Victoria",  title: "Victoria Reeves",  suitClass: "suit-red"    },
  market: { label: "Market", name: "Sam",       title: "Sam Torres",       suitClass: "suit-purple" },
  cto:    { label: "CTO",    name: "Marcus",    title: "Marcus Chen",      suitClass: "suit-blue"   },
  cfo:    { label: "CFO",    name: "Jordan",    title: "Jordan Williams",  suitClass: "suit-green"  },
  cmo:    { label: "CMO",    name: "Priya",     title: "Priya Nair",       suitClass: "suit-gold"   },
  legal:  { label: "Legal",  name: "Alex",      title: "Alex Okafor",      suitClass: "suit-gray"   },
};

const PHASE_LABELS = { opening: "Opening", tension: "Tension", conflict: "Conflict", verdict: "Verdict" };

const VERDICT_CONFIG = {
  good: { label: "FUNDABLE",    tagline: "The room is in." },
  ok:   { label: "VIABLE",      tagline: "Possible — with conditions." },
  bad:  { label: "NEEDS WORK",  tagline: "Back to the drawing board." },
};

// === LOCAL FALLBACK (used when server is unreachable) ===
const localFallback = [
  { agent: "ceo",    phase: "opening",  emotion: "neutral",  agentName: "Victoria Reeves",  text: "Ambition is not a business model. Who specifically wakes up at 3am with this problem and pays us to solve it?" },
  { agent: "market", phase: "opening",  emotion: "neutral",  agentName: "Sam Torres",       text: "Pre-Series A founders, 1-3 people. They're spending $40k per year per head on advisors. The real competitor is their WhatsApp advisor network." },
  { agent: "cto",    phase: "opening",  emotion: "neutral",  agentName: "Marcus Chen",      text: "MVP: one-session boardroom, six structured outputs. No memory at launch. Prompt reliability is the timeline risk, not the model choice." },
  { agent: "cfo",    phase: "tension",  emotion: "skeptical", agentName: "Jordan Williams", text: "CAC for this segment won't be under $400 without a killer free hook. At $99 per month that's a 4-month payback. Where's the retention evidence?" },
  { agent: "cmo",    phase: "tension",  emotion: "hot",      agentName: "Priya Nair",       text: "Jordan, PLG solves CAC if the demo converts. Hook: 'Your idea stress-tested in 5 minutes.' Launch: Product Hunt, week before YC apps close." },
  { agent: "legal",  phase: "tension",  emotion: "alarmed",  agentName: "Alex Okafor",      text: "FTC AI guidance requires disclosure on outputs that touch financial decisions. Every output needs a header: AI-generated synthesis, not professional advice." },
  { agent: "ceo",    phase: "conflict", emotion: "hot",      agentName: "Victoria Reeves",  text: "Alex, header is a one-day fix. Marcus, evals run in parallel with the pilot — not before it. 20 founders, free for 30 days, starting now." },
  { agent: "ceo",    phase: "verdict",  emotion: "decisive", agentName: "Victoria Reeves",  text: "VIABLE — if 40% of pilots open the output in their next meeting. If they don't, the pain isn't real enough and we need a sharper wedge." },
];

// === STATE ===
const state = {
  dialogue: [],
  lineIndex: 0,
  autoTimer: null,
  typingTimer: null,
  activeAgent: "ceo",
  lastLines: {},
  apiKey: sessionStorage.getItem("groqKey") || "",
  score: 0,
  debating: false,
  phaseShown: new Set(),
  usedGroq: false,
};

// === DOM REFS ===
const titleScreen    = document.querySelector("#titleScreen");
const enterBtn       = document.querySelector("#enterAppButton");
const boardroom      = document.querySelector("#boardroomStage");
const ideaInput      = document.querySelector("#ideaInput");
const apiKeyInput    = document.querySelector("#apiKeyInput");
const saveKeyBtn     = document.querySelector("#saveKeyButton");
const startBtn       = document.querySelector("#startButton");
const nextBtn        = document.querySelector("#nextButton");
const transcriptList = document.querySelector("#transcriptList");
const outputCard     = document.querySelector("#outputCard");
const scoreNode      = document.querySelector("#score");
const runwayNode     = document.querySelector("#runway");
const signalNode     = document.querySelector("#signal");
const verdictNode    = document.querySelector("#verdict");
const roundNode      = document.querySelector("#round");
const statusLine     = document.querySelector("#statusLine");
const liveState      = document.querySelector("#liveState");
const drawer         = document.querySelector("#agentDrawer");
const drawerClose    = document.querySelector("#drawerClose");
const drawerRole     = document.querySelector("#drawerRole");
const drawerName     = document.querySelector("#drawerName");
const drawerPrompt   = document.querySelector("#drawerPrompt");
const drawerReasoning = document.querySelector("#drawerReasoning");
const drawerLastLine = document.querySelector("#drawerLastLine");
const muteBtn        = document.querySelector("#muteButton");
const endScreen      = document.querySelector("#endScreen");
const endVerdictTitle = document.querySelector("#endVerdictTitle");
const endVerdictTag  = document.querySelector("#endVerdictTag");
const endScoreNode   = document.querySelector("#endScore");
const endSummary     = document.querySelector("#endSummary");
const endGroqBadge   = document.querySelector("#endGroqBadge");
const showReportBtn  = document.querySelector("#showReportButton");
const newMeetingBtn  = document.querySelector("#newMeetingButton");
const reportOverlay  = document.querySelector("#reportOverlay");
const reportClose    = document.querySelector("#reportClose");
const reportSections = document.querySelector("#reportSections");
const exportReportBtn = document.querySelector("#exportReportButton");
const progressBar    = document.querySelector("#progressBar");

const agentNodes = [...document.querySelectorAll(".agent")].reduce((map, node) => {
  map[node.dataset.agent] = node;
  return map;
}, {});

apiKeyInput.value = state.apiKey;

// === UTILITIES ===
function safeText(v) { return String(v || "").trim(); }

function setStatus(text) {
  statusLine.textContent = text;
  liveState.textContent = /think|loading|calling/i.test(text) ? "AI" : "LIVE";
}

function lineDelay(text = "") {
  // ~3-5 seconds per line: 1800ms base + 14ms/char + random variance
  return 1800 + text.length * 14 + Math.random() * 600;
}

function stopTimers() {
  clearTimeout(state.autoTimer);
  clearTimeout(state.typingTimer);
}

// === SCORE / HUD ===
function updateHUD(score) {
  state.score = score;
  const signal = Math.min(98, score + Math.round(Math.random() * 6));
  scoreNode.textContent = score;
  signalNode.textContent = signal + "%";
  runwayNode.textContent = score > 78 ? "22 mo" : score > 60 ? "16 mo" : "9 mo";
  verdictNode.textContent = score > 78 ? "Strong" : score > 60 ? "Mixed" : "Roast";
}

function estimateScore() {
  const t = ideaInput.value.trim();
  updateHUD(Math.min(92, Math.max(48, 58 + Math.round(t.length / 18))));
}

// === SPEECH BUBBLES ===
function clearSpeech() {
  document.querySelectorAll(".agent").forEach((n) => {
    n.classList.remove("speaking", "typing", "emotion-hot", "emotion-skeptical", "emotion-decisive", "emotion-alarmed");
    n.querySelector(".bubble").textContent = "";
  });
}

function showTypingBubble(agentKey) {
  clearSpeech();
  const node = agentNodes[agentKey];
  if (!node) return;
  node.classList.add("typing");
  node.querySelector(".bubble").textContent = "• • •";
}

function addTranscript(line) {
  const phase = line.phase || "opening";
  const isNewPhase = !state.phaseShown.has(phase);
  if (isNewPhase) state.phaseShown.add(phase);

  const item = document.createElement("li");
  item.dataset.agent = line.agent;
  const speaker = document.createElement("b");
  speaker.textContent = AGENTS[line.agent]?.name || line.agent;
  item.appendChild(speaker);
  item.appendChild(document.createTextNode(" — " + line.text));
  transcriptList.prepend(item);

  // Prepend separator AFTER the message so it sits above the phase in newest-first order
  if (isNewPhase) {
    const sep = document.createElement("li");
    sep.className = "phase-sep";
    sep.textContent = PHASE_LABELS[phase] || phase;
    transcriptList.prepend(sep);
  }
}

function setOutputCard(agentKey, bodyText, titleText) {
  const agent = AGENTS[agentKey] || AGENTS.ceo;
  outputCard.innerHTML = "";
  outputCard.className = "output-card";
  const t = document.createElement("strong");
  t.textContent = titleText || (agent.title + " says");
  const p = document.createElement("p");
  p.textContent = bodyText || "";
  outputCard.append(t, p);
}

// === SPEAK ===
function speak(line, onDone) {
  const key = line.agent || "ceo";
  clearSpeech();
  const node = agentNodes[key];
  if (!node) { if (onDone) onDone(); return; }

  const emotion = line.emotion || "neutral";
  node.classList.add("speaking");
  if (emotion !== "neutral") node.classList.add("emotion-" + emotion);

  const bubbleText = line.text || "";
  node.querySelector(".bubble").textContent = bubbleText;

  state.activeAgent = key;
  state.lastLines[key] = line;

  const agent = AGENTS[key] || AGENTS.ceo;
  const phase = line.phase ? (" · " + (PHASE_LABELS[line.phase] || line.phase)) : "";
  setOutputCard(key, line.reasoning || line.text, agent.title + phase);

  addTranscript(line);
  roundNode.textContent = "Round " + (Math.floor(state.lineIndex / 6) + 1);

  if (drawer.classList.contains("open") && drawerName.textContent.includes(agent.label)) {
    renderDrawer(key);
  }

  // Advance only after the utterance ends (or reading delay if muted)
  AudioEngine.say(bubbleText, key, onDone);
}

// === DEBATE ADVANCE ===
function advance() {
  if (state.lineIndex >= state.dialogue.length) {
    onDebateComplete();
    return;
  }

  const line = state.dialogue[state.lineIndex];
  state.lineIndex++;

  showTypingBubble(line.agent);

  // Brief typing indicator, then speak — advance only when speech finishes
  state.typingTimer = setTimeout(() => {
    speak(line, () => {
      state.autoTimer = setTimeout(advance, 520); // short gap between speakers
    });
  }, 460);
}

function playDebate(dialogue) {
  stopTimers();
  clearSpeech();
  transcriptList.innerHTML = "";
  state.lastLines = {};
  state.dialogue = dialogue.length ? dialogue : localFallback;
  state.lineIndex = 0;
  state.debating = true;
  state.phaseShown.clear();
  advance();
}

function skipToNext() {
  if (!state.debating) return;
  stopTimers();
  AudioEngine.cancel();
  clearSpeech();
  if (state.lineIndex >= state.dialogue.length) { onDebateComplete(); return; }
  const line = state.dialogue[state.lineIndex];
  state.lineIndex++;
  speak(line, () => {
    state.autoTimer = setTimeout(advance, 520);
  });
}

// === DEBATE COMPLETE → END SCREEN ===
function onDebateComplete() {
  state.debating = false;
  stopTimers();
  AudioEngine.cancel();
  clearSpeech();
  setStatus("Debate complete");
  liveState.textContent = "DONE";
  setTimeout(showEndScreen, 1400);
}

function getVerdictCategory(score) {
  return score >= 75 ? "good" : score >= 52 ? "ok" : "bad";
}

function getCEOVerdict() {
  const verdictLine = [...state.dialogue].reverse().find((m) => m.agent === "ceo" && m.phase === "verdict");
  if (verdictLine) return verdictLine.text;
  const lastCEO = [...state.dialogue].reverse().find((m) => m.agent === "ceo");
  return lastCEO ? lastCEO.text : "The room has spoken.";
}

function showEndScreen() {
  const score = state.score;
  const cat = getVerdictCategory(score);
  const cfg = VERDICT_CONFIG[cat];

  endScreen.className = "end-screen visible verdict-" + cat;
  endScreen.hidden = false;

  endVerdictTitle.textContent = cfg.label;
  endVerdictTag.textContent = cfg.tagline;
  endScoreNode.textContent = score;
  endSummary.textContent = getCEOVerdict();

  endGroqBadge.textContent = state.usedGroq ? "Live AI Debate" : "Fallback Debate";
  endGroqBadge.className = "groq-badge " + (state.usedGroq ? "live" : "fallback");

  // Trigger staggered agent animations
  document.querySelectorAll(".end-agent").forEach((el, i) => {
    el.style.animationDelay = (i * 0.12) + "s";
  });
}

function hideEndScreen() {
  endScreen.classList.remove("visible");
  endScreen.hidden = true;
  endScreen.className = "end-screen";
  reportOverlay.hidden = true;
}

// === REPORT ===
function buildReportSections() {
  // Group messages by agent — take the most substantive line per agent
  const byAgent = {};
  state.dialogue.forEach((m) => {
    if (!byAgent[m.agent] || (m.phase === "verdict" && byAgent[m.agent].phase !== "verdict")) {
      byAgent[m.agent] = m;
    }
  });

  return [
    { key: "ceo",    title: "Executive Verdict",    field: byAgent.ceo    },
    { key: "market", title: "Market Assessment",    field: byAgent.market },
    { key: "cto",    title: "MVP Specification",    field: byAgent.cto    },
    { key: "cfo",    title: "Financial Model",      field: byAgent.cfo    },
    { key: "cmo",    title: "Go-to-Market Plan",    field: byAgent.cmo    },
    { key: "legal",  title: "Legal Clearance",      field: byAgent.legal  },
  ];
}

function renderReport() {
  reportSections.innerHTML = "";
  const sections = buildReportSections();
  sections.forEach(({ key, title, field }) => {
    const div = document.createElement("div");
    div.className = "report-section report-agent-" + key;
    const h = document.createElement("strong");
    h.className = "report-section-title";
    h.textContent = title;
    const p = document.createElement("p");
    p.textContent = field ? field.text : "No input from this agent.";
    div.append(h, p);
    reportSections.append(div);
  });
}

function showReport() {
  renderReport();
  reportOverlay.hidden = false;
}

function exportReport() {
  const sections = buildReportSections();
  const idea = ideaInput.value.trim();
  const lines = [
    "BOARDROOM REPORT",
    "================",
    "Idea: " + idea,
    "Score: " + state.score + " / 100",
    "",
    ...sections.map((s) => s.title + "\n" + (s.field?.text || "—") + "\n"),
  ];
  const text = lines.join("\n");
  navigator.clipboard?.writeText(text);
  exportReportBtn.textContent = "Copied";
  setTimeout(() => { exportReportBtn.textContent = "Export"; }, 2000);
}

// === START MEETING ===
async function startMeeting() {
  stopTimers();
  AudioEngine.cancel();
  hideEndScreen();
  estimateScore();
  startBtn.disabled = true;
  startBtn.textContent = "Briefing room...";
  progressBar.hidden = false;
  progressBar.classList.add("loading");
  state.phaseShown.clear();

  // Rotate status messages to show research → briefing → debate phases
  const loadSteps = ["Researching your idea...", "Briefing the agents...", "Starting the debate..."];
  let stepIdx = 0;
  setStatus(loadSteps[0]);
  const loadingTick = setInterval(() => {
    stepIdx = Math.min(stepIdx + 1, loadSteps.length - 1);
    setStatus(loadSteps[stepIdx]);
  }, 2800);

  try {
    const res = await fetch("/api/debates", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(state.apiKey ? { "x-groq-api-key": state.apiKey } : {}),
      },
      body: JSON.stringify({ idea: ideaInput.value.trim() }),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || "Server error " + res.status);
    }

    const data = await res.json();
    updateHUD(data.score || state.score);
    state.usedGroq = !!data.usedGroq;
    setStatus(data.usedGroq ? "Live AI debate" : "Fallback debate");
    playDebate(data.messages || []);
  } catch (err) {
    state.usedGroq = false;
    setStatus("Local fallback");
    setOutputCard("ceo", "API unavailable — using built-in debate. " + err.message, "Offline mode");
    playDebate(localFallback);
  } finally {
    clearInterval(loadingTick);
    startBtn.disabled = false;
    startBtn.textContent = "Start AI Meeting";
    progressBar.hidden = true;
    progressBar.classList.remove("loading");
  }
}

// === AGENT DRAWER ===
function renderDrawer(agentKey) {
  const agent = AGENTS[agentKey] || AGENTS.ceo;
  const lastLine = state.lastLines[agentKey];
  drawerRole.textContent = agent.label;
  drawerName.textContent = agent.title;
  drawerPrompt.textContent = "Personality: sharp, specific, boardroom-grade. Reacts to colleagues by first name.";
  drawerReasoning.textContent = lastLine?.reasoning || "This agent has not spoken yet.";
  drawerLastLine.textContent = lastLine?.text || "No line yet.";
  drawer.classList.add("open");
  drawer.setAttribute("aria-hidden", "false");
}

// === TAB COPY ===
const TAB_CONTENT = {
  brief: {
    title: "What happens here",
    body: "Your idea enters a live boardroom. Six AI operators — CEO, Market, CTO, CFO, CMO, Legal — debate it, expose the gaps, and produce a structured verdict. Add a Groq key for live AI or use the built-in fallback.",
  },
  risks: {
    title: "Watch for these",
    body: "Vague buyer definition. Unpriced technical risk. CAC math that doesn't hold. Legal claims that trigger FTC scrutiny. A launch hook nobody can repeat. These are the patterns that kill fundable ideas in the boardroom.",
  },
  plan: {
    title: "What to do next",
    body: "Run the meeting. Watch which agents push back hardest — that's where the real risk is. Use the Report (after the debate) to tighten your MVP, pricing, and investor narrative.",
  },
  report: {
    title: "Boardroom report",
    body: "Run a meeting first. After the debate finishes you'll see the full structured report here — verdict, MVP spec, GTM plan, financial model, and legal clearance checklist.",
  },
};

// === EVENT HANDLERS ===
enterBtn.addEventListener("click", () => {
  titleScreen.classList.add("hidden");
  setTimeout(() => titleScreen.remove(), 520);
  startMeeting();
});

startBtn.addEventListener("click", startMeeting);

nextBtn.addEventListener("click", skipToNext);

saveKeyBtn.addEventListener("click", () => {
  state.apiKey = apiKeyInput.value.trim();
  if (state.apiKey) {
    sessionStorage.setItem("groqKey", state.apiKey);
    setStatus("Groq key saved");
  } else {
    sessionStorage.removeItem("groqKey");
    setStatus("Key cleared");
  }
});

muteBtn?.addEventListener("click", () => {
  const isMuted = AudioEngine.toggle();
  muteBtn.textContent = isMuted ? "UN" : "AU";
  muteBtn.title = isMuted ? "Unmute agents" : "Mute agents";
  muteBtn.classList.toggle("muted", isMuted);
});

document.querySelectorAll(".tab").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((t) => t.classList.remove("active"));
    btn.classList.add("active");
    const key = btn.dataset.tab;
    if (key === "report" && state.dialogue.length && !state.debating) {
      // Render inline report in output card
      outputCard.innerHTML = "";
      outputCard.className = "output-card report-mode";
      const heading = document.createElement("strong");
      heading.textContent = "Boardroom Report";
      outputCard.append(heading);
      buildReportSections().forEach(({ key: ak, title, field }) => {
        const wrap = document.createElement("div");
        wrap.className = "report-section report-agent-" + ak;
        const t = document.createElement("span");
        t.className = "report-section-title";
        t.textContent = title;
        const p = document.createElement("p");
        p.textContent = field ? field.text : "No input from this agent.";
        wrap.append(t, p);
        outputCard.append(wrap);
      });
    } else {
      const copy = TAB_CONTENT[key] || TAB_CONTENT.brief;
      setOutputCard("ceo", copy.body, copy.title);
      outputCard.className = "output-card";
    }
  });
});

document.querySelectorAll(".agent").forEach((btn) => {
  btn.addEventListener("click", () => renderDrawer(btn.dataset.agent));
});

drawerClose.addEventListener("click", () => {
  drawer.classList.remove("open");
  drawer.setAttribute("aria-hidden", "true");
});

document.querySelector("#themeButton")?.addEventListener("click", () => {
  document.body.classList.toggle("lights-out");
});

document.querySelector("#exportButton")?.addEventListener("click", () => {
  const lines = [...transcriptList.querySelectorAll("li:not(.phase-sep)")]
    .reverse()
    .map((el) => {
      const b = el.querySelector("b");
      return b ? b.textContent + ": " + el.textContent.replace(b.textContent, "").replace(/^ — /, "").trim() : el.textContent;
    })
    .join("\n\n");
  navigator.clipboard?.writeText(lines);
  setStatus("Transcript copied");
});

document.querySelector("#historyButton")?.addEventListener("click", async () => {
  try {
    const res = await fetch("/api/debates");
    const data = await res.json();
    const latest = data.debates?.[0];
    setOutputCard("ceo", latest ? "Latest: " + latest.idea : "No saved debates yet.", "Debate history");
  } catch {
    setOutputCard("ceo", "History available when the server is running.", "Debate history");
  }
});

// End screen handlers
showReportBtn?.addEventListener("click", showReport);
newMeetingBtn?.addEventListener("click", () => {
  hideEndScreen();
  setStatus("Boardroom ready");
  liveState.textContent = "LIVE";
});
reportClose?.addEventListener("click", () => { reportOverlay.hidden = true; });
exportReportBtn?.addEventListener("click", exportReport);

// === INIT ===
estimateScore();
setOutputCard("ceo", TAB_CONTENT.brief.body, TAB_CONTENT.brief.title);
