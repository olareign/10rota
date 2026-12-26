import { FREE_POSTS } from "./schema";

/* What people can buy. One place, so a price is typed once. `naira: null` means it isn't decided, and every screen
   says so instead of guessing. The admin will own these once the server exists. */

export type Plan = {
  id: "free" | "social" | "sales";
  icon: string;
  name: string;
  /** Naira a month. 0 is free. */
  naira: number | null;
  line: string;
  gives: readonly string[];
  open: boolean;
};

export const PLANS: readonly Plan[] = [
  {
    id: "free",
    icon: "star-48",
    name: "Try it",
    naira: 0,
    line: "See what your staff can do.",
    gives: [`${FREE_POSTS} finished posts`, "Change the words or ask for another", "No card needed"],
    open: true,
  },
  {
    id: "social",
    icon: "megaphone-loud-32",
    name: "Social media manager",
    naira: null,
    line: "Posts made and buyers found.",
    gives: ["Posts for Instagram, Facebook and TikTok", "People who want to buy, in one place", "A reply ready for each one"],
    open: false,
  },
  {
    id: "sales",
    icon: "briefcase-48",
    name: "Sales manager",
    naira: null,
    line: "Your next hire. Coming later.",
    gives: ["Follows up your leads", "Books meetings", "Keeps you told"],
    open: false,
  },
];

export const showPrice = (naira: number | null) => (naira === null ? "Price coming soon" : naira === 0 ? "Free" : `₦${naira.toLocaleString("en-NG")}`);
