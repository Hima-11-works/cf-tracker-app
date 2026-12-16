import { NextRequest, NextResponse } from "next/server";
import { isAdminSessionValid } from "@/lib/admin-auth";
import { getSupabaseAdmin } from "@/lib/supabase";
import { getBuiltinSolution, readCustomSolutionsMap } from "@/lib/solutions";

export const dynamic = "force-dynamic";

function sendError(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

export async function GET(request: NextRequest) {
  if (!(await isAdminSessionValid())) return sendError("Sign in to manage the tracker.", 401);

  const contestId = Number(request.nextUrl.searchParams.get("contestId"));
  const index = (request.nextUrl.searchParams.get("index") ?? "").trim().toUpperCase();
  if (!Number.isSafeInteger(contestId) || contestId <= 0 || !/^[A-Z]+[0-9]*$/.test(index)) {
    return sendError("Provide a valid Codeforces contest ID and problem index.");
  }

  try {
    const supabase = getSupabaseAdmin();
    const { data: problem, error } = await supabase
      .from("problems")
      .select("id")
      .eq("contest_id", contestId)
      .eq("problem_index", index)
      .maybeSingle();
    if (error) throw error;

    if (problem) {
      const customMap = await readCustomSolutionsMap(supabase, [problem.id]);
      const custom = customMap.get(problem.id) ?? null;
      if (custom) {
        return NextResponse.json({ solution: custom, source: "custom" });
      }
    }

    const builtin = getBuiltinSolution(contestId, index);
    if (builtin) {
      return NextResponse.json({ solution: builtin, source: "builtin" });
    }

    return NextResponse.json({ solution: null, source: "none" });
  } catch (error) {
    console.error("Admin solution read failed:", error);
    return sendError(error instanceof Error ? error.message : "Could not load the problem solution.", 503);
  }
}
