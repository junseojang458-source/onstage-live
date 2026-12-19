// Runs the Worker against a fake Anthropic API. No key or network needed.
import assert from "node:assert/strict";
import worker from "./worker.js";

const sent = [];
globalThis.fetch = async (url, init) => {
  const body = JSON.parse(init.body);
  sent.push({ url: String(url), body, headers: init.headers });
  const items = [{ nick: "새벽세시덕질", text: "왔다ㅠㅠ" }];
  return new Response(JSON.stringify({
    id: "msg_test", type: "message", role: "assistant", model: body.model, stop_reason: "end_turn",
    content: [{ type: "text", text: JSON.stringify({ items }) }], usage: { input_tokens: 10, output_tokens: 10 },
  }), { status: 200, headers: { "content-type": "application/json" } });
};

const ORIGIN = "https://junseojang458-source.github.io";
let allow = true;
const limiter = { limit: async () => ({ success: allow }) };
const env = { ALLOWED_ORIGINS: ORIGIN, ANTHROPIC_API_KEY: "sk-ant-test", PREMIUM_CODE: "star-2026", FREE_LIMITER: limiter, PREMIUM_LIMITER: limiter };
const call = (path, body, origin = ORIGIN) => worker.fetch(new Request("https://api.test" + path, {
  method: "POST", headers: { "content-type": "application/json", Origin: origin }, body: JSON.stringify(body),
}), env);

// other sites cannot use the API
let r = await call("/chat", { prompt: "hi" }, "https://evil.example");
assert.equal(r.status, 403);

// free: Haiku, text only
r = await call("/chat", { prompt: "팬 채팅 만들어줘" });
assert.equal(r.status, 200);
assert.deepEqual((await r.json()).items[0], { nick: "새벽세시덕질", text: "왔다ㅠㅠ" });
assert.equal(sent.at(-1).body.model, "claude-haiku-5-5");
assert.ok(sent.at(-1).body.system.includes("ONSTAGE"));
assert.equal(r.headers.get("Access-Control-Allow-Origin"), ORIGIN);

// free users cannot send camera images
r = await call("/chat", { prompt: "x", image: "AAAA" });
assert.equal(r.status, 403);
assert.equal((await r.json()).error, "premium_required");

// wrong code is not premium
r = await call("/check", { code: "nope" });
assert.equal((await r.json()).premium, false);

// subscriber: Opus with image and server-side fallback
r = await call("/check", { code: "star-2026" });
assert.equal((await r.json()).premium, true);
r = await call("/chat", { prompt: "x", image: "AAAA", code: "star-2026" });
assert.equal(r.status, 200);
const last = sent.at(-1);
assert.equal(last.body.model, "claude-opus-5-5");
assert.equal(last.body.content ?? last.body.messages[0].content[0].type, "image");
assert.equal(last.body.fallbacks, "default");

// limits and bad input
r = await call("/chat", { prompt: "x".repeat(7000) });
assert.equal(r.status, 400);
allow = false;
r = await call("/chat", { prompt: "x" });
assert.equal(r.status, 429);
allow = true;
r = await worker.fetch(new Request("https://api.test/chat", { method: "OPTIONS", headers: { Origin: ORIGIN } }), env);
assert.equal(r.status, 204);

console.log("all worker tests passed;", sent.length, "fake Anthropic calls");
