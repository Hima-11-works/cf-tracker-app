export const SOLUTION_LANGUAGES = [
  { key: "cpp", label: "C++" },
  { key: "java", label: "Java" },
  { key: "python", label: "Python" },
] as const;

export type SolutionLanguage = (typeof SOLUTION_LANGUAGES)[number]["key"];

export type SolutionComplexity = {
  time: string;
  space: string;
};

export type SolutionCode = {
  cpp: string;
  java: string;
  python: string;
};

export type SolutionContent = {
  idea: string;
  approach: string[];
  complexity: SolutionComplexity;
  pitfalls: string[];
  code: SolutionCode;
  reviewNote: string | null;
};

export type SolutionProblem = SolutionContent & {
  contestId: number;
  index: string;
  name: string;
  rating: number | null;
  source?: "builtin" | "custom";
};

export type SolutionSection = {
  section: string;
  problems: SolutionProblem[];
};

export const BUILTIN_SOLUTION_SECTIONS = [
  "Warm Up - Adhocs",
  "Prefix Sum & Difference Array",
  "Sorting",
  "Greedy",
  "Two Pointers & Sliding Window",
  "Bit Manipulation",
  "Strings",
  "Math",
  "Binary Search",
  "Constructive Algorithm",
] as const;

export const SOLUTION_LIMITS = {
  idea: 2000,
  approachItems: 25,
  approachItemLength: 4000,
  complexity: 120,
  pitfallItems: 25,
  pitfallItemLength: 1000,
  codeLength: 50_000,
  reviewNote: 1000,
} as const;

export function emptySolutionContent(): SolutionContent {
  return {
    idea: "",
    approach: [],
    complexity: { time: "", space: "" },
    pitfalls: [],
    code: { cpp: "", java: "", python: "" },
    reviewNote: null,
  };
}

export function hasAnySolutionContent(solution: SolutionContent | null | undefined): boolean {
  if (!solution) return false;
  return (
    solution.idea.trim().length > 0 ||
    solution.approach.some((entry) => entry.trim().length > 0) ||
    solution.complexity.time.trim().length > 0 ||
    solution.complexity.space.trim().length > 0 ||
    solution.pitfalls.some((entry) => entry.trim().length > 0) ||
    solution.code.cpp.trim().length > 0 ||
    solution.code.java.trim().length > 0 ||
    solution.code.python.trim().length > 0 ||
    (solution.reviewNote?.trim().length ?? 0) > 0
  );
}

export function solutionProblemKey(contestId: number | string, index: string): string {
  return `${contestId}:${index.trim().toUpperCase()}`;
}

export function splitParagraphs(text: string): string[] {
  return text
    .replace(/\r\n/g, "\n")
    .split(/\n\s*\n/)
    .map((entry) => entry.trim())
    .filter(Boolean);
}

export function splitLines(text: string): string[] {
  return text
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((entry) => entry.replace(/^\s*[-*•]\s*/, "").trim())
    .filter(Boolean);
}

function normalizeCodeString(value: unknown, label: string, langLabel: string): string | { error: string } {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string") return { error: `${label} ${langLabel} code must be text.` };
  const normalized = value.replace(/\r\n/g, "\n");
  if (!normalized.trim()) return "";
  if (normalized.length > SOLUTION_LIMITS.codeLength) {
    return { error: `${label} ${langLabel} code must be under ${SOLUTION_LIMITS.codeLength.toLocaleString()} characters.` };
  }
  return normalized;
}

function normalizeStringArray(
  value: unknown,
  label: string,
  fieldName: string,
  maxItems: number,
  maxItemLength: number,
): string[] | { error: string } {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) return { error: `${label} ${fieldName} must be a list of entries.` };
  const items: string[] = [];
  for (const entry of value) {
    if (typeof entry !== "string") return { error: `${label} ${fieldName} entries must be text.` };
    const trimmed = entry.trim();
    if (!trimmed) continue;
    if (trimmed.length > maxItemLength) {
      return { error: `${label} ${fieldName} entries must be under ${maxItemLength} characters.` };
    }
    items.push(trimmed);
  }
  if (items.length > maxItems) {
    return { error: `${label} ${fieldName} supports at most ${maxItems} entries.` };
  }
  return items;
}

export function parseSolutionInput(value: unknown, label: string): SolutionContent | null | string {
  if (value === undefined || value === null) return null;
  if (typeof value !== "object" || Array.isArray(value)) return `${label} solution must be an object.`;

  const raw = value as Record<string, unknown>;
  const idea = raw.idea == null ? "" : typeof raw.idea === "string" ? raw.idea.trim() : null;
  if (idea === null) return `${label} solution idea must be text.`;
  if (idea.length > SOLUTION_LIMITS.idea) {
    return `${label} solution idea must be under ${SOLUTION_LIMITS.idea} characters.`;
  }

  const approach = normalizeStringArray(
    raw.approach,
    label,
    "approach",
    SOLUTION_LIMITS.approachItems,
    SOLUTION_LIMITS.approachItemLength,
  );
  if (!Array.isArray(approach)) return approach.error;

  const pitfalls = normalizeStringArray(
    raw.pitfalls,
    label,
    "pitfalls",
    SOLUTION_LIMITS.pitfallItems,
    SOLUTION_LIMITS.pitfallItemLength,
  );
  if (!Array.isArray(pitfalls)) return pitfalls.error;

  const rawComplexity = raw.complexity;
  if (rawComplexity !== undefined && rawComplexity !== null && (typeof rawComplexity !== "object" || Array.isArray(rawComplexity))) {
    return `${label} complexity must be an object.`;
  }
  const complexityObj = (rawComplexity ?? {}) as Record<string, unknown>;
  const time = complexityObj.time == null ? "" : typeof complexityObj.time === "string" ? complexityObj.time.trim() : null;
  const space = complexityObj.space == null ? "" : typeof complexityObj.space === "string" ? complexityObj.space.trim() : null;
  if (time === null || space === null) return `${label} complexity values must be text.`;
  if (time.length > SOLUTION_LIMITS.complexity || space.length > SOLUTION_LIMITS.complexity) {
    return `${label} complexity values must be under ${SOLUTION_LIMITS.complexity} characters.`;
  }

  const rawCode = raw.code;
  if (rawCode !== undefined && rawCode !== null && (typeof rawCode !== "object" || Array.isArray(rawCode))) {
    return `${label} code must be an object.`;
  }
  const codeObj = (rawCode ?? {}) as Record<string, unknown>;
  const cpp = normalizeCodeString(codeObj.cpp, label, "C++");
  if (typeof cpp !== "string") return cpp.error;
  const java = normalizeCodeString(codeObj.java, label, "Java");
  if (typeof java !== "string") return java.error;
  const python = normalizeCodeString(codeObj.python, label, "Python");
  if (typeof python !== "string") return python.error;

  const reviewNoteRaw =
    raw.reviewNote === undefined || raw.reviewNote === null
      ? ""
      : typeof raw.reviewNote === "string"
        ? raw.reviewNote.trim()
        : null;
  if (reviewNoteRaw === null) return `${label} review note must be text.`;
  if (reviewNoteRaw.length > SOLUTION_LIMITS.reviewNote) {
    return `${label} review note must be under ${SOLUTION_LIMITS.reviewNote} characters.`;
  }

  const normalized: SolutionContent = {
    idea,
    approach,
    complexity: { time, space },
    pitfalls,
    code: { cpp, java, python },
    reviewNote: reviewNoteRaw || null,
  };

  return hasAnySolutionContent(normalized) ? normalized : null;
}
