"use client";

import React from "react";
import { motion } from "framer-motion";

export interface ReportData {
  swot: {
    strengths: string[];
    weaknesses: string[];
    opportunities: string[];
    threats: string[];
  };
  personas: { name: string; role: string; painPoint: string; motivation: string }[];
  roadmap: { month: string; focus: string; tasks: string[] }[];
}

export default function InvestorReport({ data }: { data: ReportData }) {
  if (!data) return null;

  return (
    <motion.div 
      initial={{ opacity: 0, y: 50 }}
      animate={{ opacity: 1, y: 0 }}
      className="w-full max-w-6xl mt-16 space-y-12 pb-20"
    >
      <div className="text-center">
        <h2 className="text-4xl font-black text-white uppercase tracking-[0.2em] mb-2">Investor Data Room</h2>
        <div className="h-1 w-32 bg-blue-500 mx-auto rounded-full" />
      </div>

      {/* --- SWOT ANALYSIS GRID --- */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-emerald-950/30 border border-emerald-500/30 p-6 rounded-3xl backdrop-blur-xl">
          <h3 className="text-emerald-400 font-bold text-xl mb-4 tracking-widest uppercase">Strengths</h3>
          <ul className="space-y-3">
            {data.swot.strengths.map((item, i) => (
              <li key={i} className="text-neutral-300 text-sm flex items-start gap-3">
                <span className="text-emerald-500 mt-1">✦</span> {item}
              </li>
            ))}
          </ul>
        </div>
        
        <div className="bg-amber-950/30 border border-amber-500/30 p-6 rounded-3xl backdrop-blur-xl">
          <h3 className="text-amber-400 font-bold text-xl mb-4 tracking-widest uppercase">Weaknesses</h3>
          <ul className="space-y-3">
            {data.swot.weaknesses.map((item, i) => (
              <li key={i} className="text-neutral-300 text-sm flex items-start gap-3">
                <span className="text-amber-500 mt-1">✦</span> {item}
              </li>
            ))}
          </ul>
        </div>

        <div className="bg-blue-950/30 border border-blue-500/30 p-6 rounded-3xl backdrop-blur-xl">
          <h3 className="text-blue-400 font-bold text-xl mb-4 tracking-widest uppercase">Opportunities</h3>
          <ul className="space-y-3">
            {data.swot.opportunities.map((item, i) => (
              <li key={i} className="text-neutral-300 text-sm flex items-start gap-3">
                <span className="text-blue-500 mt-1">✦</span> {item}
              </li>
            ))}
          </ul>
        </div>

        <div className="bg-red-950/30 border border-red-500/30 p-6 rounded-3xl backdrop-blur-xl">
          <h3 className="text-red-400 font-bold text-xl mb-4 tracking-widest uppercase">Threats</h3>
          <ul className="space-y-3">
            {data.swot.threats.map((item, i) => (
              <li key={i} className="text-neutral-300 text-sm flex items-start gap-3">
                <span className="text-red-500 mt-1">✦</span> {item}
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* --- TARGET PERSONAS --- */}
      <div>
        <h3 className="text-white/50 text-sm font-bold uppercase tracking-[0.2em] mb-6 text-center">Target User Personas</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {data.personas.map((persona, i) => (
            <div key={i} className="bg-white/5 border border-white/10 p-6 rounded-3xl backdrop-blur-xl shadow-xl hover:bg-white/10 transition-colors">
              <div className="w-12 h-12 rounded-full bg-gradient-to-br from-blue-400 to-purple-600 mb-4 flex items-center justify-center font-black text-xl">
                {persona.name.charAt(0)}
              </div>
              <h4 className="text-white font-bold text-lg">{persona.name}</h4>
              <p className="text-blue-400 text-xs uppercase font-bold tracking-wider mb-4">{persona.role}</p>
              <div className="space-y-3">
                <div>
                  <span className="text-white/40 text-xs uppercase block mb-1">Pain Point</span>
                  <p className="text-neutral-300 text-sm leading-relaxed">{persona.painPoint}</p>
                </div>
                <div>
                  <span className="text-white/40 text-xs uppercase block mb-1">Motivation</span>
                  <p className="text-neutral-300 text-sm leading-relaxed">{persona.motivation}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* --- EXECUTION ROADMAP --- */}
      <div>
        <h3 className="text-white/50 text-sm font-bold uppercase tracking-[0.2em] mb-6 text-center">Execution Roadmap</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {data.roadmap.map((stage, i) => (
            <div key={i} className="relative bg-black/40 border border-white/10 p-6 rounded-3xl backdrop-blur-xl">
              {/* Timeline Connector Line */}
              {i !== data.roadmap.length - 1 && (
                <div className="hidden lg:block absolute top-10 -right-6 w-6 h-[2px] bg-white/20" />
              )}
              <div className="text-emerald-400 font-black text-2xl mb-1">{stage.month}</div>
              <h4 className="text-white font-bold mb-4">{stage.focus}</h4>
              <ul className="space-y-2">
                {stage.tasks.map((task, idx) => (
                  <li key={idx} className="text-neutral-400 text-xs flex items-start gap-2">
                    <span className="text-white/30 mt-0.5">✓</span> {task}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>

    </motion.div>
  );
}