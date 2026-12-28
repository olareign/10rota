/* The emails we send. Tables and inline colours, because mail apps ignore stylesheets. Always with a plain text copy. */

export type Letter = { subject: string; html: string; text: string };

const FONT = "font-family:'Plus Jakarta Sans',Helvetica,Arial,sans-serif";
const INK = "#23110d";
const SOFT = "#6b4f48";
const CORAL = "#d63f23";
export const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

type Parts = { title: string; lines: string[]; code?: string; button?: { text: string; link: string }; end: string };
function letter(subject: string, web: string, { title, lines, code, button, end }: Parts): Letter {
  const p = (s: string) => `<p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:${INK}">${escape(s)}</p>`;
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light"><title>${escape(subject)}</title></head>
<body style="margin:0;background:#fff4f0">
<div style="display:none;max-height:0;overflow:hidden">${escape(lines[0] ?? title)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fff4f0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#fff;border-radius:20px;${FONT}">
<tr><td style="padding:28px 28px 0"><img src="${web}/email-logo.png" width="116" height="34" alt="10rota" style="display:block;border:0;font-size:22px;font-weight:700;color:${INK}"></td></tr>
<tr><td style="padding:24px 28px 12px">
<h1 style="margin:0 0 14px;font-size:25px;line-height:1.25;letter-spacing:-.02em;color:${INK}">${escape(title)}</h1>
${lines.map(p).join("\n")}
${code ? `<p style="margin:4px 0 20px;padding:18px;border-radius:14px;background:#ffe9e2;text-align:center;font-size:34px;font-weight:700;letter-spacing:.26em;color:${INK}">${code}</p>` : ""}
${button ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:4px 0 20px"><tr><td style="border-radius:12px;background:${CORAL}"><a href="${escape(button.link)}" style="display:inline-block;padding:15px 24px;font-size:16px;font-weight:600;color:#fff;text-decoration:none">${escape(button.text)}</a></td></tr></table>` : ""}
</td></tr>
<tr><td style="padding:16px 28px 28px;border-top:1px solid #f3dcd5;font-size:14px;line-height:1.55;color:${SOFT}">${escape(end)}</td></tr>
</table></td></tr></table></body></html>`;
  const text = [title, ...lines, code, button && `${button.text}: ${button.link}`, end, "10rota"].filter(Boolean).join("\n\n");
  return { subject, html, text };
}
const hi = (name: string) => (name ? `Hi ${name.split(" ")[0]}` : "Hi");

export const codeLetter = (web: string, name: string, code: string, admin: boolean) =>
  letter(`${code} is your 10rota code`, web, {
    title: admin ? "Your sign-in code" : `${hi(name)}, confirm your email`,
    lines: [admin ? "Enter this code to finish signing in." : "Enter this code in 10rota. It proves this email is yours."],
    code,
    end: admin
      ? "It works for 15 minutes. If this wasn’t you, someone knows your password. Change it now."
      : "It works for 15 minutes. We never ask for it by phone or message. If you didn’t ask for it, you can ignore this email.",
  });

export const resetLetter = (web: string, name: string, link: string) =>
  letter("Choose a new password", web, {
    title: `${hi(name)}, choose a new password`,
    lines: ["You asked for a new password. The button works once, for the next hour."],
    button: { text: "Choose a password", link },
    end: "If you didn’t ask for this, ignore this email. Your password stays the same.",
  });

export const deleteLinkLetter = (web: string, name: string, link: string) =>
  letter("Delete your 10rota data", web, {
    title: `${hi(name)}, delete your data?`,
    lines: ["You asked us to delete your 10rota account. Open this page and say yes, and everything goes for good.", "Nothing is deleted until you do. The button works for a day."],
    button: { text: "Open the page", link },
    end: "If you didn’t ask for this, ignore this email. Nothing changes.",
  });

export const passwordChangedLetter = (web: string, name: string) =>
  letter("Your password was changed", web, {
    title: "Your password was changed",
    lines: [`${hi(name)}. The password for your 10rota account has just been changed, and other devices were signed out.`],
    button: { text: "This wasn’t me", link: `${web}/forgot` },
    end: "If it was you, there’s nothing to do.",
  });

export const emailChangedLetter = (web: string, name: string, to: string) =>
  letter("Your sign-in email was changed", web, {
    title: "Your sign-in email was changed",
    lines: [`${hi(name)}. Your 10rota account now uses ${hide(to)} to sign in. This address no longer works for it.`],
    end: "If this wasn’t you, reply to this email straight away and we’ll help.",
  });

export const writingLimitLetter = (web: string, spent: string, limit: string) =>
  letter(`Writing has used ${spent} of ${limit} this month`, web, {
    title: `${spent} of ${limit} used`,
    lines: ["Your 10rota staff have used most of this month’s money for writing.", "At the limit, writing stops until next month. Everything else carries on."],
    button: { text: "See the writing page", link: `${web}/admin/writing` },
    end: "You can change the limit there. We send this once for each limit.",
  });

export const accountOutLetter = (web: string, name: string, platform: string, account: string) =>
  letter(`${platform} has signed you out`, web, {
    title: `${platform} has signed you out`,
    lines: [`${hi(name)}. This happens now and then. Your staff can’t post to ${account} until you connect it again.`, "Nothing is lost. A post that missed its time in the last 3 days goes out as soon as you’re back."],
    button: { text: `Connect ${platform}`, link: `${web}/app/staff` },
    end: "We send this once. If you’d rather not post there, there’s nothing to do.",
  });

export const postProblemLetter = (web: string, name: string, post: string, { title, text }: { title: string; text: string }) =>
  letter(title, web, {
    title,
    lines: [`${hi(name)}. ${text}`],
    button: { text: "Open the post", link: `${web}/app/posts/${post}` },
    end: "We never post the same thing twice.",
  });

/** Enough of the address to recognise, not enough to give it away. */
const hide = (email: string) => email.replace(/^(.).*(@.*)$/, "$1•••$2");
