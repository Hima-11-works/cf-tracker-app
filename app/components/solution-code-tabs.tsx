"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SOLUTION_LANGUAGES, type SolutionCode, type SolutionLanguage } from "@/lib/solution-types";

export function SolutionCodeTabs({ code }: { code: SolutionCode }) {
  const availableLanguages = SOLUTION_LANGUAGES.filter((language) => code[language.key]?.trim().length > 0);
  const [active, setActive] = useState<SolutionLanguage>(() => availableLanguages[0]?.key ?? "cpp");
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const timerRef = useRef<number | null>(null);
  const instanceId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const panelId = `${instanceId}-panel`;

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  if (availableLanguages.length === 0) return null;

  const activeIndex = availableLanguages.findIndex((language) => language.key === active);
  const resolvedIndex = activeIndex >= 0 ? activeIndex : 0;
  const resolvedLanguage = availableLanguages[resolvedIndex];

  function selectLanguage(next: SolutionLanguage) {
    setActive(next);
    setCopied(false);
    setCopyError(false);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }

  function onTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let nextIndex: number;
    if (event.key === "ArrowRight") nextIndex = (index + 1) % availableLanguages.length;
    else if (event.key === "ArrowLeft") nextIndex = (index - 1 + availableLanguages.length) % availableLanguages.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = availableLanguages.length - 1;
    else return;
    event.preventDefault();
    const next = availableLanguages[nextIndex];
    selectLanguage(next.key);
    tabRefs.current[nextIndex]?.focus();
  }

  async function copyCode() {
    setCopied(false);
    setCopyError(false);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (!navigator.clipboard) {
      setCopyError(true);
      return;
    }
    try {
      await navigator.clipboard.writeText(code[resolvedLanguage.key]);
      setCopied(true);
      timerRef.current = window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopyError(true);
    }
  }

  return (
    <div className="code-tabs-shell">
      <div className="code-tabs-bar">
        <div className="code-tabs-list" role="tablist" aria-label="Solution language">
          {availableLanguages.map((language, index) => (
            <button
              key={language.key}
              ref={(element) => { tabRefs.current[index] = element; }}
              type="button"
              role="tab"
              id={`${instanceId}-tab-${language.key}`}
              aria-selected={resolvedLanguage.key === language.key}
              aria-controls={panelId}
              tabIndex={resolvedLanguage.key === language.key ? 0 : -1}
              className="code-tabs-tab"
              onClick={() => selectLanguage(language.key)}
              onKeyDown={(event) => onTabKeyDown(event, index)}
            >
              {language.label}
            </button>
          ))}
        </div>
        <div className="code-tabs-actions">
          <span className="code-tabs-status" role="status" aria-live="polite">
            {copied ? "Copied" : copyError ? "Copy failed" : ""}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="code-tabs-copy"
            onClick={copyCode}
            aria-label={`Copy ${resolvedLanguage.label} solution`}
          >
            {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
            {copied ? "Copied" : "Copy"}
          </Button>
        </div>
      </div>
      <div id={panelId} role="tabpanel" aria-labelledby={`${instanceId}-tab-${resolvedLanguage.key}`} className="code-tabs-panel">
        <pre tabIndex={0} aria-label={`${resolvedLanguage.label} solution`} className="code-tabs-pre"><code>{code[resolvedLanguage.key]}</code></pre>
      </div>
    </div>
  );
}
