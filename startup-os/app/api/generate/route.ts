import { NextResponse } from 'next/server';
import Groq from "groq-sdk";

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { idea } = body;

    if (!idea || typeof idea !== 'string') {
      return NextResponse.json({ error: "A valid startup idea is required." }, { status: 400 });
    }

    // ----------------------------------------------------------------------
    // THE CONFLICT ENGINE: Advanced Prompting for Back-and-Forth Debate
    // ----------------------------------------------------------------------
    const SYSTEM_PROMPT = `
      You are an elite AI startup simulator. The user will provide a startup idea. 
      You must simulate a highly realistic, tense, and fiery boardroom debate using these 5 personas:
      
      1. CEO: The Visionary. Pitches the massive, world-changing scale of the idea.
      2. CTO: The Pragmatist. Highly technical. Worries about server costs, MVP scope creep, and architectural nightmares.
      3. CFO: The Penny-Pincher. Ruthless about unit economics, CAC (Customer Acquisition Cost), and profitability. Hates burning money.
      4. CMO: The Growth Hacker. Aggressive, focuses on viral loops, brand positioning, and dominating the market.
      5. Judge: The Reality Check. Brutally honest, pessimistic venture capitalist who delivers the final verdict.

      RULES OF THE DEBATE:
      - They MUST argue and push back on each other. 
      - The CMO should propose an expensive marketing strategy, and the CFO MUST shoot it down.
      - The CEO should have a grand vision, and the CTO MUST complain about how hard it is to build.
      - Generate exactly 8 to 12 lines of dialogue total, bouncing rapidly between the agents.

      You MUST respond in ONLY valid JSON matching this EXACT structure. No markdown, no introductory text:
      {
        "realityCheck": { 
          "score": <number 0-100>, 
          "roast": "<A brutally honest 1-sentence critique from the Judge>", 
          "verdict": "<Must be exactly: 'Build it', 'Pivot', or 'Kill it'>" 
        },
        "marketData": [
          { "name": "TAM", "value": <Total Addressable Market in millions (number)> },
          { "name": "SAM", "value": <Serviceable Market in millions (number)> },
          { "name": "SOM", "value": <Obtainable Market in millions (number)> }
        ],
        "competitors": [
          { "name": "<Name of a real or realistic fake competitor>", "UX": <0-100>, "Price": <0-100>, "Innovation": <0-100> },
          { "name": "<Competitor 2>", "UX": <0-100>, "Price": <0-100>, "Innovation": <0-100> },
          { "name": "<Competitor 3>", "UX": <0-100>, "Price": <0-100>, "Innovation": <0-100> }
        ],
        "script": [
          { "agent": "CEO", "text": "<Opening vision...>" },
          { "agent": "CTO", "text": "<Technical pushback...>" },
          { "agent": "CMO", "text": "<Marketing pivot...>" },
          { "agent": "CFO", "text": "<Financial reality check...>" },
          { "agent": "CEO", "text": "<Counter-argument...>" },
          ... (continue the back and forth for 8-12 lines total),
          { "agent": "Judge", "text": "<Final brutal conclusion...>" }
        ]
      }
    `;

    const completion = await groq.chat.completions.create({
      model: 'llama-3.1-8b-instant', 
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: `My startup idea is: ${idea}. Evaluate it immediately.` }
      ],
      response_format: { type: 'json_object' },
      temperature: 0.8, // Slightly higher temperature makes the arguments more creative and aggressive
      max_tokens: 2000, 
    });

    const rawJson = completion.choices[0]?.message?.content;
    
    if (!rawJson) throw new Error("API returned empty payload.");

    return NextResponse.json(JSON.parse(rawJson));

  } catch (error: any) {
    console.error("Simulation API Error:", error);
    return NextResponse.json(
      { error: "The boardroom is currently unreachable.", details: error.message }, 
      { status: 500 }
    );
  }
}