import type { Overview } from "@10rota/shared";

/** What waits for an admin, in one place: the overview, the bell and the number in the menu all read this. */
export const attention = ({ attention: a, emailsOn, writing }: Overview) =>
  [
    { n: emailsOn ? 0 : 1, words: "Emails are off. Nobody can confirm an address or reset a password alone", href: "/admin/settings", alone: true },
    { n: writing === "no_key" ? 1 : 0, words: "Staff can’t write yet. Posts come from ready-made ideas", href: "/admin/writing", alone: true },
    { n: writing === "limit" ? 1 : 0, words: "Writing has stopped, because this month’s limit is used", href: "/admin/writing", alone: true },
    { n: a.deletions, words: a.deletions === 1 ? "person’s delete request needs you" : "delete requests need you", href: "/admin/deletions" },
    { n: a.accounts, words: "accounts and posts need a look", href: "/admin/accounts" },
    { n: a.unwritten, words: "asks didn’t work in the last day", href: "/admin/writing" },
    { n: a.password, words: "asked for a new password", href: "/admin/businesses?filter=password" },
    { n: a.emails, words: "didn’t get their last email", href: "/admin/businesses?filter=emails" },
    { n: a.waiting, words: "waiting to hear about the sales manager", href: "/admin/businesses?filter=waiting" },
    { n: a.used_up, words: "used all their free posts", href: "/admin/businesses?filter=used_up" },
  ].filter((x) => x.n > 0);
