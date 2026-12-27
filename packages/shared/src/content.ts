import { FREE_POSTS, LOOKS, LOOK_NAME, PLATFORMS, type Goal, type Kind, type Lead, type Platform, type Post, type Send, type Words, type Workspace } from "./schema";
import { savedTags, withOurs } from "./tags";

/* Starter ideas for each kind of business. Every new business opens to these, so nobody waits. The staff write their own
   once they know something (write.ts). The words here never claim a price, a discount or a promise the owner hasn't made. */

type Idea = Pick<Post, "topic" | "caption" | "image" | "imageAlt" | "why">;
/** Words that came from here, and not from someone who knows the business. */
const PLAIN = { by: "ready", left: null } as const;
type Business = Workspace["business"];

const IDEAS: Record<Exclude<Kind, "other">, readonly ((name: string) => Idea)[]> = {
  furniture: [
    (n) => ({
      topic: "A seat with character",
      caption: `One bold chair can change a whole room.\n\nWhich would you take home, the orange or the green? Tell us below.\n\n${n}\n#HomeStyle #Interiors #Furniture`,
      image: "/photos/furniture-1.jpg",
      imageAlt: "Two patterned armchairs, one orange and one green, beside a small table",
      why: "A simple question is an easy way to start a conversation.",
    }),
    (n) => ({
      topic: "Warm colours at home",
      caption: `Warm walls, soft seats and room to breathe.\n\nWhat colour is your living room? Send us a photo and we’ll help you plan it.\n\n${n}\n#LivingRoom #WarmHome #InteriorDesign`,
      image: "/photos/furniture-2.jpg",
      imageAlt: "A living room with a terracotta wall and a cream sofa",
      why: "People who send a photo are often ready to buy.",
    }),
    (n) => ({
      topic: "Choosing the right sofa",
      caption: `Buying a sofa? Measure three things first:\n\n1. The wall it will sit on\n2. The doorway\n3. The space to walk around it\n\nSave this for later.\n\n${n}\n#SofaGuide #HomeTips`,
      image: "/photos/furniture-3.jpg",
      imageAlt: "A blue sofa with cushions under two framed pictures",
      why: "Helpful tips get saved, so people come back to you.",
    }),
    (n) => ({
      topic: "The reading corner",
      caption: `A soft seat, a good lamp, ten quiet minutes.\n\nWhere is your favourite spot at home?\n\n${n}\n#CosyHome #ReadingCorner`,
      image: "/photos/furniture-4.jpg",
      imageAlt: "A pale sofa beside a standing lamp and a small wooden table",
      why: "It shows how a room feels, not only how it looks.",
    }),
  ],
  fashion: [
    (n) => ({
      topic: "Easy everyday colours",
      caption: `Green, grey, or something warmer?\n\nTell us the colour you reach for most.\n\n${n}\n#EverydayStyle #Wardrobe`,
      image: "/photos/fashion-1.jpg",
      imageAlt: "Shirts in green, grey and rust on a rail",
      why: "A quick choice is easy to answer.",
    }),
    (n) => ({
      topic: "Find your next favourite",
      caption: `The best part of the day: finding the one that fits.\n\nLooking for something special? Send us a message and we’ll help you choose.\n\n${n}\n#StyleHelp #ShopSmall`,
      image: "/photos/fashion-2.jpg",
      imageAlt: "A woman looking through a rail of clothes in a shop",
      why: "It invites people to message you.",
    }),
    (n) => ({
      topic: "Make clothes last",
      caption: `Three ways to keep clothes looking new:\n\n1. Wash them cool\n2. Use a good hanger\n3. Air them between wears\n\nSave this one.\n\n${n}\n#ClothesCare #StyleTips`,
      image: "/photos/fashion-3.jpg",
      imageAlt: "Clothes on wooden hangers",
      why: "Helpful tips get saved, so people come back to you.",
    }),
  ],
  food: [
    (n) => ({
      topic: "Fresh on the table",
      caption: `Colour on the plate, good company at the table.\n\nWho are you sharing this with? Tag them.\n\n${n}\n#FreshFood #EatTogether`,
      image: "/photos/food-1.jpg",
      imageAlt: "A bowl of vegetables and grains with fresh ingredients around it",
      why: "Tagging a friend brings new people to your page.",
    }),
    (n) => ({
      topic: "Something warm",
      caption: `Some days call for something warm.\n\nMild, medium or hot? Tell us how you like it.\n\n${n}\n#ComfortFood #SpiceLevel`,
      image: "/photos/food-2.jpg",
      imageAlt: "A copper bowl of curry with flatbread",
      why: "Everyone has an answer to this question.",
    }),
    (n) => ({
      topic: "A table for everyone",
      caption: `Planning a get-together?\n\nTell us how many people and we’ll help you plan the food.\n\n${n}\n#PartyFood #Catering`,
      image: "/photos/food-3.jpg",
      imageAlt: "Several dishes shared on one table",
      why: "It finds people with an event coming up.",
    }),
  ],
  beauty: [
    (n) => ({
      topic: "Time for you",
      caption: `When did you last take an hour just for yourself?\n\nMessage us to plan your next visit.\n\n${n}\n#SelfCare #HairCare`,
      image: "/photos/beauty-1.jpg",
      imageAlt: "A woman relaxing while her hair is washed",
      why: "It gives people a reason to book.",
    }),
    (n) => ({
      topic: "Your everyday kit",
      caption: `If you could keep only one thing in your bag, what would it be?\n\nTell us below.\n\n${n}\n#BeautyBag #Makeup`,
      image: "/photos/beauty-2.jpg",
      imageAlt: "Make-up brushes and products beside a small bag",
      why: "A quick choice is easy to answer.",
    }),
    (n) => ({
      topic: "Curls or straight?",
      caption: `Curls or straight? Pick a side.\n\n${n}\n#HairStyle #Curls`,
      image: "/photos/beauty-3.jpg",
      imageAlt: "Long curled hair being styled",
      why: "Two choices get more replies than an open question.",
    }),
  ],
  services: [
    (n) => ({
      topic: "Meet the people behind the work",
      caption: `Good work starts with a good conversation.\n\nWhat would you like help with this month? Send us a message.\n\n${n}\n#SmallBusiness #HereToHelp`,
      image: "/photos/services-1.jpg",
      imageAlt: "Two people shaking hands across a table",
      why: "It invites people to say what they need.",
    }),
    (n) => ({
      topic: "Before you choose",
      caption: `Three things to ask before you choose anyone for a job:\n\n1. What is included?\n2. How long will it take?\n3. Who do I call if I need help?\n\nSave this for later.\n\n${n}\n#GoodToKnow`,
      image: "/photos/services-2.jpg",
      imageAlt: "Someone handing over a document and a pen",
      why: "Helpful tips build trust before people buy.",
    }),
    (n) => ({
      topic: "Around the table",
      caption: `Every project starts with listening.\n\nWhat’s the one thing you want to get done next?\n\n${n}\n#Teamwork #GetItDone`,
      image: "/photos/services-3.jpg",
      imageAlt: "A team meeting around a long table",
      why: "The answers tell you what to offer.",
    }),
  ],
  software: [
    (n) => ({
      topic: "The job nobody enjoys",
      caption: `Every team has one job nobody wants to do.\n\nWhat’s yours? Tell us below.\n\n${n}\n#WorkSmarter #SmallBusiness #Software`,
      image: "/photos/services-3.jpg",
      imageAlt: "A team meeting around a long table",
      why: "The answers show you which problem to talk about next.",
    }),
    (n) => ({
      topic: "Before you try a new tool",
      caption: `Three things to check before you try a new tool:\n\n1. Which job will it take off your hands?\n2. Who on the team will use it first?\n3. Can you try it before you pay?\n\nSave this for later.\n\n${n}\n#TechTips #SmallBusiness`,
      image: "/photos/services-2.jpg",
      imageAlt: "Someone handing over a document and a pen",
      why: "Helpful tips build trust before people sign up.",
    }),
    (n) => ({
      topic: "Built from real conversations",
      caption: `The best ideas come from the people who use it every day.\n\nWhat’s one thing you wish your tools did better?\n\n${n}\n#ProductTeam #Feedback`,
      image: "/photos/services-1.jpg",
      imageAlt: "Two people shaking hands across a table",
      why: "It starts conversations with the people you want to help.",
    }),
  ],
  health: [
    (n) => ({
      topic: "Start small",
      caption: `Ten minutes today beats an hour someday.\n\nWhat small thing will you do for yourself today?\n\n${n}\n#HealthyHabits #StartSmall`,
      image: "/photos/food-1.jpg",
      imageAlt: "A bowl of vegetables and grains with fresh ingredients around it",
      why: "An easy question gets people talking.",
    }),
    (n) => ({
      topic: "Make a habit stick",
      caption: `Three ways to make a new habit stick:\n\n1. Do it at the same time each day\n2. Start smaller than you think\n3. Tell someone you’re doing it\n\nSave this one.\n\n${n}\n#Wellbeing #Habits`,
      image: "/photos/services-3.jpg",
      imageAlt: "A group of people around a long table",
      why: "Helpful tips get saved, so people come back to you.",
    }),
    (n) => ({
      topic: "Time to rest",
      caption: `Rest is part of the work.\n\nHow do you switch off at the end of the day?\n\n${n}\n#Rest #SelfCare`,
      image: "/photos/beauty-1.jpg",
      imageAlt: "A woman relaxing with her eyes closed",
      why: "Everyone has an answer to this question.",
    }),
  ],
  education: [
    (n) => ({
      topic: "One new thing",
      caption: `If you could learn one new thing this year, what would it be?\n\nTell us below.\n\n${n}\n#KeepLearning #NewSkills`,
      image: "/photos/services-3.jpg",
      imageAlt: "People learning together around a long table",
      why: "The answers tell you what to teach next.",
    }),
    (n) => ({
      topic: "Learn it and keep it",
      caption: `Three ways to remember what you learn:\n\n1. Say it in your own words\n2. Try it the same day\n3. Teach it to a friend\n\nSave this for later.\n\n${n}\n#StudyTips #Learning`,
      image: "/photos/services-2.jpg",
      imageAlt: "Someone handing over a page of notes and a pen",
      why: "Helpful tips get saved and shared.",
    }),
    (n) => ({
      topic: "It’s never too late",
      caption: `Someone you know is ready to start again.\n\nTag them.\n\n${n}\n#NeverTooLate #Education`,
      image: "/photos/services-1.jpg",
      imageAlt: "Two people shaking hands across a table",
      why: "Tagging a friend brings new people to your page.",
    }),
  ],
  property: [
    (n) => ({
      topic: "What makes a home",
      caption: `Big kitchen or quiet garden?\n\nPick one and tell us why.\n\n${n}\n#HomeSearch #Property`,
      image: "/photos/furniture-2.jpg",
      imageAlt: "A living room with a terracotta wall and a cream sofa",
      why: "Two choices get more replies than an open question.",
    }),
    (n) => ({
      topic: "Before you view a home",
      caption: `Viewing a home? Check three things first:\n\n1. How the light falls\n2. The noise with the windows open\n3. The journey at the time you’d travel\n\nSave this for later.\n\n${n}\n#HomeTips #Renting`,
      image: "/photos/furniture-3.jpg",
      imageAlt: "A bright room with a blue sofa under two framed pictures",
      why: "Helpful tips build trust before people call.",
    }),
    (n) => ({
      topic: "The right key",
      caption: `Finding the right place starts with a good conversation.\n\nWhat’s the one thing your next home must have?\n\n${n}\n#NewHome #Property`,
      image: "/photos/services-1.jpg",
      imageAlt: "Two people shaking hands across a table",
      why: "The answers tell you what people are looking for.",
    }),
  ],
  events: [
    (n) => ({
      topic: "The moment you remember",
      caption: `Think of the best event you’ve been to.\n\nWhat made it special? Tell us below.\n\n${n}\n#EventPlanning #Celebrate`,
      image: "/photos/food-3.jpg",
      imageAlt: "Several dishes shared on one table at a gathering",
      why: "People love telling these stories.",
    }),
    (n) => ({
      topic: "Plan without the stress",
      caption: `Planning something? Start with three things:\n\n1. The date\n2. The number of people\n3. The one moment that matters most\n\nSave this for later.\n\n${n}\n#EventTips #Planning`,
      image: "/photos/services-2.jpg",
      imageAlt: "Someone handing over a plan and a pen",
      why: "It finds people with an event coming up.",
    }),
    (n) => ({
      topic: "Who’s coming?",
      caption: `Small and close, or big and loud?\n\nPick a side.\n\n${n}\n#PartyTime #Events`,
      image: "/photos/services-3.jpg",
      imageAlt: "A group of people around a long table",
      why: "Two choices get more replies than an open question.",
    }),
  ],
};

/** The last line, chosen by what the owner wants from their posts. */
const ENDING: Record<Goal, string> = {
  sell: "Want one? Send us a message.",
  bookings: "Ready to book, or have a question? Send us a message.",
  signups: "Want to try it? Send us a message and we’ll get you started.",
  known: "Follow us for more.",
};
function ideasFor({ kind, name, goal }: Pick<Business, "kind" | "name" | "goal">): Idea[] {
  // "Something else" gets the general ideas, which suit any business.
  return IDEAS[kind === "other" ? "services" : kind].map((make) => {
    const idea = make(name);
    if (!goal || (goal !== "known" && /message/i.test(idea.caption))) return idea;
    // Between the words and the name with its tags.
    const at = idea.caption.lastIndexOf(`\n\n${name}\n`);
    return { ...idea, caption: `${idea.caption.slice(0, at)}\n\n${ENDING[goal]}${idea.caption.slice(at)}` };
  });
}

/** The same ideas, ending with the business's own hashtags. */
const tagged = (business: Pick<Business, "kind" | "name" | "goal">, tags: readonly string[]) => ideasFor(business).map((i) => ({ ...i, caption: withOurs(i.caption, tags, business.name) }));

/** Pictures that suit a kind of business, for one that hasn't added its own. */
export const stockPhotos = (kind: Kind) => ideasFor({ kind, name: "", goal: null }).map((i) => ({ src: i.image, about: i.imageAlt }));

export function nextIdea(ws: Pick<Workspace, "business" | "knows">, after?: Pick<Post, "topic">): Words {
  const ideas = tagged(ws.business, savedTags(ws));
  const at = after ? ideas.findIndex((i) => i.topic === after.topic) : -1;
  return { ...ideas[(at + 1) % ideas.length]!, ...PLAIN };
}

const DAY = 86_400_000;
/** 5:00 PM in Lagos (UTC+1), `days` after the next one to come. So each day's post has its own day, even in the evening. */
export function goesOutAt(now: Date, days: number) {
  const next = new Date(now);
  next.setUTCHours(16, 0, 0, 0);
  return new Date(next.getTime() + (days + (next <= now ? 1 : 0)) * DAY).toISOString();
}

export const makePost = (id: string, idea: Idea & Partial<Words>, now: Date, days: number, more: Partial<Post> = {}): Post => ({
  id,
  ...PLAIN,
  ...idea,
  platforms: ["instagram", "facebook", "tiktok"],
  status: "review",
  goesOut: goesOutAt(now, days),
  version: 1,
  approvedVersion: null,
  problem: null,
  change: null,
  history: [{ at: new Date(now.getTime() + Math.min(days, 0) * DAY).toISOString(), text: "Your social media manager made it" }],
  ...more,
});

/** Working days until the owner chooses their own. */
export const FIRST_HOURS: Workspace["social"]["hours"] = { days: [1, 2, 3, 4, 5], start: "09:00", end: "17:00" };

/** Three finished posts: one for today and two to follow. */
export const firstPosts = (business: Pick<Business, "kind" | "name" | "goal">, now: Date, tags: readonly string[]) =>
  tagged(business, tags)
    .slice(0, 3)
    .map((idea, i) => makePost(`p${i + 1}`, idea, now, i));

/** A new business opens to three finished posts, made again once the owner has introduced it. */
export function newWorkspace({ name, kind = "other", goal = null }: { name: string; kind?: Kind; goal?: Goal | null }, now: Date, freePosts = FREE_POSTS): Workspace {
  const business: Business = { name, kind, goal, about: "", website: "" };
  const knows: Workspace["knows"] = { tone: "friendly", never: "", facts: [], tags: null };
  return {
    v: 1,
    demo: false,
    rev: 0,
    stopped: false,
    freePosts,
    business,
    social: { hours: FIRST_HOURS, hoursSet: false, paused: false, look: LOOKS[0], name: LOOK_NAME[LOOKS[0]] },
    accounts: { instagram: "off", facebook: "off", tiktok: "off" },
    names: {},
    open: [],
    sends: [],
    salesWaiting: false,
    tourSeen: false,
    knows,
    photos: [],
    writing: false,
    posts: firstPosts(business, now, savedTags({ business, knows })),
    leads: [],
    chat: [],
  };
}

const hours = (now: Date, h: number) => new Date(now.getTime() + h * 3_600_000).toISOString();

/** The sample business. People and messages are made up. It shows every status, so every screen can be tried. */
export function demoWorkspace(now: Date): Workspace {
  const b: Business = { name: "Ada Homes", kind: "furniture", goal: "sell", about: "We make sofas, chairs and tables to order in Lagos, for families furnishing a new home.", website: "https://adahomes.example" };
  const tags = ["AdaHomes", "LagosHomes", "MadeToOrder"];
  const f = tagged(b, tags);
  const past = (id: string, idea: Idea, days: number, more: Partial<Post>) => {
    const p = makePost(id, idea, now, 0, more);
    const out = new Date(now.getTime() - days * DAY);
    out.setUTCHours(16, 0, 0, 0);
    return { ...p, goesOut: out.toISOString(), approvedVersion: 1, history: [{ at: hours(now, -24 * days - 8), text: "Your social media manager made it" }, { at: hours(now, -24 * days - 6), text: "You approved it" }] };
  };
  const lead = (id: string, name: string, platform: Lead["platform"], product: string, said: string, ago: number, more: Partial<Lead>): Lead => ({
    id,
    name,
    platform,
    product,
    why: "Asked about buying.",
    reply: "Thank you for your message. Which size would suit your room?",
    status: "new",
    at: hours(now, -ago),
    replyBy: hours(now, 24 - ago),
    talk: [{ from: "them", text: said, at: hours(now, -ago) }],
    ...more,
  });
  // One for each way it can turn out: all posted, one tap left, signed out, and not sure.
  const send = (post: string, platform: Platform, days: number, status: Send["status"], more: Partial<Send> = {}): Send => {
    const due = new Date(now.getTime() - days * DAY);
    due.setUTCHours(16, 0, 0, 0);
    return { id: `${post}-${platform}`, post, platform, status, due: due.toISOString(), at: new Date(due.getTime() + 60_000).toISOString(), link: null, why: null, mine: false, ...more };
  };
  const sends = [
    send("d5", "instagram", 1, "sent"),
    send("d5", "facebook", 1, "sent"),
    send("d6", "instagram", 2, "sent"),
    send("d6", "facebook", 2, "sent"),
    send("d6", "tiktok", 2, "failed", { why: "signed_out" }),
    send("d7", "instagram", 3, "sent"),
    send("d7", "facebook", 3, "sent", { mine: true }),
    send("d7", "tiktok", 3, "inbox"),
    send("d9", "instagram", 5, "sent"),
    send("d9", "facebook", 5, "unsure", { why: "unsure" }),
  ];
  return {
    v: 1,
    demo: true,
    rev: 0,
    stopped: false,
    // One left, so running out can be tried too.
    freePosts: FREE_POSTS + 2,
    business: b,
    social: { hours: { days: [1, 2, 3, 4, 5, 6], start: "09:00", end: "17:00" }, hoursSet: true, paused: false, look: "woman-4", name: "Amara" },
    accounts: { instagram: "on", facebook: "on", tiktok: "expired" },
    names: { instagram: "@adahomes", facebook: "Ada Homes", tiktok: "@ada.homes" },
    open: [...PLATFORMS],
    sends,
    salesWaiting: false,
    tourSeen: false,
    knows: {
      tone: "friendly",
      never: "cheap, best in Nigeria",
      facts: ["Every chair and sofa is made to order in Lagos", "Delivery is free within Lagos", "Sofas start from ₦450,000", "Orders take three weeks", "We are closed on Sundays"].map((text, i) => ({ id: `f${i + 1}`, text })),
      tags,
    },
    photos: f.map((i, n) => ({ id: `s${n + 1}`, src: i.image, about: i.imageAlt })),
    writing: true,
    posts: [
      makePost("d1", { ...f[0]!, by: "staff", left: { what: "the price", why: "You haven’t told me what these chairs cost, and I never guess." } }, now, 0),
      makePost("d2", { ...f[1]!, by: "staff" }, now, 1),
      makePost(
        "d3",
        {
          topic: "Weekend sofa sale",
          caption: "Your new sofa just got easier to bring home.\n\nTake 10% off every sofa until Sunday. Each one is made to order here in Lagos, and delivery within the city is free.\n\nWant one? Send us a message.\n\nAda Homes\n#AdaHomes #LagosHomes #MadeToOrder #SofaSale",
          image: f[2]!.image,
          imageAlt: f[2]!.imageAlt,
          why: "You asked for a post about your sale.",
          by: "staff",
        },
        now,
        2,
      ),
      past("d5", f[3]!, 1, { status: "published" }),
      past("d6", { ...f[2]!, topic: "Three cushions, one look" }, 2, {
        status: "failed",
      }),
      past("d7", { ...f[0]!, topic: "A chair for the reading corner" }, 3, { status: "sent" }),
      past("d8", { ...f[1]!, topic: "A calm Sunday room" }, 4, { status: "skipped" }),
      past("d9", { ...f[3]!, topic: "Room for one more at the table" }, 5, { status: "failed" }),
    ],
    leads: [
      lead("l1", "Ngozi", "instagram", "Orange armchair", "Hi, I love the orange chair. Do you deliver to Ibadan?", 1, {
        why: "Asked about delivery, which people do when they are ready to buy.",
        reply: "Hi Ngozi, thank you. Yes, we can talk about delivery to Ibadan. Would you like one chair or a pair?",
      }),
      lead("l2", "Tunde", "facebook", "Corner sofa", "Good afternoon. How much for a corner sofa for a small flat?", 3, {
        why: "Asked for a price and described the room.",
        reply: "Good afternoon Tunde. Could you share the length of the two walls? Then we can suggest a size and send you a price.",
      }),
      lead("l3", "Halima", "instagram", "Dining table", "Is this table available in a darker wood?", 26, {
        status: "contacted",
        reply: "",
        why: "Asked for a different finish.",
        talk: [
          { from: "them", text: "Is this table available in a darker wood?", at: hours(now, -26) },
          { from: "you", text: "Yes, we can make it in walnut. How many people should it seat?", at: hours(now, -25) },
        ],
      }),
      lead("l4", "Chidi", "facebook", "Two armchairs", "I’ll take the two green ones.", 70, { status: "won", why: "Asked to buy." }),
      lead("l5", "Sade", "instagram", "Reading lamp", "Do you sell only the lamp?", 90, { status: "lost", why: "Asked about one item." }),
    ],
    chat: [
      { id: "c0", from: "you", text: "Make a post for our weekend sale. 10% off all sofas until Sunday.", post: null, picks: [] },
      { id: "c1", from: "staff", text: "Done. It’s waiting for you to check.", post: "d3", picks: ["Make one about delivery", "What’s ready for me?", "Do I have any leads?"] },
    ],
  };
}
