"use client";

import React, { memo } from "react";
import { motion, Variants } from "framer-motion";

export interface AgentOrbProps {
  /** Determines if the physics engine should trigger the high-energy speaking state */
  isSpeaking: boolean;
  /** Tailwind gradient starting color (e.g., 'from-amber-400') */
  colorFrom: string;
  /** Tailwind gradient ending color (e.g., 'to-orange-600') */
  colorTo: string;
  /** The display name of the Harry Potter character */
  name: string;
}

// ----------------------------------------------------------------------
// Advanced Framer Motion Physics Variants
// ----------------------------------------------------------------------

// The ambient background glow that expands heavily when active
const ambientGlowVariants: Variants = {
  idle: {
    scale: 0.8,
    opacity: 0.15,
    rotate: 0,
    transition: { duration: 4, repeat: Infinity, repeatType: "reverse", ease: "easeInOut" }
  },
  speaking: {
    scale: [1, 1.6, 1.2, 1.7, 1.1],
    opacity: [0.6, 0.9, 0.5, 0.8, 0.7],
    rotate: [0, 90, 180, 270, 360],
    transition: { duration: 2.5, repeat: Infinity, ease: "easeInOut" }
  }
};

// The 'Liquid iOS Siri' layer that constantly shifts its border-radius to look organic
const liquidCoreVariants: Variants = {
  idle: {
    scale: 1,
    borderRadius: ["50%", "50%", "50%", "50%", "50%"],
    rotate: 0,
    opacity: 0.4,
    transition: { duration: 8, repeat: Infinity, ease: "linear" }
  },
  speaking: {
    scale: [1, 1.25, 0.95, 1.3, 1],
    borderRadius: ["50%", "40% 60% 70% 30%", "60% 40% 30% 70%", "30% 70% 50% 50%", "50%"],
    rotate: [0, 120, 240, 360],
    opacity: 1,
    transition: { duration: 1.8, repeat: Infinity, ease: "backInOut" }
  }
};

const AgentOrbComponent: React.FC<AgentOrbProps> = ({ isSpeaking, colorFrom, colorTo, name }) => {
  const animationState = isSpeaking ? "speaking" : "idle";

  return (
    <div className="relative flex flex-col items-center justify-center w-28 h-28 sm:w-36 sm:h-36 group perspective-[1000px]">
      
      {/* LAYER 1: The Ambient Atmospheric Glow 
        Uses heavy blurring and screen blending to bleed into the environment
      */}
      <motion.div
        variants={ambientGlowVariants}
        initial="idle"
        animate={animationState}
        className={`absolute inset-0 blur-[40px] bg-gradient-to-tr ${colorFrom} ${colorTo} mix-blend-screen will-change-transform pointer-events-none z-0`}
      />

      {/* LAYER 2: The Liquid Intelligence Ring 
        Rotates and morphs its shape to mimic a voice waveform wrapped in a circle
      */}
      <motion.div
        variants={liquidCoreVariants}
        initial="idle"
        animate={animationState}
        className={`absolute inset-2 blur-[10px] bg-gradient-to-bl ${colorFrom} ${colorTo} mix-blend-hard-light will-change-transform pointer-events-none z-10`}
      />

      {/* LAYER 3: The Solid Glassmorphic Core 
        The physical avatar shell that holds the character's name
      */}
      <motion.div
        animate={{ 
          scale: isSpeaking ? 1.1 : 1,
          boxShadow: isSpeaking 
            ? "0px 0px 50px rgba(255,255,255,0.6), inset 0px 0px 20px rgba(255,255,255,0.4)" 
            : "0px 10px 30px rgba(0,0,0,0.8), inset 0px 0px 5px rgba(255,255,255,0.1)"
        }}
        transition={{ duration: 0.4, type: "spring", stiffness: 300, damping: 20 }}
        className={`relative z-20 w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-gradient-to-br ${colorFrom} ${colorTo} border ${isSpeaking ? 'border-white/60' : 'border-white/10'} flex items-center justify-center backdrop-blur-2xl transition-colors duration-500`}
      >
        {/* Inner dark glass effect to make text readable */}
        <div className="absolute inset-1 rounded-full bg-black/40 backdrop-blur-md flex items-center justify-center pointer-events-none">
          <span 
            className={`font-black text-xs sm:text-sm tracking-wider uppercase transition-all duration-300 ${
              isSpeaking ? 'text-white drop-shadow-[0_0_8px_rgba(255,255,255,1)]' : 'text-white/60'
            }`}
          >
            {name}
          </span>
        </div>
      </motion.div>

      {/* Floating Particle Sparkles (Only visible when speaking) */}
      {isSpeaking && (
        <>
          <motion.div
            animate={{ y: [-10, -40], opacity: [0, 1, 0], scale: [0, 1.5, 0] }}
            transition={{ duration: 1.2, repeat: Infinity, delay: 0.2 }}
            className={`absolute top-0 right-4 w-2 h-2 rounded-full bg-white blur-[1px] z-30`}
          />
          <motion.div
            animate={{ y: [10, 40], opacity: [0, 1, 0], scale: [0, 1.2, 0] }}
            transition={{ duration: 1.5, repeat: Infinity, delay: 0.7 }}
            className={`absolute bottom-0 left-4 w-1.5 h-1.5 rounded-full bg-white blur-[1px] z-30`}
          />
        </>
      )}
    </div>
  );
};

// Exporting as memoized component to prevent cascading re-renders across all 5 orbs
export default memo(AgentOrbComponent);