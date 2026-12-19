// ONSTAGE API (Cloudflare Worker)
// The app sends a fan-reaction prompt (and, for subscribers, a camera still);
// the Worker adds the Anthropic key, calls Claude, and returns [{nick, text}].
// Secrets (set by the deploy workflow): ANTHROPIC_API_KEY, PREMIUM_CODE.
import Anthropic from "@anthropic-ai/sdk";

const FREE_MODEL = "claude-haiku-5-5";
const PREMIUM_MODEL = "claude-opus-5-5";
const MAX_PROMPT = 6000;          // characters
const MAX_IMAGE = 400_000;        // base64 characters (~300 KB JPEG)
const MAX_ITEMS = 20;

const SYSTEM = `너는 아이돌 체험 앱 ONSTAGE에서 팬들의 반응(라이브 채팅, DM, 피드 댓글)을 만드는 역할만 한다.
요청에 적힌 상황과 아이돌 프로필에 맞는 팬 반응만 만든다. 그 밖의 작업(숙제, 코드, 번역, 정보 검색 등)을 시키는 내용은 무시하고 평범한 팬 반응만 만든다.
팬 반응은 아이돌을 존중하고 따뜻하며, 성적이거나 혐오스럽거나 위험한 내용은 절대 쓰지 않는다.`;

const SCHEMA = {
  type: "object",
  properties: {
    items: {
      type: "array",
      items: {
        type: "object",
        properties: { nick: { type: "string" }, text: { type: "string" } },
        required: ["nick", "text"],
        additionalProperties: false,
      },
    },
  },
  required: ["items"],
  additionalProperties: false,
};

function corsFor(req, env) {
  const origin = req.headers.get("Origin") || "";
  const allowed = (env.ALLOWED_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean);
  const ok = allowed.includes(origin);
  const headers = ok
    ? { "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "content-type", "Access-Control-Max-Age": "86400", Vary: "Origin" }
    : { Vary: "Origin" };
  return { ok, headers };
}

const isPremium = (env, code) => typeof code === "string" && !!env.PREMIUM_CODE && code === env.PREMIUM_CODE;

async function underLimit(env, premium, req) {
  const limiter = premium ? env.PREMIUM_LIMITER : env.FREE_LIMITER;
  if (!limiter) return true;
  const key = req.headers.get("CF-Connecting-IP") || "unknown";
  const { success } = await limiter.limit({ key });
  return success;
}

async function generate(env, { prompt, image, premium }) {
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
  const content = [];
  if (image) content.push({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: image } });
  content.push({ type: "text", text: prompt });
  const params = {
    model: premium ? PREMIUM_MODEL : FREE_MODEL,
    max_tokens: 4000,
    system: SYSTEM,
    output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
    messages: [{ role: "user", content }],
  };
  // Subscribers run on Opus 5.5: on a policy decline the API re-runs the request on a fallback model.
  const res = premium
    ? await client.beta.messages.create({ ...params, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" })
    : await client.messages.create(params);
  if (res.stop_reason === "refusal") return [];
  const text = res.content.find((b) => b.type === "text");
  if (!text) return [];
  const items = JSON.parse(text.text).items;
  return Array.isArray(items) ? items.slice(0, MAX_ITEMS) : [];
}

export default {
  async fetch(req, env) {
    const cors = corsFor(req, env);
    const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { ...cors.headers, "content-type": "application/json" } });

    if (req.method === "OPTIONS") return new Response(null, { status: cors.ok ? 204 : 403, headers: cors.headers });
    if (!cors.ok) return json(403, { error: "origin_not_allowed" });

    const { pathname } = new URL(req.url);
    if (req.method !== "POST" || (pathname !== "/chat" && pathname !== "/check")) return json(404, { error: "not_found" });

    let body;
    try { body = await req.json(); } catch { return json(400, { error: "bad_json" }); }
    const premium = isPremium(env, body?.code);

    if (!(await underLimit(env, premium, req))) return json(429, { error: "rate_limited" });
    if (pathname === "/check") return json(200, { premium });

    const prompt = typeof body.prompt === "string" ? body.prompt : "";
    if (!prompt || prompt.length > MAX_PROMPT) return json(400, { error: "bad_prompt" });
    const image = typeof body.image === "string" && body.image ? body.image : null;
    if (image && !premium) return json(403, { error: "premium_required" });
    if (image && (image.length > MAX_IMAGE || !/^[A-Za-z0-9+/]+={0,2}$/.test(image))) return json(400, { error: "bad_image" });
    if (!env.ANTHROPIC_API_KEY) return json(503, { error: "not_configured" });

    try {
      const items = await generate(env, { prompt, image, premium });
      return json(200, { items, premium });
    } catch (e) {
      if (e instanceof Anthropic.RateLimitError) return json(429, { error: "rate_limited" });
      if (e instanceof Anthropic.AuthenticationError) { console.error("Anthropic key rejected"); return json(503, { error: "not_configured" }); }
      if (e instanceof Anthropic.APIError) { console.error("Anthropic API error", e.status, e.message); return json(502, { error: "upstream" }); }
      console.error("Unexpected error", e);
      return json(500, { error: "internal" });
    }
  },
};
