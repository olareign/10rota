"use client";

import { useEffect } from "react";

/**
 * Eases each part marked `data-rv` in as it comes into view, one after another among its neighbours. The page is
 * complete without it: only what is still below the screen is hidden first, and reduced motion gets none of it.
 */
export function Reveal() {
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const seen = new IntersectionObserver(
      (entries) =>
        entries.forEach(({ isIntersecting, target }) => {
          if (!isIntersecting) return;
          target.classList.add("seen");
          target.classList.remove("wait");
          seen.unobserve(target);
        }),
      { threshold: 0.15, rootMargin: "0px 0px -6% 0px" },
    );
    for (const e of document.querySelectorAll<HTMLElement>("[data-rv], [data-fan]")) {
      if (e.getBoundingClientRect().top <= innerHeight) continue;
      if (e.matches("[data-fan]")) e.classList.add("wait");
      else {
        const among = [...(e.parentElement?.children ?? [])].filter((x) => x.matches("[data-rv]")).indexOf(e);
        e.style.setProperty("--dl", `calc(${among} * var(--scene-step))`);
        e.classList.add("rv");
      }
      seen.observe(e);
    }
    return () => seen.disconnect();
  }, []);
  return null;
}
