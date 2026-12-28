/* Stands in for Instagram, Facebook and TikTok on this computer, so connecting and posting can be tried without touching a real
   account. It answers in their shapes, keeps what was "posted", and opening its address shows it.
   To see something go wrong, put one of these in a post before you approve it: #signedout #refused #badpicture #noanswer */
import { createHmac } from "node:crypto";
import { createServer } from "node:http";

const safe = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const page = (title, body) => `<!doctype html><meta name="viewport" content="width=device-width"><title>${title}</title><body style="font:17px/1.6 system-ui;max-width:460px;margin:48px auto;padding:0 20px"><h1 style="font-size:24px">${title}</h1>${body}`;

export async function platforms(port = 0, { pictures = false } = {}) {
  let n = 0;
  const id = (p) => `${p}${Date.now()}${++n}`;
  /** `next` holds what the coming calls should do instead of working, by name: publish, post, draft, prepare, stage, find, renew, token. */
  const box = { posts: [], asked: [], next: {}, pages: [{ id: "101", name: "Ada Homes" }], names: { instagram: "adahomes", tiktok: "Ada Homes" }, people: { instagram: "27100000000000001", facebook: "10200000000000001" }, web: null, codes: new Map(), prepared: new Map(), drafts: new Map(), tokens: new Map(), scope: null, refresh: new Map() };
  const token = (p, more = {}) => {
    const t = id(`${p}-token-`);
    box.tokens.set(t, { p, ...more });
    return t;
  };
  const MARKS = { "#signedout": "signed_out", "#refused": "refused", "#badpicture": "picture", "#noanswer": "dropped" };

  /** A message from Meta about one person, signed the way theirs are. */
  const signed = (person, { secret = "local-secret", at = Date.now() / 1000, ...more } = {}) => {
    const words = Buffer.from(JSON.stringify({ algorithm: "HMAC-SHA256", issued_at: Math.floor(at), user_id: person, ...more })).toString("base64url");
    return `${createHmac("sha256", secret).update(words).digest("base64url")}.${words}`;
  };

  const http = createServer((req, res) => {
    let raw = "";
    req.on("data", (d) => (raw += d));
    req.on("end", () => answer(req, res, raw).catch((e) => res.writeHead(500).end(String(e))));
  });

  async function answer(req, res, raw) {
    const url = new URL(req.url, "http://x");
    const [, host, ...rest] = url.pathname.split("/");
    const path = `/${rest.join("/")}`;
    const q = url.searchParams;
    const type = req.headers["content-type"] ?? "";
    const body = type.includes("json") ? JSON.parse(raw || "{}") : Object.fromEntries(new URLSearchParams(raw));
    const bearer = req.headers.authorization?.replace("Bearer ", "") ?? "";
    const json = (status, data) => res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(data));
    const meta = (code, sub, message, status = 400) => json(status, { error: { message, type: "OAuthException", code, error_subcode: sub, fbtrace_id: "x" } });
    const tik = (code, status = 400) => json(status, { data: {}, error: { code, message: code, log_id: "x" } });
    const isTik = host === "open.tiktokapis.com";
    const drop = () => req.socket.destroy();
    box.asked.push(`${req.method} ${host}${path}`);

    /** Does what the test asked for. "lost" does the work first and then hangs up, which is the hard one. */
    const go = async (name, caption, work) => {
      const mark = Object.keys(MARKS).find((m) => caption?.toLowerCase().includes(m));
      // "fine" works as usual even when the words ask for trouble.
      const how = box.next[name]?.shift() ?? (mark && MARKS[mark]);
      if (how === "dropped") return drop();
      if (how === "lost") return work(), drop();
      if (how === "signed_out") return isTik ? tik("access_token_invalid", 401) : meta(190, 463, "Error validating access token: Session has expired", 400);
      if (how === "refused") return isTik ? tik("invalid_params") : meta(100, 33, "Unsupported post request.");
      if (how === "picture") return isTik ? tik("photo_pull_failed") : meta(36003, 2207009, "The submitted image has an aspect ratio that cannot be published.");
      if (how === "limit") return isTik ? tik("spam_risk_too_many_pending_share", 403) : meta(9, 2207042, "You reached maximum number of posts");
      if (how === "busy") return isTik ? tik("rate_limit_exceeded", 429) : meta(4, 0, "Application request limit reached", 429);
      const done = await work();
      return json(200, isTik ? { data: done, error: { code: "ok", message: "", log_id: "x" } } : done);
    };
    const known = (p) => box.tokens.get(bearer)?.p === p;
    /** They fetch the picture themselves, from the open internet. So does this. */
    const fetched = async (src) => {
      if (!pictures) return true;
      const got = await fetch(src, { redirect: "error" }).then((r) => (r.ok ? r.arrayBuffer() : null), () => null);
      return !!got && Buffer.from(got).subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]));
    };

    // Their sign-in pages.
    if (/^www\./.test(host ?? "") && /(authorize|oauth)/.test(path)) {
      const name = host.split(".")[1];
      const back = new URL(q.get("redirect_uri"));
      box.web = back.origin;
      const state = q.get("state");
      const code = id("code-");
      box.codes.set(code, { p: name, redirect: String(back) });
      const yes = `${back}?${new URLSearchParams({ code, state })}${name === "instagram" ? "#_" : ""}`;
      const no = `${back}?${new URLSearchParams({ error: "access_denied", state })}`;
      const title = `Pretend ${{ instagram: "Instagram", facebook: "Facebook", tiktok: "TikTok" }[name]}`;
      return res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(page(title, `<p>This stands in for the real sign-in page.</p><p><a href="${safe(yes)}">Allow</a></p><p><a href="${safe(no)}">Cancel</a></p>`));
    }
    const redeem = (p) => {
      const found = box.codes.get(body.code ?? q.get("code"));
      box.codes.delete(body.code ?? q.get("code"));
      return found?.p === p && found.redirect === (body.redirect_uri ?? q.get("redirect_uri"));
    };

    if (host === "api.instagram.com") {
      if (!redeem("instagram")) return json(400, { error_type: "OAuthException", code: 400, error_message: "Invalid authorization code" });
      return json(200, { data: [{ access_token: token("instagram"), user_id: "17841400000000001", permissions: box.scope ?? "instagram_business_basic,instagram_business_content_publish" }] });
    }
    if (host === "graph.instagram.com") {
      if (path === "/access_token") return json(200, { access_token: token("instagram"), token_type: "bearer", expires_in: 5_183_944 });
      if (path === "/refresh_access_token") return go("renew", "", () => ({ access_token: token("instagram"), token_type: "bearer", expires_in: 5_183_944 }));
      if (!known("instagram")) return meta(190, 0, "Invalid OAuth access token", 401);
      const [, , node, what] = path.split("/");
      if (node === "me") return json(200, { id: box.people.instagram, user_id: "17841400000000001", username: box.names.instagram });
      if (what === "media")
        return go("prepare", body.caption, async () => {
          const it = id("1789");
          box.prepared.set(it, { caption: body.caption, image: body.image_url, status: (await fetched(body.image_url)) ? "FINISHED" : "ERROR" });
          return { id: it };
        });
      if (what === "media_publish") {
        const it = box.prepared.get(body.creation_id);
        if (it?.status !== "FINISHED") return meta(9007, 2207027, "The media is not ready for publishing");
        return go("publish", "", () => {
          it.status = "PUBLISHED";
          const post = { id: id("1790"), platform: "instagram", caption: it.caption, image: it.image };
          box.posts.push(post);
          return { id: post.id };
        });
      }
      if (q.get("fields") === "status_code") return go("stage", "", () => ({ id: node, status_code: box.prepared.get(node)?.status ?? "EXPIRED" }));
      return json(200, { id: node, permalink: `http://127.0.0.1:${http.address().port}/#${node}` });
    }
    if (host === "graph.facebook.com") {
      const [, , node, what] = path.split("/");
      if (node === "oauth") {
        if (q.get("code") && !redeem("facebook")) return meta(100, 36009, "This authorization code has been used.");
        return json(200, { access_token: token("facebook"), token_type: "bearer", expires_in: 5_183_944 });
      }
      if (!known("facebook")) return meta(190, 0, "Invalid OAuth access token", 401);
      if (node === "me" && !what) return json(200, { id: box.people.facebook });
      if (node === "me") return json(200, { data: box.pages.map((p) => ({ ...p, access_token: token("facebook") })) });
      if (what === "photos")
        return go("post", body.caption, async () => {
          const post = { id: `${node}_${id("55")}`, platform: "facebook", page: node, caption: body.caption, image: body.url };
          await fetched(body.url);
          box.posts.push(post);
          return { id: id("66"), post_id: post.id };
        });
      if (what === "feed") return go("find", "", () => ({ data: box.posts.filter((p) => p.page === node).map((p) => ({ id: p.id, message: p.caption, permalink_url: `https://www.facebook.com/${p.id}`, created_time: new Date().toISOString() })) }));
    }
    if (isTik) {
      if (path === "/v2/oauth/token/") {
        const old = body.refresh_token;
        if (body.grant_type === "refresh_token" ? !box.refresh.delete(old) : !redeem("tiktok")) return json(400, { error: "invalid_grant", error_description: "Refresh token is invalid or expired.", log_id: "x" });
        const refresh_token = id("tiktok-refresh-");
        box.refresh.set(refresh_token, true);
        return json(200, { access_token: token("tiktok"), expires_in: 86_400, refresh_token, refresh_expires_in: 31_536_000, open_id: "tt-open-1", scope: box.scope ?? "user.info.basic,video.upload", token_type: "Bearer" });
      }
      if (path === "/v2/oauth/revoke/") return box.tokens.delete(body.token), json(200, {});
      if (!known("tiktok")) return tik("access_token_invalid", 401);
      if (path === "/v2/user/info/") return json(200, { data: { user: { open_id: "tt-open-1", display_name: box.names.tiktok } }, error: { code: "ok", message: "", log_id: "x" } });
      if (path === "/v2/post/publish/content/init/")
        return go("draft", body.post_info?.description, async () => {
          const publish_id = id("p_pub_");
          const ok = await fetched(body.source_info.photo_images[0]);
          box.drafts.set(publish_id, ok ? { status: "SEND_TO_USER_INBOX" } : { status: "FAILED", fail_reason: "photo_pull_failed" });
          if (ok) box.posts.push({ id: publish_id, platform: "tiktok", caption: body.post_info.description, image: body.source_info.photo_images[0] });
          return { publish_id };
        });
      if (path === "/v2/post/publish/status/fetch/") return go("stage", "", () => box.drafts.get(body.publish_id) ?? { status: "FAILED", fail_reason: "internal" });
    }
    // What happens when someone removes 10rota in their settings there, and asks for their data to be deleted.
    if (host === "remove" && box.people[rest[0]]) {
      if (!box.web) return res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(page("Connect an account first", "<p>There is nothing to remove yet.</p>"));
      const got = await fetch(`${box.web}/meta/delete/${rest[0]}`, { method: "POST", body: new URLSearchParams({ signed_request: signed(box.people[rest[0]]) }) });
      if (!got.ok) return json(got.status, { error: await got.text() });
      const { url: see, confirmation_code: code } = await got.json();
      return res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(page("Request sent", `<p>10rota answered with the code ${safe(code)}.</p><p><a href="${safe(see)}">See what was done</a></p>`));
    }
    if (url.pathname === "/")
      return res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(page("What 10rota would have posted", box.posts.map((p) => `<article id="${safe(p.id)}"><h2 style="font-size:18px">${safe(p.platform)}</h2><img src="${safe(p.image)}" alt="" style="max-width:100%"><p style="white-space:pre-line">${safe(p.caption)}</p></article>`).reverse().join("<hr>") || "<p>Nothing yet.</p>") + `<hr><p>Remove 10rota and ask for the data to be deleted: <a href="/remove/instagram">Instagram</a>, <a href="/remove/facebook">Facebook</a></p>`);
    return json(404, { error: { code: 100, message: `Nothing here: ${req.method} ${url.pathname}` } });
  }

  await new Promise((done, fail) => http.once("error", fail).listen(port, "127.0.0.1", done));
  const at = `http://127.0.0.1:${http.address().port}`;
  const env = { PLATFORMS_URL: at, INSTAGRAM_ID: "local", INSTAGRAM_SECRET: "local-secret", FACEBOOK_ID: "local", FACEBOOK_SECRET: "local-secret", TIKTOK_KEY: "local", TIKTOK_SECRET: "local-secret" };
  /** Signs in as an owner would: opens the page and follows "Allow". Gives back what the browser would carry home. */
  const allow = async (signIn) => {
    const html = await fetch(signIn).then((r) => r.text());
    const back = new URL(html.match(/href="([^"]+)">Allow/)[1].replaceAll("&#38;", "&"));
    return { code: back.searchParams.get("code"), state: back.searchParams.get("state") };
  };
  return { box, url: at, env, allow, signed, close: () => (http.closeAllConnections(), http.close()) };
}
