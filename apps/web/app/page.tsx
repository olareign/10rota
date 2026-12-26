import { ArrowRight, Check, Heart, MessageCircle, Send } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { PLATFORMS, PLATFORM_NAME, showPosts } from "@10rota/shared";
import { Ring, ShiftPath } from "@/components/landing/backdrop";
import { SiteFooter } from "@/components/landing/site-footer";
import { Reveal } from "@/components/landing/reveal";
import { Compare, GettingStarted, Pricing, Questions } from "@/components/landing/sections";
import { Stage } from "@/components/landing/stage";
import { TopBar } from "@/components/landing/top-bar";
import { SampleButton } from "@/components/app/sample";
import { Art, Brand } from "@/components/ui";
import { offer } from "@/lib/server";
import "@/styles/landing.css";

/** Free posts are set by the admin, so the page checks again once a minute. */
export const revalidate = 60;

const STAFF = [
  { icon: "image-48", title: "Posts made for you", text: "Words and pictures about your business, ready each day." },
  { icon: "shield-checkmark-48", title: "You approve first", text: "Read it, change it or ask for another. Then it goes out." },
  { icon: "person-heart-48", title: "Buyers spotted", text: "See who wants to buy, with a reply ready to send." },
  { icon: "briefcase-48", title: "Sales manager", text: "Follows up and books meetings. Coming next." },
];
const POSTS = [
  { on: "facebook", image: "/photos/food-2.jpg", alt: "A copper bowl of curry with flatbread", text: "Mild, medium or hot? Tell us how you like it." },
  { on: "instagram", image: "/photos/furniture-2.jpg", alt: "A living room with a terracotta wall", text: "Warm walls, soft seats and room to breathe." },
  { on: "tiktok", image: "/photos/fashion-1.jpg", alt: "Shirts on a rail", text: "Green, grey, or something warmer?" },
] as const;

export default async function Landing() {
  const { freePosts } = await offer();
  return (
    <div className="lp">
      <Reveal />
      <div className="hero">
        <Ring at="ring-hero" />
        <TopBar />
        <div className="first">
          <div className="pitch">
            <span className="badge">
              <Art name="building-store-24" size={22} />
              AI staff for your business
            </span>
            <h1>
              Hire AI staff. <span>You stay the boss.</span>
            </h1>
            <p>They make your posts and find people who want to buy. Nothing goes out until you approve it.</p>
            <div className="acts">
              <Link className="b go big" href="/start">
                Start free
                <ArrowRight />
              </Link>
              <SampleButton />
            </div>
            <span className="free">
              <Check />
              No card needed
            </span>
          </div>
          <Stage />
        </div>
      </div>
      <main>
        <div className="with">
          <span>Made for</span>
          {PLATFORMS.map((p) => (
            <b key={p} data-rv>
              <Brand name={p} size={24} />
              {PLATFORM_NAME[p]}
            </b>
          ))}
        </div>
        <section className="strip" id="staff" aria-label="What your staff do">
          {STAFF.map((s) => (
            <div key={s.title} data-rv>
              <Art name={s.icon} size={44} />
              <h2>{s.title}</h2>
              <p>{s.text}</p>
            </div>
          ))}
        </section>
        <section className="side" id="posts">
          <ShiftPath way="down" />
          <div data-rv="l">
            <h2>Posts that look like your business</h2>
            <p>Tell us about your business. Your first post is ready in under a minute.</p>
          </div>
          <div className="fan" data-fan>
            {POSTS.map((p) => (
              <figure key={p.on}>
                <figcaption>
                  <Brand name={p.on} size={20} />
                  {PLATFORM_NAME[p.on]}
                </figcaption>
                <Image src={p.image} alt={p.alt} width={480} height={480} sizes="280px" />
                <p>{p.text}</p>
                <div aria-hidden="true">
                  <Heart />
                  <MessageCircle />
                  <Send />
                </div>
              </figure>
            ))}
          </div>
        </section>
        <section className="side flip-side" id="leads">
          <ShiftPath way="up" />
          <div className="talk">
            <Image data-rv="l" className="shop" src="/photos/shop.jpg" alt="A shop owner smiling in her store" width={720} height={960} sizes="(max-width: 899px) 90vw, 420px" />
            <p className="them" data-rv="r">
              Hi, I love the orange chair. Do you deliver?
            </p>
            <div className="ready" data-rv="r">
              <span>
                <Art name="chat-48" size={26} />
                Reply ready
              </span>
              <p>Thank you! Would you like one chair or a pair?</p>
            </div>
          </div>
          <div data-rv="r">
            <h2>Buyers, handed straight to you</h2>
            <p>When someone wants to buy, you see what they said and a reply you can send.</p>
          </div>
        </section>
        <GettingStarted />
        <Compare />
        <Pricing freePosts={freePosts} />
        <Questions freePosts={freePosts} />
        <section className="end" data-rv>
          <div>
            <h2>See your first post now</h2>
            <p>You get {showPosts(freePosts)} free. No card needed.</p>
            <Link className="b big" href="/start">
              Start free
              <ArrowRight />
            </Link>
          </div>
          <Image src="/photos/owner.jpg" alt="A business owner celebrating at her laptop" width={800} height={1000} sizes="(max-width: 899px) 90vw, 440px" />
        </section>
      </main>
      <SiteFooter freePosts={freePosts} />
    </div>
  );
}
