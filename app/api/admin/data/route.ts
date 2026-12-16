import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { isAdminSessionValid } from "@/lib/admin-auth";
import { getSupabaseAdmin } from "@/lib/supabase";
import {
  parseSolutionInput,
  solutionProblemKey,
  type SolutionContent,
} from "@/lib/solution-types";
import { isMissingSolutionsTableError, solutionContentToRow } from "@/lib/solutions";

export const dynamic = "force-dynamic";

type ProblemInput = {
  contestId: number;
  index: string;
  name: string;
  rating: number | null;
  section: string;
  orderIndex: number | null;
  solution?: SolutionContent | null;
};
type ProblemKey = { contestId: number; index: string };
type SolutionUpdateInput = ProblemKey & { solution: SolutionContent | null };
const DB_PAGE_SIZE = 1000;
const MAX_ITEMS = 1000;

function sendError(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

function getErrorMessage(error: unknown, fallback: string) {
  if (error instanceof Error && error.message) return error.message;
  if (error && typeof error === "object" && "message" in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string" && message.trim()) return message;
  }
  return fallback;
}

function isMissingTableError(error: unknown, table: string) {
  if (!error || typeof error !== "object") return false;
  const err = error as { code?: string; message?: string; details?: string };
  const text = `${err.message ?? ""} ${err.details ?? ""}`.toLowerCase();
  if (err.code === "42P01" || err.code === "PGRST205") {
    return !text || text.includes(table) || text.includes("schema cache");
  }
  return text.includes(table) && (text.includes("does not exist") || text.includes("could not find"));
}

function parseProblem(value: unknown, position: number, requireOrder: boolean): ProblemInput | string {
  if (!value || typeof value !== "object") return "Problem " + (position + 1) + " is invalid.";
  const problem = value as Record<string, unknown>;
  const contestId = Number(problem.contestId);
  const index = typeof problem.index === "string" ? problem.index.trim().toUpperCase() : "";
  const name = typeof problem.name === "string" ? problem.name.trim() : "";
  const section = typeof problem.section === "string" ? problem.section.trim() : "";
  const rating = problem.rating === null || problem.rating === "" ? null : Number(problem.rating);
  const orderIndex = problem.orderIndex == null ? null : Number(problem.orderIndex);

  if (!Number.isSafeInteger(contestId) || contestId <= 0) return "Problem " + (position + 1) + " needs a positive contest ID.";
  if (!/^[A-Z]+[0-9]*$/.test(index)) return "Problem " + (position + 1) + " needs a Codeforces index such as A or B1.";
  if (!name || name.length > 180) return "Problem " + (position + 1) + " needs a name under 180 characters.";
  if (!section || section.length > 100) return "Problem " + (position + 1) + " needs a section name under 100 characters.";
  if (rating !== null && (!Number.isInteger(rating) || rating < 0 || rating > 5000)) return "Problem " + (position + 1) + " has an invalid rating.";
  if (requireOrder && (!Number.isSafeInteger(orderIndex) || orderIndex! < 0)) return "Problem " + (position + 1) + " has an invalid sheet position.";

  const solution = !requireOrder && problem.solution !== undefined
    ? parseSolutionInput(problem.solution, "Problem " + (position + 1))
    : null;
  if (typeof solution === "string") return solution;

  return { contestId, index, name, rating, section, orderIndex, solution };
}

function parseSolutionUpdate(value: unknown, position: number): SolutionUpdateInput | string {
  if (!value || typeof value !== "object") return "Solution update " + (position + 1) + " is invalid.";
  const item = value as Record<string, unknown>;
  const contestId = Number(item.contestId);
  const index = typeof item.index === "string" ? item.index.trim().toUpperCase() : "";
  if (!Number.isSafeInteger(contestId) || contestId <= 0 || !/^[A-Z]+[0-9]*$/.test(index)) {
    return "Solution update " + (position + 1) + " has an invalid Codeforces ID.";
  }
  const solution = parseSolutionInput(item.solution, `Solution ${contestId}${index}`);
  if (typeof solution === "string") return solution;
  return { contestId, index, solution };
}

async function readWhitelist(supabase: ReturnType<typeof getSupabaseAdmin>) {
  const rows: Array<{ codeforces_handle: string; is_iot_lab_member: boolean }> = [];
  for (let start = 0; ; start += DB_PAGE_SIZE) {
    const { data, error } = await supabase
      .from("whitelist")
      .select("codeforces_handle, is_iot_lab_member")
      .eq("is_active", true)
      .order("codeforces_handle", { ascending: true })
      .range(start, start + DB_PAGE_SIZE - 1);
    if (error) throw error;
    rows.push(...(data ?? []));
    if (!data || data.length < DB_PAGE_SIZE) break;
  }
  return rows;
}

async function readAllHandles(supabase: ReturnType<typeof getSupabaseAdmin>) {
  const rows: Array<{ id: string; codeforces_handle: string; is_active: boolean }> = [];
  for (let start = 0; ; start += DB_PAGE_SIZE) {
    const { data, error } = await supabase
      .from("whitelist")
      .select("id, codeforces_handle, is_active")
      .order("id", { ascending: true })
      .range(start, start + DB_PAGE_SIZE - 1);
    if (error) throw error;
    rows.push(...(data ?? []));
    if (!data || data.length < DB_PAGE_SIZE) break;
  }
  return rows;
}

export async function GET() {
  if (!(await isAdminSessionValid())) return sendError("Sign in to manage the tracker.", 401);

  try {
    const whitelist = await readWhitelist(getSupabaseAdmin());
    return NextResponse.json({
      whitelist: whitelist.map((row) => row.is_iot_lab_member ? "*" + row.codeforces_handle : row.codeforces_handle),
    });
  } catch (error) {
    console.error("Admin whitelist read failed:", error);
    return sendError(error instanceof Error ? error.message : "Could not read the whitelist.", 503);
  }
}

export async function PATCH(request: NextRequest) {
  if (!(await isAdminSessionValid())) return sendError("Sign in to manage the tracker.", 401);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return sendError("The submitted data could not be read.");
  }

  if (!body || typeof body !== "object") return sendError("Submit a whitelist and problem changes.");
  const payload = body as {
    whitelist?: unknown;
    problemUpdates?: unknown;
    newProblems?: unknown;
    removedProblems?: unknown;
    solutionUpdates?: unknown;
  };

  if (!Array.isArray(payload.whitelist) || !Array.isArray(payload.problemUpdates) ||
      !Array.isArray(payload.newProblems) || !Array.isArray(payload.removedProblems)) {
    return sendError("Submit a whitelist and valid problem changes.");
  }
  if (payload.solutionUpdates !== undefined && !Array.isArray(payload.solutionUpdates)) {
    return sendError("Submitted solution changes are invalid.");
  }
  const rawSolutionUpdates = payload.solutionUpdates ?? [];
  if (payload.whitelist.length > MAX_ITEMS || payload.problemUpdates.length > MAX_ITEMS ||
      payload.newProblems.length > MAX_ITEMS || payload.removedProblems.length > MAX_ITEMS ||
      rawSolutionUpdates.length > MAX_ITEMS) {
    return sendError("The submitted changes are larger than the supported limit.");
  }

  const handles = payload.whitelist.map((entry) => {
    const text = typeof entry === "string" ? entry.trim() : "";
    const marker = text.match(/^(?:[*\uFF0A]\s*)+/u)?.[0] ?? "";
    return { handle: text.slice(marker.length).trim(), isIotLabMember: marker.length > 0 };
  });
  const invalidHandleIndex = handles.findIndex(({ handle }) => !/^[A-Za-z0-9._-]{1,64}$/.test(handle));
  if (invalidHandleIndex !== -1) {
    return sendError("Whitelist line " + (invalidHandleIndex + 1) + " must contain a Codeforces handle using only letters, numbers, periods, hyphens, or underscores. Prefix IoT Lab members with * (for example, *handle_name).");
  }
  const uniqueHandles = [...new Map(handles.map((entry) => [entry.handle.toLowerCase(), entry])).values()];

  const problemUpdates: ProblemInput[] = [];
  for (const [position, value] of payload.problemUpdates.entries()) {
    const problem = parseProblem(value, position, true);
    if (typeof problem === "string") return sendError(problem);
    problemUpdates.push(problem);
  }
  const newProblems: ProblemInput[] = [];
  for (const [position, value] of payload.newProblems.entries()) {
    const problem = parseProblem(value, position, false);
    if (typeof problem === "string") return sendError(problem);
    newProblems.push({ ...problem, orderIndex: null });
  }

  const removedProblems: ProblemKey[] = [];
  for (const [position, value] of payload.removedProblems.entries()) {
    if (!value || typeof value !== "object") return sendError("Removed problem " + (position + 1) + " is invalid.");
    const item = value as Record<string, unknown>;
    const contestId = Number(item.contestId);
    const index = typeof item.index === "string" ? item.index.trim().toUpperCase() : "";
    if (!Number.isSafeInteger(contestId) || contestId <= 0 || !/^[A-Z]+[0-9]*$/.test(index)) {
      return sendError("Removed problem " + (position + 1) + " has an invalid Codeforces ID.");
    }
    removedProblems.push({ contestId, index });
  }

  const solutionUpdates: SolutionUpdateInput[] = [];
  for (const [position, value] of rawSolutionUpdates.entries()) {
    const parsed = parseSolutionUpdate(value, position);
    if (typeof parsed === "string") return sendError(parsed);
    solutionUpdates.push(parsed);
  }

  const keyOf = (problem: ProblemKey) => solutionProblemKey(problem.contestId, problem.index);
  const updateKeys = problemUpdates.map(keyOf);
  const newKeys = newProblems.map(keyOf);
  const removedKeys = removedProblems.map(keyOf);
  const solutionKeys = solutionUpdates.map(keyOf);
  if (new Set(updateKeys).size !== updateKeys.length ||
      new Set(newKeys).size !== newKeys.length ||
      new Set(removedKeys).size !== removedKeys.length ||
      new Set(solutionKeys).size !== solutionKeys.length) {
    return sendError("A problem can appear only once in each change list.");
  }
  if (new Set([...updateKeys, ...newKeys]).size !== updateKeys.length + newKeys.length) {
    return sendError("A problem cannot be both edited and newly added.");
  }
  if (removedKeys.some((key) => updateKeys.includes(key) || newKeys.includes(key) || solutionKeys.includes(key))) {
    return sendError("A problem cannot be changed and removed in the same save.");
  }
  if (solutionKeys.some((key) => newKeys.includes(key))) {
    return sendError("Attach solutions directly to newly added problems instead of solutionUpdates.");
  }

  const idempotencyKey = request.headers.get("Idempotency-Key")?.trim() ?? "";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(idempotencyKey)) {
    return sendError("A valid idempotency key is required to save changes.");
  }
  const requestHash = createHash("sha256").update(JSON.stringify(payload)).digest("hex");

  try {
    const supabase = getSupabaseAdmin();
    let idempotencyAvailable = true;
    let idempotencyReserved = false;

    async function releaseIdempotencyKey() {
      if (!idempotencyReserved) return;
      const { error } = await supabase
        .from("admin_idempotency_keys")
        .delete()
        .eq("idempotency_key", idempotencyKey);
      if (error) console.error("Could not release admin save key:", error);
      idempotencyReserved = false;
    }

    const { error: idempotencyProbeError } = await supabase
      .from("admin_idempotency_keys")
      .select("idempotency_key")
      .limit(1);
    if (idempotencyProbeError) {
      if (!isMissingTableError(idempotencyProbeError, "admin_idempotency_keys")) {
        throw idempotencyProbeError;
      }
      idempotencyAvailable = false;
      console.warn(
        "admin_idempotency_keys table is missing; saving admin changes without request deduplication. " +
        "Run supabase/migrations/20261105_admin_idempotency.sql to enable it.",
      );
    }

    if (idempotencyAvailable) {
      const { error: cleanupError } = await supabase
        .from("admin_idempotency_keys")
        .delete()
        .lt("created_at", new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString());
      if (cleanupError) throw cleanupError;

      let { error: reservationError } = await supabase
        .from("admin_idempotency_keys")
        .insert({ idempotency_key: idempotencyKey, request_hash: requestHash });
      if (reservationError?.code === "23505") {
        const { data: existingRequest, error: existingError } = await supabase
          .from("admin_idempotency_keys")
          .select("request_hash, response, created_at")
          .eq("idempotency_key", idempotencyKey)
          .maybeSingle();
        if (existingError) throw existingError;
        if (existingRequest && existingRequest.request_hash !== requestHash) {
          return sendError("This save key was already used for different changes. Retry the save to create a new key.", 409);
        }
        if (existingRequest?.response) {
          return NextResponse.json(existingRequest.response, { headers: { "Idempotency-Replayed": "true" } });
        }
        if (existingRequest && Date.now() - Date.parse(existingRequest.created_at) < 10 * 60 * 1000) {
          return sendError("This save is already processing. Wait briefly, then retry.", 409);
        }
        if (existingRequest) {
          const { error: staleDeleteError } = await supabase
            .from("admin_idempotency_keys")
            .delete()
            .eq("idempotency_key", idempotencyKey);
          if (staleDeleteError) throw staleDeleteError;
          const retry = await supabase.from("admin_idempotency_keys")
            .insert({ idempotency_key: idempotencyKey, request_hash: requestHash });
          reservationError = retry.error;
        }
      }
      if (reservationError) throw reservationError;
      idempotencyReserved = true;
    }

    const pendingSolutionsToSave = [
      ...newProblems
        .filter((problem): problem is ProblemInput & { solution: SolutionContent } => Boolean(problem.solution))
        .map((problem) => ({ contestId: problem.contestId, index: problem.index, solution: problem.solution })),
      ...solutionUpdates.filter((entry): entry is ProblemKey & { solution: SolutionContent } => entry.solution !== null),
    ];
    const pendingSolutionsToDelete = solutionUpdates.filter((entry) => entry.solution === null);

    if (pendingSolutionsToSave.length > 0 || pendingSolutionsToDelete.length > 0) {
      const { error: solutionsTableError } = await supabase
        .from("problem_solutions")
        .select("problem_id")
        .limit(1);
      if (solutionsTableError) {
        if (isMissingSolutionsTableError(solutionsTableError)) {
          await releaseIdempotencyKey();
          return sendError("The problem_solutions table is not set up in Supabase yet. Run the latest schema migration and retry.", 503);
        }
        throw solutionsTableError;
      }
    }

    for (const problem of newProblems) {
      const { data, error } = await supabase
        .from("problems")
        .select("contest_id")
        .eq("contest_id", problem.contestId)
        .eq("problem_index", problem.index)
        .maybeSingle();
      if (error) throw error;
      if (data) {
        await releaseIdempotencyKey();
        return sendError("Problem " + problem.contestId + problem.index + " is already on the sheet.");
      }
    }

    const existingHandles = await readAllHandles(supabase);
    const wantedHandles = new Map(uniqueHandles.map((entry) => [entry.handle.toLowerCase(), entry]));
    const existingHandleNames = new Map(existingHandles.map((row) => [row.codeforces_handle.toLowerCase(), row.codeforces_handle]));
    const handleIdsToDeactivate = existingHandles
      .filter((row) => row.is_active && !wantedHandles.has(row.codeforces_handle.toLowerCase()))
      .map((row) => row.id);
    for (let start = 0; start < handleIdsToDeactivate.length; start += 500) {
      const ids = handleIdsToDeactivate.slice(start, start + 500);
      const { error } = await supabase.from("whitelist").update({ is_active: false }).in("id", ids);
      if (error) throw error;
    }

    if (uniqueHandles.length > 0) {
      const { error } = await supabase.from("whitelist").upsert(
        uniqueHandles.map(({ handle, isIotLabMember }) => ({
          codeforces_handle: existingHandleNames.get(handle.toLowerCase()) ?? handle,
          is_active: true,
          is_iot_lab_member: isIotLabMember,
        })),
        { onConflict: "codeforces_handle" },
      );
      if (error) throw error;
    }

    for (const problem of removedProblems) {
      const { error } = await supabase
        .from("problems")
        .delete()
        .eq("contest_id", problem.contestId)
        .eq("problem_index", problem.index);
      if (error) throw error;
    }

    const writeRows = problemUpdates.map((problem) => ({
      contest_id: problem.contestId,
      problem_index: problem.index,
      name: problem.name,
      rating: problem.rating,
      section: problem.section,
      order_index: problem.orderIndex,
    }));

    if (newProblems.length > 0) {
      const { data: lastProblem, error: lastProblemError } = await supabase
        .from("problems")
        .select("order_index")
        .order("order_index", { ascending: false })
        .order("contest_id", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (lastProblemError) throw lastProblemError;
      let nextOrder = (lastProblem?.order_index ?? -1) + 1;
      writeRows.push(...newProblems.map((problem) => ({
        contest_id: problem.contestId,
        problem_index: problem.index,
        name: problem.name,
        rating: problem.rating,
        section: problem.section,
        order_index: nextOrder++,
      })));
    }

    if (writeRows.length > 0) {
      const { error } = await supabase.from("problems").upsert(writeRows, {
        onConflict: "contest_id,problem_index",
      });
      if (error) throw error;
    }

    if (pendingSolutionsToSave.length > 0 || pendingSolutionsToDelete.length > 0) {
      const targetContestIds = [...new Set([
        ...pendingSolutionsToSave.map((item) => item.contestId),
        ...pendingSolutionsToDelete.map((item) => item.contestId),
      ])];
      const problemIdByKey = new Map<string, string>();
      for (let start = 0; start < targetContestIds.length; start += 200) {
        const batch = targetContestIds.slice(start, start + 200);
        const { data: problemRows, error: lookupError } = await supabase
          .from("problems")
          .select("id, contest_id, problem_index")
          .in("contest_id", batch);
        if (lookupError) throw lookupError;
        for (const row of problemRows ?? []) {
          problemIdByKey.set(solutionProblemKey(row.contest_id, row.problem_index), row.id);
        }
      }

      const missingTarget = [...pendingSolutionsToSave, ...pendingSolutionsToDelete]
        .find((item) => !problemIdByKey.has(keyOf(item)));
      if (missingTarget) {
        await releaseIdempotencyKey();
        return sendError(`Problem ${missingTarget.contestId}${missingTarget.index} is not on the sheet.`);
      }

      if (pendingSolutionsToDelete.length > 0) {
        const deleteIds = pendingSolutionsToDelete
          .map((item) => problemIdByKey.get(keyOf(item)))
          .filter((id): id is string => Boolean(id));
        for (let start = 0; start < deleteIds.length; start += 200) {
          const batch = deleteIds.slice(start, start + 200);
          const { error: deleteError } = await supabase
            .from("problem_solutions")
            .delete()
            .in("problem_id", batch);
          if (deleteError) throw deleteError;
        }
      }

      if (pendingSolutionsToSave.length > 0) {
        const solutionRows = pendingSolutionsToSave.map((item) =>
          solutionContentToRow(problemIdByKey.get(keyOf(item))!, item.solution),
        );
        for (let start = 0; start < solutionRows.length; start += 100) {
          const batch = solutionRows.slice(start, start + 100);
          const { error: solutionError } = await supabase
            .from("problem_solutions")
            .upsert(batch, { onConflict: "problem_id" });
          if (solutionError) throw solutionError;
        }
      }
    }

    const [{ count: problemCount, error: countError }] = await Promise.all([
      supabase.from("problems").select("id", { count: "exact", head: true }),
    ]);
    if (countError) throw countError;

    const result = {
      saved: true,
      whitelistCount: uniqueHandles.length,
      problemCount: problemCount ?? 0,
    };
    if (idempotencyReserved) {
      const { error: completeError } = await supabase
        .from("admin_idempotency_keys")
        .update({ response: result })
        .eq("idempotency_key", idempotencyKey);
      if (completeError) throw completeError;
    }
    revalidatePath("/solutions");
    return NextResponse.json(result);
  } catch (error) {
    try {
      await getSupabaseAdmin().from("admin_idempotency_keys").delete().eq("idempotency_key", idempotencyKey);
    } catch (cleanupError) {
      console.error("Could not release admin save key:", cleanupError);
    }
    console.error("Admin data save failed:", error);
    return sendError(getErrorMessage(error, "Could not save tracker data."), 503);
  }
}
