import { NextResponse } from 'next/server';
import Groq from "groq-sdk";

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

export async function POST(req: Request) {
  try {
    const { idea, question } = await req.json();

    if (!question) {
      return NextResponse.json({ error: "Question required." }, { status: 400 });
    }

    // This prompt decides WHO should answer the question, and what they say.
    const SYSTEM_PROMPT = `
      You are the AI boardroom for a startup idea: "${idea}".
      The user (the founder) is asking a follow-up question.
      
      You must decide WHICH of the 5 personas (CEO, CTO, CFO, CMO, Judge) is best suited to answer this specific question.
      - If it's about tech/code, pick CTO.
      - If it's about money/monetization, pick CFO.
      - If it's about marketing/users, pick CMO.
      - If it's about vision, pick CEO.
      - If it's asking for a harsh critique, pick Judge.

      Respond in ONLY valid JSON matching this exact structure:
      {
        "agent": "<Must be EXACTLY one of: 'CEO', 'CTO', 'CFO', 'CMO', 'Judge'>",
        "text": "<The agent's spoken answer to the user's question. Keep it under 3 sentences, in their specific tone/personality.>"
      }
    `;

    const completion = await groq.chat.completions.create({
      model: 'llama-3.1-8b-instant',
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: `My question: ${question}` }
      ],
      response_format: { type: 'json_object' },
      temperature: 0.7,
    });

    const rawJson = completion.choices[0]?.message?.content;
    return NextResponse.json(JSON.parse(rawJson || "{}"));

  } catch (error) {
    console.error("Chat API Error:", error);
    return NextResponse.json({ error: "Failed to generate answer" }, { status: 500 });
  }
}
