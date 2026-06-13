"use client";

import React, { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import AgentOrb from "@/components/AgentOrb";
import DashboardCharts from "@/components/DashboardCharts";
import { useAgentVoice, BoardAgent } from "@/hooks/useAgentVoice";
import InvestorReport, { ReportData } from "@/components/InvestorReport";

// ----------------------------------------------------------------------
// Strict TypeScript Definitions
// ----------------------------------------------------------------------
interface BoardData {
  realityCheck: { score: number; roast: string; verdict: string };
  marketData: { name: string; value: number }[];
  competitors: { name: string; UX: number; Price: number; Innovation: number }[];
  script: { agent: BoardAgent; text: string }[];
}

interface ChatMessage {
  role: 'user' | 'agent';
  agent?: string;
  text: string;
}

export default function StartupOS() {
  // Phase & Data State
  const [phase, setPhase] = useState<'idle' | 'debating' | 'qa'>('idle');
  const [idea, setIdea] = useState("");
  const [boardData, setBoardData] = useState<BoardData | null>(null);
  const [reportData, setReportData] = useState<ReportData | null>(null);
  
  // Interaction State
  const [isGeneratingReport, setIsGeneratingReport] = useState(false);
  const [isChatting, setIsChatting] = useState(false);
  const [isListening, setIsListening] = useState(false); // For Voice Input
  const [activeAgentIndex, setActiveAgentIndex] = useState<number | null>(null);
  const [displayedText, setDisplayedText] = useState("");
  
  // Chat State
  const [chatInput, setChatInput] = useState("");
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);

  const { speak, stopAllSpeech } = useAgentVoice();
  const bottomRef = useRef<HTMLDivElement>(null);

  const agents: { name: BoardAgent; from: string; to: string }[] = [
    { name: "CEO", from: "from-blue-400", to: "to-indigo-900" },
    { name: "CTO", from: "from-cyan-300", to: "to-teal-900" },
    { name: "CFO", from: "from-emerald-400", to: "to-green-900" },
    { name: "CMO", from: "from-fuchsia-400", to: "to-purple-900" },
    { name: "Judge", from: "from-slate-500", to: "to-black" },
  ];

  // ----------------------------------------------------------------------
  // FEATURE 4: ZERO-DEPENDENCY AMBIENT UI SOUND ENGINE
  // ----------------------------------------------------------------------
  const playSfx = (type: 'tick' | 'success' | 'alert') => {
    try {
      const AudioContext = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContext) return;
      const ctx = new AudioContext();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      
      if (type === 'tick') {
        osc.type = 'sine'; osc.frequency.setValueAtTime(800, ctx.currentTime);
        gain.gain.setValueAtTime(0.1, ctx.currentTime); gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.1);
        osc.start(); osc.stop(ctx.currentTime + 0.1);
      } else if (type === 'success') {
        osc.type = 'triangle'; osc.frequency.setValueAtTime(400, ctx.currentTime); osc.frequency.exponentialRampToValueAtTime(800, ctx.currentTime + 0.2);
        gain.gain.setValueAtTime(0.1, ctx.currentTime); gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
        osc.start(); osc.stop(ctx.currentTime + 0.3);
      } else if (type === 'alert') {
        osc.type = 'square'; osc.frequency.setValueAtTime(150, ctx.currentTime);
        gain.gain.setValueAtTime(0.1, ctx.currentTime); gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
        osc.start(); osc.stop(ctx.currentTime + 0.3);
      }
    } catch(e) {}
  };

  useEffect(() => {
    if (phase === 'qa') bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatHistory, phase, displayedText]);

  // ----------------------------------------------------------------------
  // ACTION 1: THE SIMULATION DEBATE
  // ----------------------------------------------------------------------
  const handleSimulate = async () => {
    if (!idea.trim()) return;
    playSfx('tick');
    stopAllSpeech();
    setPhase('debating');
    setDisplayedText("Assembling the Board of Directors...");
    setBoardData(null);
    setReportData(null);
    setChatHistory([]);
    
    try {
      const res = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idea }),
      });
      if (!res.ok) throw new Error("API Limit");
      const data: BoardData = await res.json();
      setBoardData(data);
      playSfx('success');
      playAgentTurn(0, data.script);
    } catch (err) {
      setDisplayedText("The boardroom connection failed. Please try again.");
      setPhase('idle');
      playSfx('alert');
    }
  };

  const playAgentTurn = (index: number, script: { agent: BoardAgent; text: string }[]) => {
    if (index >= script.length) {
      setActiveAgentIndex(null);
      setDisplayedText("Debate concluded. The floor is open for questions.");
      setPhase('qa');
      playSfx('alert'); // Dramatic reality check drop sound
      return;
    }
    const turn = script[index];
    const agentIndex = agents.findIndex(a => a.name === turn.agent);
    setActiveAgentIndex(agentIndex);
    setDisplayedText(`${turn.agent}: "${turn.text}"`);
    speak(turn.text, turn.agent, () => playAgentTurn(index + 1, script));
  };

  // ----------------------------------------------------------------------
  // FEATURE 1: VOICE INPUT (SPEECH-TO-TEXT)
  // ----------------------------------------------------------------------
  const startVoiceInput = () => {
    playSfx('tick');
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert("Voice input is not supported in this browser. Try Chrome!");
      return;
    }
    const recognition = new SpeechRecognition();
    recognition.onstart = () => setIsListening(true);
    recognition.onresult = (e: any) => {
      setChatInput(e.results[0][0].transcript);
      playSfx('success');
    };
    recognition.onend = () => setIsListening(false);
    recognition.start();
  };

  const handleAskQuestion = async () => {
    if (!chatInput.trim() || isChatting) return;
    playSfx('tick');
    stopAllSpeech();
    const userQ = chatInput.trim();
    setChatInput("");
    setIsChatting(true);
    setActiveAgentIndex(null);
    
    setChatHistory(prev => [...prev, { role: 'user', text: userQ }]);
    setDisplayedText("Analyzing question...");

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idea, question: userQ }),
      });
      const data = await res.json();
      const responderIndex = agents.findIndex(a => a.name === data.agent);
      setActiveAgentIndex(responderIndex !== -1 ? responderIndex : 0);
      
      setDisplayedText(`${data.agent}: "${data.text}"`);
      setChatHistory(prev => [...prev, { role: 'agent', agent: data.agent, text: data.text }]);

      speak(data.text, data.agent, () => {
        setActiveAgentIndex(null);
        setIsChatting(false);
      });
    } catch (err) {
      setDisplayedText("Communication error.");
      setIsChatting(false);
      playSfx('alert');
    }
  };

  const handleGenerateReport = async () => {
    playSfx('tick');
    setIsGeneratingReport(true);
    try {
      const res = await fetch('/api/report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idea }),
      });
      const data = await res.json();
      setReportData(data);
      playSfx('success');
    } catch (err) {
      console.error(err);
    } finally {
      setIsGeneratingReport(false);
    }
  };

  // ----------------------------------------------------------------------
  // FEATURE 2: CINEMATIC ENVIRONMENT REACTIVITY
  // ----------------------------------------------------------------------
  const getCinematicBackground = () => {
    if (phase === 'idle' || !boardData) return "from-black/60 via-black/80 to-black/95";
    const verdict = boardData.realityCheck.verdict;
    if (verdict === 'Kill it') return "from-red-950/60 via-black/90 to-black/95";
    if (verdict === 'Build it') return "from-emerald-950/60 via-black/90 to-black/95";
    return "from-amber-950/60 via-black/90 to-black/95"; // Pivot
  };

  return (
    <main className="relative min-h-screen flex flex-col items-center px-4 py-12 sm:p-12 text-white font-sans overflow-x-hidden">
      
      {/* Dynamic Backgrounds */}
      <div className="fixed inset-0 z-0 bg-neutral-950 print:hidden" />
      <div 
        className="fixed inset-0 z-0 bg-cover bg-center opacity-30 mix-blend-luminosity print:hidden transition-all duration-1000"
        style={{ backgroundImage: "url('https://images.unsplash.com/photo-1497366216548-37526070297c?q=80&w=2000&auto=format&fit=crop')" }}
      />
      <div className={`fixed inset-0 z-0 bg-gradient-to-b ${getCinematicBackground()} backdrop-blur-[4px] print:hidden transition-all duration-2000`} />

      <div className="relative z-10 w-full max-w-[1400px] flex flex-col items-center">
        
        {/* Header Title */}
        <motion.h1 layout className="text-4xl md:text-5xl font-black mb-10 tracking-tight text-white drop-shadow-2xl print:text-black">
          Startup<span className="text-blue-500 bg-clip-text">OS</span>
        </motion.h1>
        
        {/* Dynamic Launch Bar */}
        <AnimatePresence>
          {phase === 'idle' && (
            <motion.div 
              initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0, overflow: 'hidden' }}
              className="w-full max-w-3xl bg-white/5 backdrop-blur-3xl border border-white/20 p-2 rounded-full flex shadow-2xl mb-12 print:hidden"
            >
              <input
                type="text"
                className="flex-1 bg-transparent px-8 py-4 outline-none text-white text-lg placeholder-white/40"
                placeholder="Enter your startup idea..."
                value={idea}
                onChange={(e) => setIdea(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSimulate()}
              />
              <button 
                onClick={handleSimulate}
                className="bg-white text-black px-10 py-4 rounded-full font-bold text-lg hover:scale-[1.03] hover:bg-blue-500 hover:text-white transition-all"
              >
                Ignite Boardroom
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Boardroom Layout Mapping */}
        <motion.div layout className="flex flex-wrap justify-center gap-6 sm:gap-14 w-full max-w-5xl relative z-20 print:hidden">
          {agents.map((agent, idx) => (
            <AgentOrb key={agent.name} name={agent.name} colorFrom={agent.from} colorTo={agent.to} isSpeaking={activeAgentIndex === idx} />
          ))}
        </motion.div>

        {/* Main Text Presentation Area */}
        <motion.div layout className="mt-12 w-full max-w-5xl z-30 print:hidden">
          <div className={`bg-black/60 backdrop-blur-3xl border ${activeAgentIndex !== null ? 'border-white/30 shadow-[0_0_40px_rgba(255,255,255,0.05)]' : 'border-white/10'} p-8 rounded-[2rem] text-center min-h-[140px] flex items-center justify-center transition-all duration-500`}>
            <p className="text-2xl sm:text-3xl font-light tracking-wide text-neutral-200 leading-relaxed">
              {displayedText || (phase === 'idle' ? "Waiting for pitch..." : "Processing...")}
            </p>
          </div>
        </motion.div>

        {/* ----------------------------------------------------------------- */}
        {/* WIDESCREEN SPLIT LAYOUT (Fills Left & Right Space)                */}
        {/* ----------------------------------------------------------------- */}
        <AnimatePresence>
          {phase === 'qa' && boardData && (
            <motion.div 
              initial={{ opacity: 0, y: 50 }} animate={{ opacity: 1, y: 0 }} 
              className="w-full flex flex-col xl:flex-row gap-8 mt-12 items-start"
            >
              
              {/* LEFT COLUMN: THE LIVE HUD & CHAT */}
              <div className="w-full xl:w-[35%] flex flex-col gap-6 print:hidden sticky top-8">
                
                {/* The Verdict Card (Moved to Left Sidebar) */}
                <div className="w-full p-8 bg-black/80 backdrop-blur-3xl border border-neutral-800 rounded-[2rem] text-center shadow-2xl">
                  <h2 className="text-3xl font-black text-white mb-2">
                    Verdict: <span className={boardData.realityCheck.verdict === 'Kill it' ? 'text-red-500' : 'text-emerald-500'}>{boardData.realityCheck.verdict}</span>
                  </h2>
                  <div className="px-4 py-1 border border-white/20 rounded-full font-bold text-xs text-neutral-300 shadow-inner inline-block mb-4">Score: {boardData.realityCheck.score}/100</div>
                  <p className="text-sm text-neutral-400 italic">"{boardData.realityCheck.roast}"</p>
                </div>

                {/* The Live Q&A Terminal */}
                <div className="w-full bg-white/[0.02] backdrop-blur-xl border border-white/10 rounded-[2rem] overflow-hidden flex flex-col shadow-2xl h-[500px]">
                  <div className="bg-white/5 border-b border-white/10 p-4 text-center flex justify-between items-center">
                    <span className="text-xs font-bold uppercase tracking-[0.2em] text-neutral-400">Live Q&A</span>
                  </div>
                  <div className="flex-1 p-6 overflow-y-auto space-y-6">
                    {chatHistory.length === 0 ? (
                      <p className="text-center text-neutral-500 text-sm italic mt-10">Ask the board a follow-up question...</p>
                    ) : (
                      chatHistory.map((msg, i) => (
                        <div key={i} className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
                          <span className="text-[10px] text-neutral-500 mb-1 ml-2 font-bold uppercase">{msg.role === 'user' ? 'You' : msg.agent}</span>
                          <div className={`px-4 py-3 text-sm rounded-2xl max-w-[90%] ${msg.role === 'user' ? 'bg-blue-600/80 text-white rounded-tr-sm' : 'bg-white/10 text-neutral-200 rounded-tl-sm border border-white/5'}`}>
                            {msg.text}
                          </div>
                        </div>
                      ))
                    )}
                    <div ref={bottomRef} />
                  </div>
                  
                  {/* Voice + Text Input Area */}
                  <div className="p-4 bg-black/40 border-t border-white/10 flex flex-col gap-3">
                    <div className="flex gap-2">
                      <button 
                        onClick={startVoiceInput} 
                        className={`p-3 rounded-xl border flex items-center justify-center transition-all ${isListening ? 'bg-red-500 border-red-400 animate-pulse' : 'bg-white/5 border-white/10 hover:bg-white/20'}`}
                        title="Speak to the Board"
                      >
                        {/* Inline Microphone SVG */}
                        <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-white"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" x2="12" y1="19" y2="22"/></svg>
                      </button>
                      <input
                        type="text"
                        value={chatInput}
                        onChange={(e) => setChatInput(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && handleAskQuestion()}
                        placeholder="Type or speak..."
                        disabled={isChatting}
                        className="flex-1 bg-white/5 border border-white/10 rounded-xl px-4 text-sm outline-none text-white focus:border-white/30 transition-colors"
                      />
                      <button onClick={handleAskQuestion} disabled={isChatting || !chatInput.trim()} className="bg-white text-black px-6 rounded-xl font-bold text-sm hover:bg-blue-500 hover:text-white transition-colors disabled:opacity-50">
                        Ask
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* RIGHT COLUMN: THE DATA ROOM & VISUALS */}
              <div className="w-full xl:w-[65%] flex flex-col gap-8 print:w-full">
                
                {/* Visual Charts */}
                <DashboardCharts marketData={boardData.marketData} competitors={boardData.competitors} />
                
                {/* Investor Report Section */}
                <div className="w-full flex flex-col items-center mt-4">
                  {!reportData ? (
                    <button
                      onClick={handleGenerateReport}
                      disabled={isGeneratingReport}
                      className="print:hidden relative overflow-hidden w-full bg-gradient-to-r from-blue-600 to-indigo-600 text-white px-10 py-6 rounded-3xl font-black text-xl tracking-widest uppercase shadow-[0_0_40px_rgba(79,70,229,0.4)] hover:scale-[1.02] hover:shadow-[0_0_60px_rgba(79,70,229,0.6)] transition-all disabled:opacity-50"
                    >
                      {isGeneratingReport ? "Compiling Data Room..." : "Unlock Full Investor Report"}
                    </button>
                  ) : (
                    <div className="w-full relative">
                      {/* FEATURE 3: NATIVE PDF EXPORT BUTTON */}
                      <div className="flex justify-end mb-4 print:hidden">
                        <button 
                          onClick={() => { playSfx('success'); window.print(); }} 
                          className="bg-white text-black px-6 py-2 rounded-full font-bold text-sm shadow-xl hover:bg-neutral-200 transition-colors flex items-center gap-2"
                        >
                          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/></svg>
                          Export Pitch Deck (PDF)
                        </button>
                      </div>
                      <InvestorReport data={reportData} />
                    </div>
                  )}
                </div>
              </div>

            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </main>
  );
}