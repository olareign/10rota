/* Stands in for Claude on this computer, so writing can be tried without a key and without paying. It gives back simple
   words in the shape that was asked for. Ask it to "break it" to see what happens when writing fails. */
import { createServer } from "node:http";

/* The real Claude refuses a shape that uses anything else, so the pretend ones do too.
   From platform.claude.com, "Structured outputs schema rules", 27 December 2026. */
const ALLOWED = new Set(["type", "properties", "required", "additionalProperties", "items", "enum", "const", "anyOf", "allOf", "$ref", "$defs", "definitions", "default", "format", "pattern", "minItems", "minLength", "maxLength", "title", "description"]);
export function badShape(schema) {
  if (!schema || typeof schema !== "object") return null;
  const odd = Object.keys(schema).find((k) => !ALLOWED.has(k)) ?? (schema.minItems > 1 ? "minItems" : null);
  if (odd) return `output_config.format.schema: For '${schema.type}' type, property '${odd}' is not supported`;
  if (schema.type === "object" && schema.additionalProperties !== false) return "output_config.format.schema: For 'object' type, 'additionalProperties' must be explicitly set to false";
  if (schema.anyOf && schema.type) return "output_config.format.schema: 'anyOf' can't sit beside 'type'";
  const inside = [...["properties", "$defs", "definitions"].flatMap((k) => Object.values(schema[k] ?? {})), ...(schema.anyOf ?? []), ...(schema.allOf ?? []), schema.items];
  for (const part of inside) {
    const bad = badShape(part);
    if (bad) return bad;
  }
  return null;
}
const no = (res, message) => res.writeHead(400, { "content-type": "application/json", "x-should-retry": "false" }).end(JSON.stringify({ type: "error", error: { type: "invalid_request_error", message } }));

const between = (text, tag) => text.match(new RegExp(`<${tag}>\\n([\\s\\S]*?)\\n</${tag}>`))?.[1] ?? "";

function reply(asked) {
  const shape = asked.output_config.format.schema.properties;
  const text = asked.messages[0].content.map((c) => c.text ?? "").join("\n");
  const name = between(text, "business").match(/Name: (.*)/)?.[1] ?? "Us";
  const tail = `\n\n${name}\n#MadeForYou #AskUs`;
  const post = { topic: "A fresh hello", caption: `Something good is waiting for you here.\n\nTell us what you need, and we’ll take it from there.\n\nSend us a message.${tail}`, picture: 1, why: "A simple hello gets people talking.", left_out: { what: "the price", why: "You haven’t told me what it costs, and I never guess." } };
  if (shape.note) {
    const ask = between(text, "owner_asks");
    return { ...post, topic: "Your changed post", caption: ask.includes("shorter") ? `Need something good? Ask us today.${tail}` : post.caption, picture: 0, note: ask.includes("shorter") ? "I cut it down to the one thing that matters." : "I changed it the way you asked.", left_out: null };
  }
  if (shape.reply) {
    const wants = /\b(post|write|make)\b/i.test(between(text, "owner_says"));
    return wants ? { reply: "Done. It’s waiting for you to check.", post: { ...post, topic: "The post you asked for" }, picks: ["What’s ready for me?"] } : { reply: "Your posts are under Posts, and nothing goes out until you approve it.", post: null, picks: ["Make a new post"] };
  }
  if (shape.facts) return { facts: ["We answer messages every day", "We work with small shops", "You can order by message"] };
  if (shape.about) return { about: "A bright room with a sofa" };
  return post;
}

export async function writer(port) {
  const http = createServer((req, res) => {
    let body = "";
    req.on("data", (d) => (body += d));
    req.on("end", async () => {
      const asked = JSON.parse(body);
      const bad = badShape(asked.output_config.format.schema);
      if (bad) return no(res, bad);
      await new Promise((r) => setTimeout(r, 900));
      if (/break it/i.test(between(JSON.stringify(asked.messages).replaceAll("\\n", "\n"), "owner_asks")))
        return no(res, "The pretend writer was asked to break");
      res.writeHead(200, { "content-type": "application/json" }).end(
        JSON.stringify({ id: "msg_local", type: "message", role: "assistant", model: asked.model, content: [{ type: "text", text: JSON.stringify(reply(asked)) }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 1900, output_tokens: 1300 } }),
      );
    });
  });
  await new Promise((done, fail) => http.once("error", fail).listen(port, "127.0.0.1", done));
  return { url: `http://127.0.0.1:${port}`, close: () => http.close() };
}
