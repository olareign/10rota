import type { Overview } from "@10rota/shared";

/** What waits for an admin, in one place: the overview, the bell and the number in the menu all read this. */
export const attention = ({ attention: a, emailsOn }: Overview) =>
  [
    { n: emailsOn ? 0 : 1, words: "Emails are off. Nobody can confirm an address or reset a password alone", href: "/admin/settings", alone: true },
    { n: a.password, words: "asked for a new password", href: "/admin/businesses?filter=password" },
    { n: a.emails, words: "didn’t get their last email", href: "/admin/businesses?filter=emails" },
    { n: a.waiting, words: "waiting to hear about the sales manager", href: "/admin/businesses?filter=waiting" },
    { n: a.used_up, words: "used all their free posts", href: "/admin/businesses?filter=used_up" },
  ].filter((x) => x.n > 0);
