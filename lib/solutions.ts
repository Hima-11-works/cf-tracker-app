import warmUpJson from "@/content/solutions/warm-up-adhocs.json";
import prefixSumJson from "@/content/solutions/prefix-sum-difference-array.json";
import sortingJson from "@/content/solutions/sorting.json";
import greedyJson from "@/content/solutions/greedy.json";
import twoPointersJson from "@/content/solutions/two-pointers-sliding-window.json";
import bitManipulationJson from "@/content/solutions/bit-manipulation.json";
import stringsJson from "@/content/solutions/strings.json";
import mathJson from "@/content/solutions/math.json";
import binarySearchJson from "@/content/solutions/binary-search.json";
import constructiveJson from "@/content/solutions/constructive-algorithm.json";
import { getSupabaseAdmin } from "@/lib/supabase";
import {
  hasAnySolutionContent,
  solutionProblemKey,
  type SolutionCode,
  type SolutionComplexity,
  type SolutionContent,
  type SolutionProblem,
  type SolutionSection,
} from "@/lib/solution-types";

export type { SolutionCode, SolutionComplexity, SolutionContent, SolutionProblem, SolutionSection };

const warmUp: SolutionSection = warmUpJson;
const prefixSum: SolutionSection = prefixSumJson;
const sorting: SolutionSection = sortingJson;
const greedy: SolutionSection = greedyJson;
const twoPointers: SolutionSection = twoPointersJson;
const bitManipulation: SolutionSection = bitManipulationJson;
const strings: SolutionSection = stringsJson;
const math: SolutionSection = mathJson;
const binarySearch: SolutionSection = binarySearchJson;
const constructive: SolutionSection = constructiveJson;

export const solutionSections: SolutionSection[] = [
  warmUp,
  prefixSum,
  sorting,
  greedy,
  twoPointers,
  bitManipulation,
  strings,
  math,
  binarySearch,
  constructive,
];

type BuiltinEntry = {
  section: string;
  problem: SolutionProblem;
};

const builtinSolutionByKey = new Map<string, BuiltinEntry>();
for (const section of solutionSections) {
  for (const problem of section.problems) {
    builtinSolutionByKey.set(solutionProblemKey(problem.contestId, problem.index), {
      section: section.section,
      problem,
    });
  }
}

export function getSolutionSections(): SolutionSection[] {
  return solutionSections;
}

export function getBuiltinSolution(contestId: number, index: string): SolutionContent | null {
  const entry = builtinSolutionByKey.get(solutionProblemKey(contestId, index));
  if (!entry) return null;
  const { idea, approach, complexity, pitfalls, code, reviewNote } = entry.problem;
  return { idea, approach, complexity, pitfalls, code, reviewNote };
}

export function hasBuiltinSolution(contestId: number, index: string): boolean {
  return builtinSolutionByKey.has(solutionProblemKey(contestId, index));
}

export type ProblemSolutionRow = {
  problem_id: string;
  idea: string;
  approach: unknown;
  time_complexity: string;
  space_complexity: string;
  pitfalls: unknown;
  code_cpp: string;
  code_java: string;
  code_python: string;
  review_note: string | null;
};

export function isMissingSolutionsTableError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const err = error as { code?: string; message?: string };
  if (err.code === "42P01" || err.code === "PGRST205") return true;
  const msg = (err.message ?? "").toLowerCase();
  return msg.includes("problem_solutions") && (msg.includes("does not exist") || msg.includes("could not find"));
}

function toStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((entry): entry is string => typeof entry === "string" && entry.trim().length > 0);
}

export function rowToSolutionContent(row: ProblemSolutionRow): SolutionContent | null {
  const content: SolutionContent = {
    idea: row.idea ?? "",
    approach: toStringList(row.approach),
    complexity: {
      time: row.time_complexity ?? "",
      space: row.space_complexity ?? "",
    },
    pitfalls: toStringList(row.pitfalls),
    code: {
      cpp: row.code_cpp ?? "",
      java: row.code_java ?? "",
      python: row.code_python ?? "",
    },
    reviewNote: row.review_note?.trim() ? row.review_note : null,
  };
  return hasAnySolutionContent(content) ? content : null;
}

export function solutionContentToRow(problemId: string, solution: SolutionContent) {
  return {
    problem_id: problemId,
    idea: solution.idea,
    approach: solution.approach,
    time_complexity: solution.complexity.time,
    space_complexity: solution.complexity.space,
    pitfalls: solution.pitfalls,
    code_cpp: solution.code.cpp,
    code_java: solution.code.java,
    code_python: solution.code.python,
    review_note: solution.reviewNote,
    updated_at: new Date().toISOString(),
  };
}

const DB_PAGE_SIZE = 1000;

export async function readCustomSolutionsMap(
  supabase: ReturnType<typeof getSupabaseAdmin>,
  problemIds?: string[],
): Promise<Map<string, SolutionContent>> {
  const result = new Map<string, SolutionContent>();
  if (problemIds && problemIds.length === 0) return result;

  if (problemIds) {
    for (let start = 0; start < problemIds.length; start += 200) {
      const batch = problemIds.slice(start, start + 200);
      const { data, error } = await supabase
        .from("problem_solutions")
        .select("problem_id, idea, approach, time_complexity, space_complexity, pitfalls, code_cpp, code_java, code_python, review_note")
        .in("problem_id", batch);
      if (error) {
        if (isMissingSolutionsTableError(error)) return new Map();
        throw error;
      }
      for (const row of (data ?? []) as ProblemSolutionRow[]) {
        const parsed = rowToSolutionContent(row);
        if (parsed) result.set(row.problem_id, parsed);
      }
    }
    return result;
  }

  for (let start = 0; ; start += DB_PAGE_SIZE) {
    const { data, error } = await supabase
      .from("problem_solutions")
      .select("problem_id, idea, approach, time_complexity, space_complexity, pitfalls, code_cpp, code_java, code_python, review_note")
      .order("problem_id", { ascending: true })
      .range(start, start + DB_PAGE_SIZE - 1);
    if (error) {
      if (isMissingSolutionsTableError(error)) return new Map();
      throw error;
    }
    for (const row of (data ?? []) as ProblemSolutionRow[]) {
      const parsed = rowToSolutionContent(row);
      if (parsed) result.set(row.problem_id, parsed);
    }
    if (!data || data.length < DB_PAGE_SIZE) break;
  }
  return result;
}

export async function getProblemIdsWithSolutions(
  supabase: ReturnType<typeof getSupabaseAdmin>,
  problems: Array<{ id: string; contest_id: number; problem_index: string }>,
): Promise<Set<string>> {
  const idsWithSolutions = new Set<string>();
  const remainingIds: string[] = [];

  for (const problem of problems) {
    if (hasBuiltinSolution(problem.contest_id, problem.problem_index)) {
      idsWithSolutions.add(problem.id);
    } else {
      remainingIds.push(problem.id);
    }
  }

  if (remainingIds.length === 0) return idsWithSolutions;

  try {
    for (let start = 0; start < remainingIds.length; start += 200) {
      const batch = remainingIds.slice(start, start + 200);
      const { data, error } = await supabase
        .from("problem_solutions")
        .select("problem_id")
        .in("problem_id", batch);
      if (error) {
        if (isMissingSolutionsTableError(error)) return idsWithSolutions;
        throw error;
      }
      for (const row of data ?? []) {
        idsWithSolutions.add(row.problem_id);
      }
    }
  } catch (error) {
    if (!isMissingSolutionsTableError(error)) {
      console.error("Could not check problem_solutions availability:", error);
    }
  }
  return idsWithSolutions;
}

export async function getCombinedSolutionSections(): Promise<SolutionSection[]> {
  let dbProblems: Array<{
    id: string;
    contest_id: number;
    problem_index: string;
    name: string;
    rating: number | null;
    section: string;
  }> = [];
  let customByProblemId = new Map<string, SolutionContent>();

  try {
    const supabase = getSupabaseAdmin();
    const loadedProblems: typeof dbProblems = [];
    for (let start = 0; ; start += DB_PAGE_SIZE) {
      const { data, error } = await supabase
        .from("problems")
        .select("id, contest_id, problem_index, name, rating, section")
        .order("order_index", { ascending: true })
        .order("contest_id", { ascending: true })
        .order("problem_index", { ascending: true })
        .range(start, start + DB_PAGE_SIZE - 1);
      if (error) throw error;
      loadedProblems.push(...(data ?? []));
      if (!data || data.length < DB_PAGE_SIZE) break;
    }
    dbProblems = loadedProblems;
    customByProblemId = await readCustomSolutionsMap(supabase);
  } catch (error) {
    console.error("Falling back to static solution sections:", error);
    return solutionSections;
  }

  const sectionMap = new Map<string, SolutionProblem[]>();
  const handledKeys = new Set<string>();

  const pushProblem = (sectionName: string, problem: SolutionProblem) => {
    const list = sectionMap.get(sectionName) ?? [];
    list.push(problem);
    sectionMap.set(sectionName, list);
  };

  for (const row of dbProblems) {
    const key = solutionProblemKey(row.contest_id, row.problem_index);
    const customSolution = customByProblemId.get(row.id) ?? null;
    const builtinSolution = getBuiltinSolution(row.contest_id, row.problem_index);
    const chosen = customSolution ?? builtinSolution;
    if (!chosen) continue;

    handledKeys.add(key);
    pushProblem(row.section, {
      contestId: row.contest_id,
      index: row.problem_index,
      name: row.name,
      rating: row.rating,
      ...chosen,
      source: customSolution ? "custom" : "builtin",
    });
  }

  for (const section of solutionSections) {
    for (const problem of section.problems) {
      const key = solutionProblemKey(problem.contestId, problem.index);
      if (handledKeys.has(key)) continue;
      pushProblem(section.section, { ...problem, source: "builtin" });
    }
  }

  return [...sectionMap.entries()].map(([section, problems]) => ({
    section,
    problems,
  }));
}
