// PLAY3 Curiosity Score Service — Core API Engine
// Processes clip engagement metrics, updates leaderboards, and attaches AI insights.

import express from "express";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { rankLeaderboard, WEIGHTS } from "./scorer.js";
import { generateInsight } from "./insight.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, "data");

const app = express();
app.set("json spaces", 2);
app.use(express.json());

// Health check endpoint displaying active service configurations
app.get("/", (_req, res) => {
  res.json({ ok: true, service: "play3-curiosity-score", weights: WEIGHTS });
});

// Process incoming clip engagement data, rank them, and attach campaign insights
app.post("/leaderboard", async (req, res) => {
  const { campaign_id, brand, clips } = req.body || {};

  // Input validation
  if (!campaign_id || typeof campaign_id !== "string") {
    return res.status(400).json({ error: "campaign_id (string) is required" });
  }
  if (!Array.isArray(clips) || clips.length === 0) {
    return res.status(400).json({ error: "clips must be a non-empty array" });
  }
  if (clips.find((c) => !c || typeof c.clip_id !== "string") !== undefined) {
    return res.status(400).json({ error: "every clip needs a string clip_id" });
  }

  // Calculate the rankings using our scoring engine
  const leaderboard = rankLeaderboard(clips);

  // Generate an AI narrative for the #1 ranked clip
  const insight = await generateInsight(leaderboard[0], leaderboard, brand || campaign_id);

  const payload = {
    campaign_id,
    brand: brand || null,
    leaderboard,
    insight,
    provenance: { generated_by: "play3-curiosity-engine", made_with_play3: true },
    generated_at: new Date().toISOString(),
  };

  // Persist the results locally to a flat JSON file for future retrieval
  try {
    await fs.mkdir(DATA_DIR, { recursive: true });
    await fs.writeFile(
      path.join(DATA_DIR, `${campaign_id}.json`), 
      JSON.stringify(payload, null, 2)
    );
  } catch (err) {
    // Fail gracefully here so storage errors don't crash the entire request loop
    console.error("[persist] could not write leaderboard:", err.message);
  }

  res.json(payload);
});

// Fetch historical leaderboard states from local JSON files
app.get("/leaderboard/:campaign", async (req, res) => {
  try {
    const raw = await fs.readFile(path.join(DATA_DIR, `${req.params.campaign}.json`), "utf8");
    res.json(JSON.parse(raw));
  } catch {
    res.status(404).json({ error: "no leaderboard found for that campaign" });
  }
});

// Catches malformed JSON bodies so a bad request returns a clean error
app.use((err, _req, res, _next) => {
  if (err.type === "entity.parse.failed" || err instanceof SyntaxError) {
    return res.status(400).json({ error: "invalid JSON body" });
  }
  console.error("[unhandled]", err);
  res.status(500).json({ error: "internal server error" });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`play3-curiosity-score listening on :${PORT}`));
