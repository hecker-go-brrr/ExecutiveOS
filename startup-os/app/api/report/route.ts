import { NextResponse } from 'next/server';
import Groq from "groq-sdk";

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

export async function POST(req: Request) {
  try {
    const { idea } = await req.json();

    if (!idea) {
      return NextResponse.json({ error: "Idea required." }, { status: 400 });
    }

    const SYSTEM_PROMPT = `
      You are an elite Venture Capital Due Diligence Analyst. 
      The user is pitching this startup idea: "${idea}".
      You must generate a highly detailed, professional Investor Report.

      Respond in ONLY valid JSON matching this exact structure:
      {
        "swot": {
          "strengths": ["<string>", "<string>", "<string>"],
          "weaknesses": ["<string>", "<string>", "<string>"],
          "opportunities": ["<string>", "<string>", "<string>"],
          "threats": ["<string>", "<string>", "<string>"]
        },
        "personas": [
          { "name": "<User Name>", "role": "<Job/Demographic>", "painPoint": "<Their biggest problem>", "motivation": "<Why they need this>" },
          { "name": "<User Name>", "role": "<Job/Demographic>", "painPoint": "<Their biggest problem>", "motivation": "<Why they need this>" },
          { "name": "<User Name>", "role": "<Job/Demographic>", "painPoint": "<Their biggest problem>", "motivation": "<Why they need this>" }
        ],
        "roadmap": [
          { "month": "Month 1", "focus": "<Core objective>", "tasks": ["<Task 1>", "<Task 2>"] },
          { "month": "Month 2", "focus": "<Core objective>", "tasks": ["<Task 1>", "<Task 2>"] },
          { "month": "Month 3", "focus": "<Core objective>", "tasks": ["<Task 1>", "<Task 2>"] },
          { "month": "Month 6", "focus": "<Core objective>", "tasks": ["<Task 1>", "<Task 2>"] }
        ]
      }
    `;

    const completion = await groq.chat.completions.create({
      model: 'llama-3.1-8b-instant',
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: `Generate the investor report for: ${idea}` }
      ],
      response_format: { type: 'json_object' },
      temperature: 0.5, // Lower temperature for more analytical, serious business data
      max_tokens: 3000, 
    });

    const rawJson = completion.choices[0]?.message?.content;
    return NextResponse.json(JSON.parse(rawJson || "{}"));

  } catch (error) {
    console.error("Report API Error:", error);
    return NextResponse.json({ error: "Failed to generate report" }, { status: 500 });
  }
}