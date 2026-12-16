"use client";

import { useEffect } from "react";

export function SolutionsAccordionHelper() {
  useEffect(() => {
    function openHashTarget() {
      const hash = window.location.hash;
      if (!hash.startsWith("#problem-")) return;
      const target = document.getElementById(decodeURIComponent(hash.slice(1)));
      if (target instanceof HTMLDetailsElement) {
        target.open = true;
        target.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
    }

    openHashTarget();
    window.addEventListener("hashchange", openHashTarget);
    return () => window.removeEventListener("hashchange", openHashTarget);
  }, []);

  return null;
}
