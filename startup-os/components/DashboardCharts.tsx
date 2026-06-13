"use client";

import React, { memo } from 'react';
import { motion } from 'framer-motion';
import { 
  Radar, RadarChart, PolarGrid, PolarAngleAxis, Tooltip as RechartsTooltip, 
  BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Cell 
} from 'recharts';

interface DashboardChartsProps {
  marketData: { name: string; value: number }[];
  competitors: { name: string; UX: number; Price: number; Innovation: number }[];
}

// Custom Tooltip for the Bar Chart
const CustomBarTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-black/60 backdrop-blur-xl border border-white/15 p-4 rounded-2xl shadow-[0_8px_32px_rgba(0,0,0,0.8)]">
        <p className="text-white/60 text-xs font-bold uppercase tracking-wider mb-1">{label}</p>
        <p className="text-emerald-400 text-2xl font-black">
          ${payload[0].value.toLocaleString()} <span className="text-sm font-medium text-emerald-400/70">M</span>
        </p>
      </div>
    );
  }
  return null;
};

// Custom Tooltip for the Radar Chart
const CustomRadarTooltip = ({ active, payload }: any) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-black/60 backdrop-blur-xl border border-white/15 p-4 rounded-2xl shadow-[0_8px_32px_rgba(0,0,0,0.8)]">
        <p className="text-white text-sm font-bold mb-3 border-b border-white/10 pb-2">
          {payload[0].payload.name}
        </p>
        {payload.map((entry: any, index: number) => (
          <div key={index} className="flex items-center justify-between gap-6 mb-1 text-xs">
            <span className="text-white/60 uppercase tracking-wider">{entry.name}</span>
            <span className="font-bold text-white" style={{ color: entry.color }}>
              {entry.value}/100
            </span>
          </div>
        ))}
      </div>
    );
  }
  return null;
};

const DashboardChartsComponent: React.FC<DashboardChartsProps> = ({ marketData, competitors }) => {
  if (!marketData?.length || !competitors?.length) return null;

  return (
    <div className="w-full max-w-6xl mt-16 grid grid-cols-1 lg:grid-cols-2 gap-8 z-10 relative">
      
      {/* ----------------------------------------------------------------- */}
      {/* CHART 1: COMPETITOR RADAR MATRIX                                  */}
      {/* ----------------------------------------------------------------- */}
      <motion.div 
        initial={{ opacity: 0, y: 40 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.8, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
        className="relative h-[22rem] bg-gradient-to-b from-white/[0.03] to-transparent backdrop-blur-2xl border border-white/10 rounded-[2rem] p-6 shadow-2xl overflow-hidden group"
      >
        {/* Subtle background glow */}
        <div className="absolute -top-20 -right-20 w-64 h-64 bg-cyan-500/10 rounded-full blur-[80px] pointer-events-none" />
        
        <h3 className="relative z-10 text-center text-white/50 text-xs font-bold uppercase tracking-[0.2em] mb-4">
          Competitor Threat Matrix
        </h3>
        
        <div className="relative z-10 w-full h-[calc(100%-2rem)]">
          <ResponsiveContainer width="100%" height="100%">
            <RadarChart cx="50%" cy="50%" outerRadius="70%" data={competitors}>
              {/* SVG Gradients for Radar Polygons */}
              <defs>
                <linearGradient id="colorUx" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.6}/>
                  <stop offset="95%" stopColor="#06b6d4" stopOpacity={0.1}/>
                </linearGradient>
                <linearGradient id="colorPrice" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#a855f7" stopOpacity={0.6}/>
                  <stop offset="95%" stopColor="#a855f7" stopOpacity={0.1}/>
                </linearGradient>
              </defs>

              <PolarGrid stroke="#ffffff10" />
              <PolarAngleAxis 
                dataKey="name" 
                stroke="#ffffff60" 
                fontSize={11} 
                tick={{ fill: '#ffffff80', fontWeight: 600 }} 
              />
              <RechartsTooltip content={<CustomRadarTooltip />} cursor={false} />
              
              <Radar 
                name="UX & Design" 
                dataKey="UX" 
                stroke="#06b6d4" 
                strokeWidth={2}
                fill="url(#colorUx)" 
                fillOpacity={1} 
              />
              <Radar 
                name="Price & Value" 
                dataKey="Price" 
                stroke="#a855f7" 
                strokeWidth={2}
                fill="url(#colorPrice)" 
                fillOpacity={1} 
              />
            </RadarChart>
          </ResponsiveContainer>
        </div>
      </motion.div>

      {/* ----------------------------------------------------------------- */}
      {/* CHART 2: MARKET SIZE BAR CHART                                    */}
      {/* ----------------------------------------------------------------- */}
      <motion.div 
        initial={{ opacity: 0, y: 40 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.8, delay: 0.3, ease: [0.16, 1, 0.3, 1] }}
        className="relative h-[22rem] bg-gradient-to-b from-white/[0.03] to-transparent backdrop-blur-2xl border border-white/10 rounded-[2rem] p-6 shadow-2xl overflow-hidden group"
      >
        {/* Subtle background glow */}
        <div className="absolute -bottom-20 -left-20 w-64 h-64 bg-emerald-500/10 rounded-full blur-[80px] pointer-events-none" />

        <h3 className="relative z-10 text-center text-white/50 text-xs font-bold uppercase tracking-[0.2em] mb-4">
          Addressable Market Pipeline
        </h3>

        <div className="relative z-10 w-full h-[calc(100%-2rem)]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={marketData} margin={{ top: 20, right: 10, left: -20, bottom: 0 }}>
              <defs>
                <linearGradient id="colorMarket" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#10b981" stopOpacity={1}/>
                  <stop offset="100%" stopColor="#047857" stopOpacity={0.3}/>
                </linearGradient>
              </defs>

              <XAxis 
                dataKey="name" 
                stroke="#ffffff30" 
                tick={{ fill: '#ffffff80', fontSize: 12, fontWeight: 600 }} 
                axisLine={false} 
                tickLine={false} 
                dy={10}
              />
              <YAxis 
                stroke="#ffffff30" 
                tick={{ fill: '#ffffff60', fontSize: 11 }} 
                axisLine={false} 
                tickLine={false} 
                tickFormatter={(value) => `$${value}M`}
              />
              <RechartsTooltip content={<CustomBarTooltip />} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
              
              <Bar 
                dataKey="value" 
                radius={[8, 8, 0, 0]} 
                animationDuration={1500}
                animationEasing="ease-out"
              >
                {marketData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill="url(#colorMarket)" />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </motion.div>

    </div>
  );
};

export default memo(DashboardChartsComponent);