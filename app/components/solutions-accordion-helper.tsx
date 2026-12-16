"use client";

import { useEffect } from "react";

export function SolutionsAccordionHelper() {
  useEffect(() => {
    let rafId: number | null = null;

    function openHashTarget() {
      const hash = window.location.hash;
      if (!hash.startsWith("#problem-")) return;
      let targetId: string;
      try {
        targetId = decodeURIComponent(hash.slice(1));
      } catch {
        return;
      }
      const target = document.getElementById(targetId);
      if (target instanceof HTMLDetailsElement) {
        target.open = true;
        if (rafId !== null) window.cancelAnimationFrame(rafId);
        rafId = window.requestAnimationFrame(() => {
          target.scrollIntoView({ behavior: "smooth", block: "start" });
        });
      }
    }

    openHashTarget();
    window.addEventListener("hashchange", openHashTarget);
    window.addEventListener("popstate", openHashTarget);
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener("hashchange", openHashTarget);
      window.removeEventListener("popstate", openHashTarget);
    };
  }, []);

  return null;
}
