/* Stands in for Resend on this computer. Emails land here instead of being sent, and opening its address shows them. */
import { createServer } from "node:http";

const safe = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

export async function mailbox(port) {
  const emails = [];
  const http = createServer((req, res) => {
    if (req.method !== "POST") {
      const one = emails[Number(req.url.slice(1)) - 1];
      const list = emails.map((e, i) => `<li><a href="/${i + 1}">${safe(e.subject)}</a> to ${safe(e.to)}</li>`).reverse().join("");
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(one?.html ?? `<body style="font:17px/1.8 system-ui;max-width:640px;margin:40px auto"><h1>Emails 10rota would have sent</h1><ul>${list || "None yet."}</ul>`);
      return;
    }
    let body = "";
    req.on("data", (d) => (body += d));
    req.on("end", () => {
      emails.push(JSON.parse(body));
      res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ id: `local_${emails.length}` }));
    });
  });
  await new Promise((done, fail) => http.once("error", fail).listen(port, "127.0.0.1", done));
  /** Waits for the next email to someone, because some go out after the answer. */
  const next = async (to, subject, after = 0) => {
    for (let i = 0; i < 100; i++) {
      const found = emails.filter((e) => e.to === to && subject.test(e.subject));
      if (found.length > after) return found.at(-1);
      await new Promise((r) => setTimeout(r, 100));
    }
    throw new Error(`No email to ${to} about ${subject}`);
  };
  const code = async (to, after) => (await next(to, /code/, after)).subject.slice(0, 6);
  return { url: `http://localhost:${port}`, next, code, codes: (to) => emails.filter((e) => e.to === to && /code/.test(e.subject)).length, close: () => http.close() };
}
