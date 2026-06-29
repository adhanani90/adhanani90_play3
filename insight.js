// Handles generating AI insights for the leaderboard. Includes a local fallback if the API key is missing.
const SIGNAL_LABEL = { share_rate: "share rate", watch_through: "watch-through", like_rate: "like rate" };
const DRIVER_NOUN  = { share_rate: "shareability", watch_through: "retention", like_rate: "likeability" };
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";

// Generates a dynamic fallback insight using the raw metrics if the AI call fails or isn't configured
function mockInsight(top, brand) {
  const driver = DRIVER_NOUN[top.dominant_signal] || "engagement";
  return {
    text:
      `"${top.clip_id}" tops the ${brand} leaderboard (Curiosity Score ${top.curiosity_score}), ` +
      `winning on ${driver}: ${top.watch_through_pct}% watch-through and a ${top.share_rate_pct}% share rate. ` +
      `That share rate makes it the campaign's strongest distribution clip; push its cross-post budget while the signal is hot.`,
    ai_generated: false,
    model: "mock",
  };
}

function buildPrompt(top, leaderboard, brand) {
  const winningSignal = SIGNAL_LABEL[top.dominant_signal] || top.dominant_signal;
  const rawEngagement = JSON.stringify(top.engagement);

  return `Brand: ${brand}
Top clip: ${top.clip_id} (rank #1 of ${leaderboard.length})
Curiosity Score: ${top.curiosity_score}
Share rate: ${top.share_rate_pct}%  |  Watch-through: ${top.watch_through_pct}%
Winning signal: ${winningSignal}
Raw engagement: ${rawEngagement}

Write ONE insight (max 2 sentences) for the brand's campaign dashboard:
what is making this clip win, and one concrete next action.
Reference the actual numbers. No preamble, no fluff.`;
}

// Hits the Gemini API directly using native fetch to avoid adding external SDK dependencies
async function callGemini(prompt) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;
  
  const res = await fetch(url, {
    method: "POST",
    headers: { 
      "content-type": "application/json", 
      "x-goog-api-key": process.env.GEMINI_API_KEY 
    },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ 
          text: "You are PLAY3's Intelligence Layer. You turn raw engagement metrics into one sharp, brand-facing insight for a campaign dashboard. Be specific and reference the numbers given. Two sentences maximum." 
        }],
      },
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      // Note: Turn off the thinking budget for 2.5-flash so it doesn't chew up tokens on internal reasoning chains
      generationConfig: { 
        maxOutputTokens: 512, 
        temperature: 0.7, 
        thinkingConfig: { thinkingBudget: 0 } 
      },
    }),
  });

  if (!res.ok) {
    throw new Error(`Gemini API error (${res.status}): ${await res.text()}`);
  }

  const data = await res.json();
  const text = (data.candidates?.[0]?.content?.parts || []).map((p) => p.text || "").join("").trim();
  
  if (!text) {
    throw new Error("Received empty response from Gemini model");
  }

  return text;
}

export async function generateInsight(top, leaderboard, brand) {
  // Gracefully fallback out-of-the-box if no API key is specified in env
  if (!process.env.GEMINI_API_KEY) {
    return mockInsight(top, brand);
  }

  try {
    const prompt = buildPrompt(top, leaderboard, brand);
    const text = await callGemini(prompt);
    return { text, ai_generated: true, model: GEMINI_MODEL };
  } catch (err) {
    console.error("[insight] Gemini call failed, using backup fallback:", err.message);
    return mockInsight(top, brand);
  }
}