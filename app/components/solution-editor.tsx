"use client";

import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Trash2, Upload, X } from "lucide-react";
import {
  SOLUTION_LANGUAGES,
  SOLUTION_LIMITS,
  hasAnySolutionContent,
  parseSolutionInput,
  splitLines,
  splitParagraphs,
  type SolutionContent,
  type SolutionLanguage,
} from "@/lib/solution-types";

export type SolutionDraft = {
  idea: string;
  approachText: string;
  timeComplexity: string;
  spaceComplexity: string;
  pitfallsText: string;
  code: {
    cpp: string;
    java: string;
    python: string;
  };
  reviewNote: string;
};

const MAX_UPLOAD_BYTES = 128 * 1024;

export function emptySolutionDraft(): SolutionDraft {
  return {
    idea: "",
    approachText: "",
    timeComplexity: "",
    spaceComplexity: "",
    pitfallsText: "",
    code: { cpp: "", java: "", python: "" },
    reviewNote: "",
  };
}

export function solutionContentToDraft(solution: SolutionContent | null | undefined): SolutionDraft {
  if (!solution) return emptySolutionDraft();
  return {
    idea: solution.idea ?? "",
    approachText: (solution.approach ?? []).join("\n\n"),
    timeComplexity: solution.complexity?.time ?? "",
    spaceComplexity: solution.complexity?.space ?? "",
    pitfallsText: (solution.pitfalls ?? []).join("\n"),
    code: {
      cpp: solution.code?.cpp ?? "",
      java: solution.code?.java ?? "",
      python: solution.code?.python ?? "",
    },
    reviewNote: solution.reviewNote ?? "",
  };
}

export function draftToSolutionContent(draft: SolutionDraft, label = "Solution"): SolutionContent | null | string {
  return parseSolutionInput(
    {
      idea: draft.idea,
      approach: splitParagraphs(draft.approachText),
      complexity: {
        time: draft.timeComplexity,
        space: draft.spaceComplexity,
      },
      pitfalls: splitLines(draft.pitfallsText),
      code: draft.code,
      reviewNote: draft.reviewNote.trim() || null,
    },
    label,
  );
}

export function hasDraftSolutionContent(draft: SolutionDraft): boolean {
  return hasAnySolutionContent({
    idea: draft.idea,
    approach: splitParagraphs(draft.approachText),
    complexity: { time: draft.timeComplexity, space: draft.spaceComplexity },
    pitfalls: splitLines(draft.pitfallsText),
    code: draft.code,
    reviewNote: draft.reviewNote.trim() || null,
  });
}

function detectLanguageFromFilename(fileName: string): SolutionLanguage | null {
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".cpp") || lower.endsWith(".cc") || lower.endsWith(".cxx") || lower.endsWith(".h") || lower.endsWith(".hpp")) {
    return "cpp";
  }
  if (lower.endsWith(".java")) return "java";
  if (lower.endsWith(".py")) return "python";
  return null;
}

function firstFilledLanguage(code: SolutionDraft["code"]): SolutionLanguage {
  if (code.cpp.trim()) return "cpp";
  if (code.java.trim()) return "java";
  if (code.python.trim()) return "python";
  return "cpp";
}

export function SolutionEditorFields({
  draft,
  onChange,
  idPrefix,
  disabled = false,
}: {
  draft: SolutionDraft;
  onChange: (next: SolutionDraft) => void;
  idPrefix: string;
  disabled?: boolean;
}) {
  const [activeLang, setActiveLang] = useState<SolutionLanguage>(() => firstFilledLanguage(draft.code));
  const [uploadStatus, setUploadStatus] = useState("");
  const [uploadError, setUploadError] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const activeLanguageMeta = SOLUTION_LANGUAGES.find((entry) => entry.key === activeLang) ?? SOLUTION_LANGUAGES[0];

  async function onCodeFileSelected(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setUploadError("");
    setUploadStatus("");

    if (file.size > MAX_UPLOAD_BYTES) {
      setUploadError("Code file must be 128 KB or smaller.");
      return;
    }

    try {
      const rawText = await file.text();
      if (rawText.includes("\0")) {
        setUploadError("Select a plain-text source file (.cpp, .java, .py, .txt, or .md).");
        return;
      }
      const normalized = rawText.replace(/\r\n/g, "\n");
      if (normalized.length > SOLUTION_LIMITS.codeLength) {
        setUploadError(`Code file must be under ${SOLUTION_LIMITS.codeLength.toLocaleString()} characters.`);
        return;
      }
      const detectedLang = detectLanguageFromFilename(file.name) ?? activeLang;
      const detectedLabel = SOLUTION_LANGUAGES.find((entry) => entry.key === detectedLang)?.label ?? detectedLang;
      setActiveLang(detectedLang);
      onChange({
        ...draft,
        code: {
          ...draft.code,
          [detectedLang]: normalized,
        },
      });
      setUploadStatus(`Loaded ${file.name} into ${detectedLabel}.`);
    } catch {
      setUploadError("Could not read that file. Try pasting the code instead.");
    }
  }

  return (
    <div className="solution-editor-fields">
      <div className="field">
        <Label htmlFor={`${idPrefix}-idea`}>Core idea</Label>
        <Textarea
          id={`${idPrefix}-idea`}
          className="solution-editor-textarea"
          rows={2}
          value={draft.idea}
          onChange={(event) => onChange({ ...draft, idea: event.target.value })}
          placeholder="Summarize the key observation in 1–2 sentences..."
          disabled={disabled}
        />
      </div>

      <div className="field">
        <Label htmlFor={`${idPrefix}-approach`}>Approach notes</Label>
        <Textarea
          id={`${idPrefix}-approach`}
          className="solution-editor-textarea"
          rows={4}
          value={draft.approachText}
          onChange={(event) => onChange({ ...draft, approachText: event.target.value })}
          placeholder={"Explain the algorithm step by step.\n\nSeparate paragraphs with a blank line."}
          disabled={disabled}
        />
      </div>

      <div className="solution-editor-complexity">
        <div className="field">
          <Label htmlFor={`${idPrefix}-time`}>Time complexity</Label>
          <Input
            id={`${idPrefix}-time`}
            value={draft.timeComplexity}
            onChange={(event) => onChange({ ...draft, timeComplexity: event.target.value })}
            placeholder="O(n log n)"
            disabled={disabled}
          />
        </div>
        <div className="field">
          <Label htmlFor={`${idPrefix}-space`}>Space complexity</Label>
          <Input
            id={`${idPrefix}-space`}
            value={draft.spaceComplexity}
            onChange={(event) => onChange({ ...draft, spaceComplexity: event.target.value })}
            placeholder="O(n)"
            disabled={disabled}
          />
        </div>
      </div>

      <div className="field">
        <Label htmlFor={`${idPrefix}-pitfalls`}>Pitfalls &amp; edge cases</Label>
        <Textarea
          id={`${idPrefix}-pitfalls`}
          className="solution-editor-textarea"
          rows={3}
          value={draft.pitfallsText}
          onChange={(event) => onChange({ ...draft, pitfallsText: event.target.value })}
          placeholder={"One bullet point per line (e.g., Use 64-bit integers for sums)."}
          disabled={disabled}
        />
      </div>

      <div className="field">
        <Label htmlFor={`${idPrefix}-code-${activeLang}`}>Solution code</Label>
        <div className="code-tabs-shell">
          <div className="code-tabs-bar">
            <div className="code-tabs-list" role="tablist" aria-label="Solution code language">
              {SOLUTION_LANGUAGES.map((lang) => {
                const hasCode = draft.code[lang.key].trim().length > 0;
                return (
                  <button
                    key={lang.key}
                    type="button"
                    role="tab"
                    aria-selected={activeLang === lang.key}
                    className="code-tabs-tab"
                    onClick={() => { setActiveLang(lang.key); setUploadError(""); setUploadStatus(""); }}
                    disabled={disabled}
                  >
                    {lang.label}
                    {hasCode ? <span className="solution-tab-dot" aria-label="has code" /> : null}
                  </button>
                );
              })}
            </div>
            <div className="code-tabs-actions">
              <input
                ref={fileInputRef}
                type="file"
                accept=".cpp,.cc,.cxx,.h,.hpp,.java,.py,.txt,.md"
                className="sr-only"
                onChange={(event) => void onCodeFileSelected(event)}
                disabled={disabled}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
                disabled={disabled}
              >
                <Upload data-icon="inline-start" aria-hidden="true" />
                Upload file
              </Button>
              {draft.code[activeLang].trim().length > 0 ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => onChange({ ...draft, code: { ...draft.code, [activeLang]: "" } })}
                  disabled={disabled}
                >
                  Clear {activeLanguageMeta.label}
                </Button>
              ) : null}
            </div>
          </div>
          <div className="code-tabs-panel">
            <Textarea
              id={`${idPrefix}-code-${activeLang}`}
              className="solution-code-textarea"
              rows={9}
              spellCheck={false}
              value={draft.code[activeLang]}
              onChange={(event) =>
                onChange({
                  ...draft,
                  code: { ...draft.code, [activeLang]: event.target.value },
                })
              }
              placeholder={`Paste or upload ${activeLanguageMeta.label} code...`}
              disabled={disabled}
            />
          </div>
        </div>
        {uploadStatus ? <p className="small muted solution-upload-status" role="status">{uploadStatus}</p> : null}
        {uploadError ? <Alert variant="destructive" className="form-error"><AlertDescription>{uploadError}</AlertDescription></Alert> : null}
      </div>

      <div className="field">
        <Label htmlFor={`${idPrefix}-review-note`}>Reference note (optional)</Label>
        <Input
          id={`${idPrefix}-review-note`}
          value={draft.reviewNote}
          onChange={(event) => onChange({ ...draft, reviewNote: event.target.value })}
          placeholder="Editorial link or extra note..."
          disabled={disabled}
        />
      </div>
    </div>
  );
}

export function SolutionEditorDialog({
  open,
  contestId,
  index,
  name,
  sourceLabel,
  initialDraft,
  loading = false,
  onApply,
  onClear,
  onClose,
}: {
  open: boolean;
  contestId: string;
  index: string;
  name: string;
  sourceLabel: string;
  initialDraft: SolutionDraft;
  loading?: boolean;
  onApply: (solution: SolutionContent | null) => void;
  onClear: () => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<SolutionDraft>(initialDraft);
  const [validationError, setValidationError] = useState("");
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setDraft(initialDraft);
    setValidationError("");
  }, [initialDraft, contestId, index, open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  function handleApply() {
    const parsed = draftToSolutionContent(draft, `Solution ${contestId}${index}`);
    if (typeof parsed === "string") {
      setValidationError(parsed);
      return;
    }
    onApply(parsed);
  }

  function handleDialogKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
    }
  }

  return (
    <div
      className="command-overlay solution-dialog-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="solution-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="solution-dialog-title"
        onKeyDown={handleDialogKeyDown}
      >
        <div className="solution-dialog-header">
          <div className="solution-dialog-title-group">
            <div className="solution-dialog-meta">
              <span className="admin-problem-id mono">{contestId}{index}</span>
              <Badge variant="outline">{sourceLabel}</Badge>
            </div>
            <h3 id="solution-dialog-title">{name || `Problem ${contestId}${index}`}</h3>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label="Close solution editor"
            title="Close (Esc)"
          >
            <X aria-hidden="true" />
          </Button>
        </div>

        <div className="solution-dialog-body">
          {validationError ? (
            <Alert variant="destructive" className="form-error">
              <AlertDescription>{validationError}</AlertDescription>
            </Alert>
          ) : null}

          {loading ? (
            <p className="small muted">Loading solution...</p>
          ) : (
            <SolutionEditorFields
              draft={draft}
              onChange={(next) => {
                setDraft(next);
                setValidationError("");
              }}
              idPrefix={`dialog-${contestId}-${index}`}
            />
          )}
        </div>

        <div className="solution-dialog-footer">
          <p className="small muted solution-dialog-hint">
            Applied changes are staged until you save the sheet.
          </p>
          <div className="solution-dialog-actions">
            {hasDraftSolutionContent(draft) ? (
              <Button
                type="button"
                variant="ghost"
                onClick={onClear}
                className="solution-dialog-clear"
              >
                <Trash2 data-icon="inline-start" aria-hidden="true" />
                Remove custom
              </Button>
            ) : null}
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="button" onClick={handleApply} disabled={loading}>
              Apply solution
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
