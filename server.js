const express = require("express");
const fs = require("fs");
const path = require("path");

loadEnv();

const app = express();
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || "127.0.0.1";
const AI_PROVIDER = (process.env.AI_PROVIDER || "openai").toLowerCase();
const MODEL = AI_PROVIDER === "gemini"
  ? process.env.GEMINI_MODEL || "gemini-2.5-flash"
  : process.env.OPENAI_MODEL || "gpt-5.4-nano";
const AI_BUDGET_PER_CLIENT_USD = Number(process.env.AI_BUDGET_PER_CLIENT_USD || 0.5);
const AI_FREE_CALL_LIMIT_PER_CLIENT = Number(process.env.AI_FREE_CALL_LIMIT_PER_CLIENT || 25);
const INPUT_PRICE_PER_MILLION = 0.2;
const OUTPUT_PRICE_PER_MILLION = 1.25;
const USAGE_PATH = path.join(__dirname, ".ai-usage.json");

app.use(express.json({ limit: "1mb" }));
app.use(express.static(__dirname));

app.get("/api/status", (_req, res) => {
  res.json({
    ready: hasApiKey(),
    provider: AI_PROVIDER,
    model: MODEL,
    budgetPerClientUsd: AI_BUDGET_PER_CLIENT_USD,
    freeCallLimitPerClient: AI_FREE_CALL_LIMIT_PER_CLIENT
  });
});

app.post("/api/extract", async (req, res) => {
  try {
    if (!hasApiKey()) {
      return res.status(400).json({
        error: `AI Extract needs ${AI_PROVIDER === "gemini" ? "GEMINI_API_KEY" : "OPENAI_API_KEY"} in .env. Fast Extract still works without it.`
      });
    }

    const text = String(req.body.text || "").trim();
    if (!text) {
      return res.status(400).json({ error: "Paste academic text before running AI Extract." });
    }

    if (text.length > 24000) {
      return res.status(400).json({ error: "This paste is too long for the demo. Try a smaller syllabus section." });
    }

    const clientId = cleanClientId(req.body.clientId || req.ip);
    const usage = loadUsage();
    const currentSpend = usage[clientId]?.spentUsd || 0;
    const currentCalls = usage[clientId]?.calls || 0;
    const estimatedCost = estimateRequestCost(text);
    if (AI_PROVIDER === "gemini" && currentCalls >= AI_FREE_CALL_LIMIT_PER_CLIENT) {
      return res.status(429).json({
        error: `Free AI call limit reached for this browser. Limit: ${AI_FREE_CALL_LIMIT_PER_CLIENT} AI comparisons. Fast Extract still works for free.`
      });
    }

    if (AI_PROVIDER !== "gemini" && currentSpend + estimatedCost > AI_BUDGET_PER_CLIENT_USD) {
      return res.status(429).json({
        error: `AI budget reached for this browser. Limit: $${AI_BUDGET_PER_CLIENT_USD.toFixed(2)}. Used: $${currentSpend.toFixed(4)}. Fast Extract still works for free.`
      });
    }

    const aiResult = AI_PROVIDER === "gemini"
      ? await extractWithGemini(text)
      : await extractWithOpenAi(text);

    if (!aiResult.ok) {
      return res.status(aiResult.status).json({ error: aiResult.error });
    }

    const parsed = aiResult.parsed;
    const finalCost = AI_PROVIDER === "gemini" ? 0 : estimateResponseCost(aiResult.raw, estimatedCost);
    usage[clientId] = {
      spentUsd: Number((currentSpend + finalCost).toFixed(6)),
      calls: currentCalls + 1,
      updatedAt: new Date().toISOString()
    };
    saveUsage(usage);

    res.json({
      provider: AI_PROVIDER,
      model: MODEL,
      budget: {
        spentUsd: usage[clientId].spentUsd,
        limitUsd: AI_BUDGET_PER_CLIENT_USD,
        lastCallUsd: Number(finalCost.toFixed(6)),
        calls: usage[clientId].calls,
        callLimit: AI_PROVIDER === "gemini" ? AI_FREE_CALL_LIMIT_PER_CLIENT : null
      },
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks : []
    });
  } catch (error) {
    res.status(500).json({
      error: error.message || "AI extraction failed."
    });
  }
});

startServer(PORT);

function startServer(port, attemptsLeft = 5) {
  const server = app.listen(port, HOST, () => {
    console.log(`Academic Organizer running at http://localhost:${port}`);
    if (!hasApiKey()) {
      console.log(`AI Extract is disabled until ${AI_PROVIDER === "gemini" ? "GEMINI_API_KEY" : "OPENAI_API_KEY"} is added to .env.`);
    }
  });

  server.on("error", (error) => {
    if (error.code === "EADDRINUSE" && attemptsLeft > 0) {
      const nextPort = port + 1;
      console.log(`Port ${port} is busy, trying ${nextPort}...`);
      startServer(nextPort, attemptsLeft - 1);
      return;
    }

    throw error;
  });
}

function cleanClientId(value) {
  return String(value || "unknown").replace(/[^a-zA-Z0-9_.:-]/g, "").slice(0, 80) || "unknown";
}

function hasApiKey() {
  const key = getApiKey();
  return Boolean(key && !["your_key_here", "paste_your_api_key_here"].includes(key));
}

function getApiKey() {
  if (AI_PROVIDER === "gemini") {
    return process.env.GEMINI_API_KEY || process.env.OPENAI_API_KEY || "";
  }

  return process.env.OPENAI_API_KEY || "";
}

function loadUsage() {
  try {
    if (!fs.existsSync(USAGE_PATH)) return {};
    return JSON.parse(fs.readFileSync(USAGE_PATH, "utf8"));
  } catch {
    return {};
  }
}

function saveUsage(usage) {
  fs.writeFileSync(USAGE_PATH, JSON.stringify(usage, null, 2));
}

function estimateRequestCost(text) {
  const inputTokens = Math.ceil(String(text || "").length / 4);
  const outputTokens = estimateOutputTokens(text, inputTokens);
  return (inputTokens / 1000000) * INPUT_PRICE_PER_MILLION + (outputTokens / 1000000) * OUTPUT_PRICE_PER_MILLION;
}

function estimateOutputTokens(text, inputTokens) {
  if (inputTokens === 0) return 0;
  const likelyTasks = (String(text).match(/\b(assignment|discussion|quiz|exam|project|journal|paper|reading|due by|deadline)\b/gi) || []).length;
  const lineCount = String(text).split(/\n+/).filter((line) => line.trim()).length;
  const taskGuess = Math.max(1, Math.min(30, likelyTasks || Math.ceil(lineCount / 8)));
  return Math.min(1200, Math.ceil(90 + taskGuess * 55 + inputTokens * 0.08));
}

function estimateResponseCost(data, fallbackCost) {
  const inputTokens = data.usage?.input_tokens ?? data.usage?.prompt_tokens;
  const outputTokens = data.usage?.output_tokens ?? data.usage?.completion_tokens;
  if (!Number.isFinite(inputTokens) || !Number.isFinite(outputTokens)) return fallbackCost;
  return (inputTokens / 1000000) * INPUT_PRICE_PER_MILLION + (outputTokens / 1000000) * OUTPUT_PRICE_PER_MILLION;
}

async function extractWithOpenAi(text) {
  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${getApiKey()}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model: MODEL,
      input: [
        {
          role: "system",
          content: getExtractionInstructions()
        },
        {
          role: "user",
          content: text
        }
      ],
      text: {
        format: {
          type: "json_schema",
          name: "academic_task_extraction",
          strict: true,
          schema: getTaskSchema()
        }
      }
    })
  });

  const data = await response.json();
  if (!response.ok) {
    return {
      ok: false,
      status: response.status,
      error: data.error?.message || "OpenAI request failed."
    };
  }

  return {
    ok: true,
    raw: data,
    parsed: parseResponseJson(data)
  };
}

async function extractWithGemini(text) {
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(MODEL)}:generateContent`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": getApiKey()
    },
    body: JSON.stringify({
      contents: [
        {
          role: "user",
          parts: [
            {
              text: `${getExtractionInstructions()}\n\nReturn valid JSON only with this exact shape:\n${JSON.stringify(getTaskSchema())}\n\nAcademic text:\n${text}`
            }
          ]
        }
      ],
      generationConfig: {
        temperature: 0.1,
        responseMimeType: "application/json"
      }
    })
  });

  const data = await response.json();
  if (!response.ok) {
    return {
      ok: false,
      status: response.status,
      error: data.error?.message || "Gemini request failed."
    };
  }

  return {
    ok: true,
    raw: data,
    parsed: parseGeminiJson(data)
  };
}

function getExtractionInstructions() {
  return "Extract academic tasks from pasted college course material. Return only tasks that a student could act on. Keep titles short and practical. Use 'No deadline found' when the deadline is not stated. If a week range is given, use the end of that range as the due date for tasks without a separate date.";
}

function getTaskSchema() {
  return {
    type: "object",
    additionalProperties: false,
    properties: {
      tasks: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          properties: {
            course: { type: "string" },
            title: { type: "string" },
            deadline: { type: "string" },
            category: {
              type: "string",
              enum: ["Assignment", "Reading", "Quiz", "Exam", "Discussion", "Project", "Lab", "Writing", "Update"]
            },
            confidence: {
              type: "string",
              enum: ["High", "Medium", "Low"]
            },
            notes: { type: "string" }
          },
          required: ["course", "title", "deadline", "category", "confidence", "notes"]
        }
      }
    },
    required: ["tasks"]
  };
}

function loadEnv() {
  const envPath = path.join(__dirname, ".env");
  if (!fs.existsSync(envPath)) return;

  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const equalsIndex = trimmed.indexOf("=");
    if (equalsIndex === -1) continue;
    const key = trimmed.slice(0, equalsIndex).trim();
    const value = trimmed.slice(equalsIndex + 1).trim().replace(/^["']|["']$/g, "");
    if (!process.env[key]) process.env[key] = value;
  }
}

function parseResponseJson(data) {
  if (data.output_parsed) return data.output_parsed;
  if (typeof data.output_text === "string") return JSON.parse(data.output_text);

  const textPart = data.output
    ?.flatMap((item) => item.content || [])
    ?.find((content) => content.type === "output_text" && content.text);

  if (textPart?.text) return JSON.parse(textPart.text);
  return { tasks: [] };
}

function parseGeminiJson(data) {
  const outputText = data.output_text || data.candidates
    ?.flatMap((candidate) => candidate.content?.parts || [])
    ?.map((part) => part.text || "")
    ?.join("\n");

  if (!outputText) return { tasks: [] };

  const cleaned = outputText
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "");

  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  const jsonText = firstBrace >= 0 && lastBrace >= firstBrace
    ? cleaned.slice(firstBrace, lastBrace + 1)
    : cleaned;

  return JSON.parse(jsonText);
}
