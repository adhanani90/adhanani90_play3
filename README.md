# PLAY3 Reels — Curiosity Score Service

This is a simple version of the PLAY3 Reels ranking system. It takes clip engagement data, calculates a **Curiosity Score**, ranks the clips, and returns a leaderboard with a short AI insight for the top clip.


## Getting started

**Requirement:** Node.js 20+

```bash
npm install
npm start
```

Test it in another terminal:

**macOS / Linux**

```bash
curl -s -X POST http://localhost:3000/leaderboard \
  -H "Content-Type: application/json" \
  -d '@sample_request.json'
```

**Windows (PowerShell)**

```powershell
curl.exe -s -X POST http://localhost:3000/leaderboard -H "Content-Type: application/json" -d '@sample_request.json'
curl.exe -s http://localhost:3000/leaderboard/vinamilk_launch
```

It works without any setup. If no API key is provided, the AI insight will use a simple fallback based on the numbers.
API responses are formatted with indentation so the curl output is easier to read in the terminal.

To enable real AI insights with Google Gemini:

**macOS / Linux**

```bash
GEMINI_API_KEY=your_key npm start
```

**Windows (PowerShell)**

```powershell
$env:GEMINI_API_KEY="your_key"; npm start
```

---

## API

### POST /leaderboard

Scores and ranks clips in a campaign, then returns a leaderboard and an insight for the top clip.

**Request**

```json
{
  "campaign_id": "vinamilk_launch",
  "brand": "Vinamilk",
  "clips": [
    {
      "clip_id": "clip_1a0f57",
      "player_id": "5563918",
      "engagement": {
        "views": 3000,
        "likes": 520,
        "shares": 410,
        "avg_watch_time_seconds": 9.4
      }
    }
  ]
}
```

**Response**

```json
{
  "campaign_id": "vinamilk_launch",
  "brand": "Vinamilk",
  "leaderboard": [
    {
      "rank": 1,
      "clip_id": "clip_1a0f57",
      "curiosity_score": 174.6,
      "dominant_signal": "watch_through",
      "share_rate_pct": 13.7,
      "watch_through_pct": 62.7
    }
  ],
  "insight": {
    "text": "...",
    "ai_generated": true,
    "model": "gemini-2.5-flash"
  },
  "provenance": {
    "generated_by": "play3-curiosity-engine",
    "made_with_play3": true
  }
}
```

### GET /leaderboard/:campaign_id

Returns the latest saved leaderboard for a campaign.

---

## How scoring works

I went ahead and used  log10(views) to dampen its impact in the scoring formula to make the other metrics more important. 

Instead, it uses engagement rates, with shares having more importance, then watch-through, then likes.

- share rate
- watch-through rate
- like rate

These are combined into a **Curiosity Score**. Views are only used as a dampening factor so very small samples don't rank too high.

Shares are weighted more heavily because they help distribution.

We assume a typical clip length of about **15 seconds** when calculating watch-through.

---

## Assumptions

- **Re-submitting the same `campaign_id` overwrites the saved leaderboard** — there's no history/versioning, only the latest snapshot is kept. 
- **Negative or malformed engagement values are clamped to 0** rather than rejected, so one bad field doesn't 400 the whole batch.
- **Duplicate `clip_id`s within the same request aren't de-duplicated** — each entry is scored and ranked independently. Assumed the caller sends one row per clip.
- **Malformed JSON request bodies return a clean `400`** (`{"error": "invalid JSON body"}`) instead of leaking Express's default stack trace — added after testing the failure path.

---

## What's different from the starter version

- Uses engagement rates instead of raw counts
- Only generates AI insight for the top-ranked clip
- Adds readable percentage fields for easier debugging and UI display

---

## What's built vs wrapped

- **Core logic:** scoring, ranking, validation
- **AI insight:** simple Gemini wrapper with fallback if no key is set
- **Data layer:** not included (clips are passed in the request; in production this would come from event streams via Phyllo webhooks)

---

## AI usage

Claude was used to help scaffold the Express setup and project structure. The scoring logic, prompts, and validation were written and reviewed manually.

The AI insight uses `gemini-2.5-flash` through a direct API call.

---

## What will break at scale

Right now the leaderboard is fully recomputed in memory on every request. This works for small traffic but won't scale well.

To improve it later:

1. Move rankings to Redis sorted sets for fast updates
2. Add a queue (BullMQ) so traffic spikes don't block requests
3. Cache the AI insight per campaign and only regenerate when the top clip changes
