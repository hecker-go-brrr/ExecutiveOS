"use client";

import { useCallback, useEffect, useRef, useState } from 'react';

export type BoardAgent = 'CEO' | 'CTO' | 'CFO' | 'CMO' | 'Judge';

interface VoiceProfile {
  pitch: number;
  rate: number;
  volume: number;
  genderPref: 'male' | 'female' | 'any';
  langPreferred: string[];
}

export const useAgentVoice = () => {
  const [browserVoices, setBrowserVoices] = useState<SpeechSynthesisVoice[]>([]);
  const currentUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.speechSynthesis) return;
    const loadVoices = () => setBrowserVoices(window.speechSynthesis.getVoices());
    loadVoices();
    if (window.speechSynthesis.onvoiceschanged !== undefined) {
      window.speechSynthesis.onvoiceschanged = loadVoices;
    }
    return () => {
      if (window.speechSynthesis) window.speechSynthesis.cancel();
    };
  }, []);

  const findBestVoice = useCallback((profile: VoiceProfile) => {
    // Keywords commonly used by OS manufacturers for female/male voices
    const femaleNames = ['female', 'samantha', 'victoria', 'zira', 'karen', 'moira', 'tessa', 'susan'];
    const maleNames = ['male', 'daniel', 'alex', 'david', 'mark', 'arthur', 'george'];

    let candidates = browserVoices.filter(v => 
      profile.langPreferred.some(lang => v.lang.toLowerCase().includes(lang.toLowerCase()))
    );

    if (candidates.length === 0) candidates = browserVoices;

    if (profile.genderPref === 'female') {
      const female = candidates.find(v => femaleNames.some(name => v.name.toLowerCase().includes(name)));
      if (female) return female;
    } else if (profile.genderPref === 'male') {
      const male = candidates.find(v => maleNames.some(name => v.name.toLowerCase().includes(name)));
      if (male) return male;
    }

    return candidates[0] || null;
  }, [browserVoices]);

  const speak = useCallback((text: string, agent: BoardAgent | string, onEndCallback: () => void) => {
    if (typeof window === 'undefined' || !window.speechSynthesis) {
      onEndCallback(); return;
    }
    window.speechSynthesis.cancel();

    const cleanText = text.trim();
    if (!cleanText) { onEndCallback(); return; }

    const utterance = new SpeechSynthesisUtterance(cleanText);
    currentUtteranceRef.current = utterance;

    // The upgraded roster with genders
    const agentProfiles: Record<string, VoiceProfile> = {
      CEO:   { pitch: 0.9, rate: 0.95, volume: 1.0, genderPref: 'male',   langPreferred: ['en-US', 'en-GB'] },
      CTO:   { pitch: 1.3, rate: 1.15, volume: 1.0, genderPref: 'female', langPreferred: ['en-US', 'en-GB'] }, // Female Tech Lead
      CFO:   { pitch: 0.7, rate: 0.90, volume: 1.0, genderPref: 'male',   langPreferred: ['en-GB'] },
      CMO:   { pitch: 1.7, rate: 1.30, volume: 1.0, genderPref: 'female', langPreferred: ['en-AU', 'en-US'] }, // Female Marketing Lead
      Judge: { pitch: 0.4, rate: 0.80, volume: 1.0, genderPref: 'male',   langPreferred: ['en-GB', 'en-US'] }
    };

    const profile = agentProfiles[agent] || { pitch: 1.0, rate: 1.0, volume: 1.0, genderPref: 'any', langPreferred: ['en-US'] };

    utterance.pitch = profile.pitch;
    utterance.rate = profile.rate;
    utterance.volume = profile.volume;
    
    const matchedVoice = findBestVoice(profile);
    if (matchedVoice) utterance.voice = matchedVoice;

    utterance.onend = () => { if (currentUtteranceRef.current === utterance) { currentUtteranceRef.current = null; onEndCallback(); } };
    utterance.onerror = () => { if (currentUtteranceRef.current === utterance) { currentUtteranceRef.current = null; onEndCallback(); } };

    window.speechSynthesis.speak(utterance);
  }, [findBestVoice]);

  const stopAllSpeech = useCallback(() => {
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel();
      currentUtteranceRef.current = null;
    }
  }, []);

  return { speak, stopAllSpeech };
};