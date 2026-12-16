"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Check, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, FileCode2, LockKeyhole, LogIn, LogOut, Plus, RefreshCw, Save, Search, Trash2, Undo2, X } from "lucide-react";
import { fetchDeduped } from "@/lib/client-fetch";
import { BUILTIN_SOLUTION_SECTIONS, solutionProblemKey, type SolutionContent } from "@/lib/solution-types";
import {
  SolutionEditorDialog,
  SolutionEditorFields,
  draftToSolutionContent,
  emptySolutionDraft,
  hasDraftSolutionContent,
  solutionContentToDraft,
  type SolutionDraft,
} from "./solution-editor";

type Problem = {
  contestId: string;
  index: string;
  name: string;
  rating: string;
  section: string;
  orderIndex: number | null;
  solution?: SolutionContent | null;
  hasCustomSolution?: boolean;
  hasBuiltinSolution?: boolean;
  builtinSolution?: SolutionContent | null;
};
type AdminProblemApiRow = {
  contestId: number;
  index: string;
  name: string;
  rating: number | null;
  section: string;
  orderIndex: number;
  solution?: SolutionContent | null;
  hasCustomSolution?: boolean;
  hasBuiltinSolution?: boolean;
  builtinSolution?: SolutionContent | null;
};
type SolutionEditorTarget = {
  contestId: string;
  index: string;
  name: string;
  isPending: boolean;
  sourceLabel: string;
  initialDraft: SolutionDraft;
  loading: boolean;
};
type AdminData = { whitelist: string[] };
type NewProblemDraft = { url: string; section: string };
const blankProblem: NewProblemDraft = { url: "", section: "Probation Sheet" };

async function readJson(response: Response) {
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || "The request could not be completed.");
  return body;
}

function AdminSessionSkeleton() {
  return (
    <div className="admin-session-skeleton" role="status" aria-busy="true">
      <span className="sr-only">Checking admin session…</span>
      <Card className="login-panel admin-session-card" aria-hidden="true">
        <CardHeader className="login-panel-header">
          <Skeleton className="size-10" />
          <Skeleton className="h-6 w-36" />
          <Skeleton className="h-4 w-64 max-w-full" />
        </CardHeader>
        <CardContent className="login-panel-content">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-4 w-52 max-w-full" />
        </CardContent>
      </Card>
    </div>
  );
}

function AdminDataSkeleton() {
  return (
    <div className="admin-data-skeleton" role="status" aria-busy="true">
      <span className="sr-only">Loading the saved whitelist and probation sheet…</span>
      <div className="admin-toolbar admin-loading-toolbar" aria-hidden="true">
        <div className="admin-toolbar-copy">
          <div className="admin-toolbar-state">
            <Skeleton className="h-6 w-20" />
            <Skeleton className="h-4 w-32" />
          </div>
          <Skeleton className="h-3 w-64 max-w-full" />
        </div>
        <div className="admin-toolbar-actions">
          <Skeleton className="h-8 w-20" />
          <Skeleton className="h-8 w-28" />
        </div>
      </div>

      <div className="admin-grid" aria-hidden="true">
        <Card className="admin-section whitelist-section">
          <CardHeader>
            <div className="admin-card-heading">
              <Skeleton className="h-5 w-24" />
              <Skeleton className="h-3 w-48 max-w-full" />
            </div>
            <Skeleton className="h-6 w-20" />
          </CardHeader>
          <CardContent className="admin-card-content">
            <Skeleton className="h-3 w-36" />
            <Skeleton className="h-80 w-full" />
            <Skeleton className="h-3 w-52 max-w-full" />
          </CardContent>
        </Card>

        <Card className="admin-section probation-section">
          <CardHeader>
            <div className="admin-card-heading">
              <Skeleton className="h-5 w-40" />
              <Skeleton className="h-3 w-56 max-w-full" />
            </div>
            <Skeleton className="h-6 w-20" />
          </CardHeader>
          <CardContent className="admin-card-content">
            <div className="admin-add-panel admin-add-panel-top">
              <Skeleton className="h-4 w-28" />
              <div className="admin-add-grid">
                <Skeleton className="h-8 w-full" />
                <Skeleton className="h-8 w-full" />
                <Skeleton className="h-8 w-28" />
              </div>
            </div>
            <Skeleton className="h-8 w-full" />
            <div className="admin-problems">
              {Array.from({ length: 10 }, (_, index) => (
                <div className="admin-problem admin-loading-problem" key={index}>
                  <div className="admin-loading-problem-name">
                    <Skeleton className="h-4 w-16" />
                    <Skeleton className="h-3 w-32 max-w-full" />
                  </div>
                  <Skeleton className="h-8 w-full" />
                  <Skeleton className="h-8 w-8" />
                </div>
              ))}
            </div>
            <div className="admin-pagination">
              <Skeleton className="h-8 w-20" />
              <Skeleton className="h-4 w-20" />
              <Skeleton className="h-8 w-20" />
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export function AdminPanel() {
  const router = useRouter();
  const [checkingSession, setCheckingSession] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [hasLoadedAdminData, setHasLoadedAdminData] = useState(false);
  const [password, setPassword] = useState("");
  const [whitelistText, setWhitelistText] = useState("");
  const [problems, setProblems] = useState<Problem[]>([]);
  const [problemCount, setProblemCount] = useState(0);
  const [problemPage, setProblemPage] = useState(1);
  const [loadingProblems, setLoadingProblems] = useState(false);
  const [problemEdits, setProblemEdits] = useState<Record<string, Problem>>({});
  const [solutionEdits, setSolutionEdits] = useState<Record<string, SolutionContent | null>>({});
  const [newProblems, setNewProblems] = useState<Problem[]>([]);
  const [removedProblems, setRemovedProblems] = useState<Array<{ contestId: number; index: string }>>([]);
  const [draft, setDraft] = useState<NewProblemDraft>(blankProblem);
  const [draftSolution, setDraftSolution] = useState<SolutionDraft>(emptySolutionDraft);
  const [showAddSolution, setShowAddSolution] = useState(false);
  const [editingSolutionTarget, setEditingSolutionTarget] = useState<SolutionEditorTarget | null>(null);
  const [problemQuery, setProblemQuery] = useState("");
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [busy, setBusy] = useState(false);
  const [lookingUpProblem, setLookingUpProblem] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [undoToast, setUndoToast] = useState<{ message: string; undo: () => void } | null>(null);
  const undoToastTimer = useRef<number | null>(null);
  const saveIdempotencyKey = useRef<string | null>(null);
  const savePayloadSignature = useRef<string | null>(null);
  const actionInFlight = useRef(false);
  const problemLookupInFlight = useRef(false);
  const problemPageRequest = useRef(0);
  const loadedProblemQuery = useRef("");
  const loadedProblemPage = useRef(1);
  const pageSize = 10;
  const totalProblemPages = Math.max(1, Math.ceil(problemCount / pageSize));

  const loadProblemPage = useCallback(async (page: number, query: string) => {
    const requestId = ++problemPageRequest.current;
    setLoadingProblems(true);
    setError("");
    const params = new URLSearchParams({ page: String(page) });
    if (query.trim()) params.set("q", query.trim());
    try {
      const response = await fetchDeduped("/api/admin/problems?" + params.toString(), { cache: "no-store" });
      const data = await readJson(response);
      if (requestId !== problemPageRequest.current) return;
      setProblems((data.problems ?? []).map((problem: AdminProblemApiRow) => ({
        contestId: String(problem.contestId),
        index: problem.index,
        name: problem.name,
        rating: problem.rating == null ? "" : String(problem.rating),
        section: problem.section,
        orderIndex: problem.orderIndex,
        solution: problem.solution ?? null,
        hasCustomSolution: Boolean(problem.hasCustomSolution),
        hasBuiltinSolution: Boolean(problem.hasBuiltinSolution),
        builtinSolution: problem.builtinSolution ?? null,
      })));
      setProblemCount(data.problemCount ?? 0);
      setProblemPage(data.page ?? page);
      loadedProblemQuery.current = query;
      loadedProblemPage.current = page;
    } catch (caught) {
      if (requestId === problemPageRequest.current) {
        setError(caught instanceof Error ? caught.message : "Could not load this problem page.");
      }
    } finally {
      if (requestId === problemPageRequest.current) setLoadingProblems(false);
    }
  }, []);

  const loadAdminData = useCallback(async () => {
    problemPageRequest.current += 1;
    setLoadingProblems(false);
    const [whitelistResponse, problemsResponse] = await Promise.all([
      fetchDeduped("/api/admin/data", { cache: "no-store" }),
      fetchDeduped("/api/admin/problems?page=1", { cache: "no-store" }),
    ]);
    const [whitelistData, problemsData] = await Promise.all([
      readJson(whitelistResponse) as Promise<AdminData>,
      readJson(problemsResponse),
    ]);
    setWhitelistText(whitelistData.whitelist.join("\n"));
    setProblems((problemsData.problems ?? []).map((problem: AdminProblemApiRow) => ({
      contestId: String(problem.contestId),
      index: problem.index,
      name: problem.name,
      rating: problem.rating == null ? "" : String(problem.rating),
      section: problem.section,
      orderIndex: problem.orderIndex,
      solution: problem.solution ?? null,
      hasCustomSolution: Boolean(problem.hasCustomSolution),
      hasBuiltinSolution: Boolean(problem.hasBuiltinSolution),
      builtinSolution: problem.builtinSolution ?? null,
    })));
    setProblemCount(problemsData.problemCount ?? 0);
    setProblemPage(1);
    setProblemQuery("");
    loadedProblemQuery.current = "";
    loadedProblemPage.current = 1;
    setProblemEdits({});
    setSolutionEdits({});
    setNewProblems([]);
    setRemovedProblems([]);
    setEditingSolutionTarget(null);
    setHasUnsavedChanges(false);
    dismissUndoToast();
    setHasLoadedAdminData(true);
  }, []);

  useEffect(() => {
    let active = true;
    fetchDeduped("/api/admin/session", { cache: "no-store" })
      .then(readJson)
      .then(async (result) => {
        if (!active) return;
        setIsAdmin(Boolean(result.isAdmin));
        if (result.isAdmin) await loadAdminData();
      })
      .catch((caught) => {
        if (active) setError(caught instanceof Error ? caught.message : "Could not check the admin session.");
      })
      .finally(() => { if (active) setCheckingSession(false); });
    return () => { active = false; };
  }, [loadAdminData]);

  useEffect(() => {
    if (!hasLoadedAdminData ||
        (problemQuery === loadedProblemQuery.current && problemPage === loadedProblemPage.current)) return;
    const timer = window.setTimeout(() => {
      void loadProblemPage(problemPage, problemQuery);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [hasLoadedAdminData, loadProblemPage, problemPage, problemQuery]);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (actionInFlight.current) return;
    actionInFlight.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await readJson(await fetch("/api/admin/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      }));
      setPassword("");
      setIsAdmin(true);
      await loadAdminData();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not sign in.");
    } finally {
      actionInFlight.current = false;
      setBusy(false);
    }
  }

  // Asks the server to re-check each whitelisted handle, one at a time, so every request stays within
  // Codeforces' rate limit and the time limit on the server.
  async function refreshAllSolved() {
    if (actionInFlight.current || problemLookupInFlight.current) return;
    actionInFlight.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    const failed: string[] = [];
    try {
      const data = (await readJson(await fetch("/api/admin/data", { cache: "no-store" }))) as AdminData;
      const handles = data.whitelist.map((entry) => entry.replace(/^\*/, ""));
      for (let index = 0; index < handles.length; index += 1) {
        const handle = handles[index];
        setNotice("Refreshing " + (index + 1) + " of " + handles.length + ": " + handle + "…");
        try {
          await readJson(await fetch("/api/admin/progress/refresh", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ handle }),
          }));
        } catch {
          failed.push(handle);
        }
      }
      if (failed.length === 0) {
        setNotice("Updated solved counts for " + handles.length + " " + (handles.length === 1 ? "handle" : "handles") + ".");
      } else {
        setNotice("Updated " + (handles.length - failed.length) + " of " + handles.length + " handles.");
        setError("Could not update: " + failed.join(", ") + ". Try again later.");
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not refresh solved counts.");
    } finally {
      actionInFlight.current = false;
      setBusy(false);
    }
  }

  async function signOut() {
    if (actionInFlight.current || problemLookupInFlight.current) return;
    actionInFlight.current = true;
    setBusy(true);
    setError("");
    try {
      await readJson(await fetch("/api/admin/session", { method: "DELETE" }));
      setIsAdmin(false);
      setHasLoadedAdminData(false);
      setHasUnsavedChanges(false);
      setNotice("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not sign out. Try again.");
    } finally {
      actionInFlight.current = false;
      setBusy(false);
    }
  }

  async function retryLoadAdminData() {
    if (actionInFlight.current) return;
    actionInFlight.current = true;
    setBusy(true);
    setError("");
    try {
      await loadAdminData();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not load tracker data.");
    } finally {
      actionInFlight.current = false;
      setBusy(false);
    }
  }

  function problemKey(problem: { contestId: string | number; index: string }) {
    return solutionProblemKey(problem.contestId, problem.index);
  }

  function showUndoToast(message: string, undo: () => void) {
    if (undoToastTimer.current !== null) window.clearTimeout(undoToastTimer.current);
    setUndoToast({ message, undo });
    undoToastTimer.current = window.setTimeout(() => {
      setUndoToast(null);
      undoToastTimer.current = null;
    }, 7000);
  }

  function dismissUndoToast() {
    if (undoToastTimer.current !== null) window.clearTimeout(undoToastTimer.current);
    undoToastTimer.current = null;
    setUndoToast(null);
  }

  function removePendingProblem(problem: Problem) {
    const key = problemKey(problem);
    const index = newProblems.findIndex((entry) => problemKey(entry) === key);
    setNewProblems((current) => current.filter((entry) => problemKey(entry) !== key));
    setHasUnsavedChanges(true);
    showUndoToast("Pending addition removed.", () => {
      setNewProblems((current) => {
        const next = [...current];
        next.splice(Math.min(index, next.length), 0, problem);
        return next;
      });
      setHasUnsavedChanges(true);
    });
  }

  function editProblem(problem: Problem, value: string) {
    const key = problemKey(problem);
    setProblemEdits((current) => ({
      ...current,
      [key]: { ...problem, section: value },
    }));
    setHasUnsavedChanges(true);
    setError("");
    setNotice("");
  }

  function removeProblem(problem: Problem) {
    const key = problemKey(problem);
    const previousEdit = problemEdits[key];
    const hasPreviousSolutionEdit = Object.prototype.hasOwnProperty.call(solutionEdits, key);
    const previousSolutionEdit = solutionEdits[key];
    setProblems((current) => current.filter((entry) => problemKey(entry) !== key));
    setProblemEdits((current) => {
      const next = { ...current };
      delete next[key];
      return next;
    });
    setSolutionEdits((current) => {
      if (!Object.prototype.hasOwnProperty.call(current, key)) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
    setRemovedProblems((current) => current.some((entry) => problemKey(entry) === key)
      ? current
      : [...current, { contestId: Number(problem.contestId), index: problem.index }]);
    setHasUnsavedChanges(true);
    setError("");
    setNotice("");
    showUndoToast("Problem removal staged.", () => {
      setProblems((current) => [...current, problem].sort((a, b) => (a.orderIndex ?? 0) - (b.orderIndex ?? 0)));
      setProblemEdits((current) => {
        const next = { ...current };
        if (previousEdit) next[key] = previousEdit;
        return next;
      });
      if (hasPreviousSolutionEdit) {
        setSolutionEdits((current) => ({ ...current, [key]: previousSolutionEdit ?? null }));
      }
      setRemovedProblems((current) => current.filter((entry) => problemKey(entry) !== key));
      setHasUnsavedChanges(true);
    });
  }

  function openSolutionEditor(problem: Problem, isPending: boolean) {
    const key = problemKey(problem);
    if (isPending) {
      setEditingSolutionTarget({
        contestId: problem.contestId,
        index: problem.index,
        name: problem.name,
        isPending: true,
        sourceLabel: problem.solution ? "Attached solution" : "No solution",
        initialDraft: solutionContentToDraft(problem.solution),
        loading: false,
      });
      return;
    }

    const hasStagedEdit = Object.prototype.hasOwnProperty.call(solutionEdits, key);
    if (hasStagedEdit) {
      const staged = solutionEdits[key];
      setEditingSolutionTarget({
        contestId: problem.contestId,
        index: problem.index,
        name: problem.name,
        isPending: false,
        sourceLabel: staged ? "Staged solution" : "Cleared (unsaved)",
        initialDraft: solutionContentToDraft(staged),
        loading: false,
      });
      return;
    }

    if (problem.solution) {
      setEditingSolutionTarget({
        contestId: problem.contestId,
        index: problem.index,
        name: problem.name,
        isPending: false,
        sourceLabel: "Custom solution",
        initialDraft: solutionContentToDraft(problem.solution),
        loading: false,
      });
      return;
    }

    if (problem.builtinSolution) {
      setEditingSolutionTarget({
        contestId: problem.contestId,
        index: problem.index,
        name: problem.name,
        isPending: false,
        sourceLabel: "Built-in solution",
        initialDraft: solutionContentToDraft(problem.builtinSolution),
        loading: false,
      });
      return;
    }

    if (problem.hasBuiltinSolution) {
      setEditingSolutionTarget({
        contestId: problem.contestId,
        index: problem.index,
        name: problem.name,
        isPending: false,
        sourceLabel: "Built-in solution",
        initialDraft: emptySolutionDraft(),
        loading: true,
      });
      void fetch(`/api/admin/solutions?contestId=${encodeURIComponent(problem.contestId)}&index=${encodeURIComponent(problem.index)}`, { cache: "no-store" })
        .then(readJson)
        .then((result: { solution?: SolutionContent | null }) => {
          setEditingSolutionTarget((current) =>
            current && current.contestId === problem.contestId && current.index === problem.index
              ? {
                  ...current,
                  initialDraft: solutionContentToDraft(result.solution ?? null),
                  loading: false,
                }
              : current,
          );
        })
        .catch(() => {
          setEditingSolutionTarget((current) =>
            current && current.contestId === problem.contestId && current.index === problem.index
              ? { ...current, loading: false }
              : current,
          );
        });
      return;
    }

    setEditingSolutionTarget({
      contestId: problem.contestId,
      index: problem.index,
      name: problem.name,
      isPending: false,
      sourceLabel: "No solution",
      initialDraft: emptySolutionDraft(),
      loading: false,
    });
  }

  function applyEditedSolution(solution: SolutionContent | null) {
    if (!editingSolutionTarget) return;
    const key = problemKey(editingSolutionTarget);
    if (editingSolutionTarget.isPending) {
      setNewProblems((current) =>
        current.map((entry) => (problemKey(entry) === key ? { ...entry, solution } : entry)),
      );
    } else {
      setSolutionEdits((current) => ({ ...current, [key]: solution }));
    }
    setHasUnsavedChanges(true);
    setError("");
    setNotice("");
    setEditingSolutionTarget(null);
  }

  function clearEditedSolution() {
    if (!editingSolutionTarget) return;
    const key = problemKey(editingSolutionTarget);
    if (editingSolutionTarget.isPending) {
      setNewProblems((current) =>
        current.map((entry) => (problemKey(entry) === key ? { ...entry, solution: null } : entry)),
      );
    } else {
      setSolutionEdits((current) => ({ ...current, [key]: null }));
    }
    setHasUnsavedChanges(true);
    setError("");
    setNotice("");
    setEditingSolutionTarget(null);
  }

  async function addProblem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (problemLookupInFlight.current || actionInFlight.current) return;
    if (!draft.url.trim()) {
      setError("Paste a Codeforces problem link first.");
      return;
    }
    const parsedSolution = draftToSolutionContent(draftSolution, "New problem");
    if (typeof parsedSolution === "string") {
      setError(parsedSolution);
      return;
    }
    problemLookupInFlight.current = true;
    setError("");
    setNotice("");
    setLookingUpProblem(true);
    try {
      const result = await readJson(await fetch("/api/admin/problem-lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: draft.url }),
      })) as { contestId: number; index: string; name: string; rating: number | null };
      const newKey = String(result.contestId) + ":" + result.index.toUpperCase();
      const alreadyLoaded = problems.some((problem) => problemKey(problem) === newKey) ||
        Object.values(problemEdits).some((problem) => problemKey(problem) === newKey) ||
        newProblems.some((problem) => problemKey(problem) === newKey);
      if (alreadyLoaded) throw new Error("That problem is already on the sheet.");
      setNewProblems((current) => [...current, {
        contestId: String(result.contestId),
        index: result.index,
        name: result.name,
        rating: result.rating == null ? "" : String(result.rating),
        section: draft.section.trim() || "Probation Sheet",
        orderIndex: null,
        solution: parsedSolution,
      }]);
      setHasUnsavedChanges(true);
      setDraft(blankProblem);
      setDraftSolution(emptySolutionDraft());
      setShowAddSolution(false);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not look up that Codeforces problem.");
    } finally {
      problemLookupInFlight.current = false;
      setLookingUpProblem(false);
    }
  }

  async function save() {
    if (!hasUnsavedChanges || actionInFlight.current || problemLookupInFlight.current) return;
    actionInFlight.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    const whitelist = whitelistText.split(/\r?\n/).map((entry) => entry.trim()).filter(Boolean);
    const payload = {
      whitelist,
      problemUpdates: Object.values(problemEdits).map((problem) => ({
        contestId: Number(problem.contestId),
        index: problem.index,
        name: problem.name,
        rating: problem.rating.trim() ? Number(problem.rating) : null,
        section: problem.section,
        orderIndex: problem.orderIndex,
      })),
      newProblems: newProblems.map((problem) => ({
        contestId: Number(problem.contestId),
        index: problem.index,
        name: problem.name,
        rating: problem.rating.trim() ? Number(problem.rating) : null,
        section: problem.section,
        solution: problem.solution ?? null,
      })),
      removedProblems,
      solutionUpdates: Object.entries(solutionEdits).map(([key, solution]) => {
        const [contestIdStr, index] = key.split(":");
        return {
          contestId: Number(contestIdStr),
          index,
          solution,
        };
      }),
    };

    try {
      setNotice("Saving changes…");
      const payloadSignature = JSON.stringify(payload);
      if (!saveIdempotencyKey.current || savePayloadSignature.current !== payloadSignature) {
        saveIdempotencyKey.current = crypto.randomUUID();
        savePayloadSignature.current = payloadSignature;
      }
      const idempotencyKey = saveIdempotencyKey.current;
      const result = await readJson(await fetch("/api/admin/data", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", "Idempotency-Key": idempotencyKey },
        body: JSON.stringify(payload),
      }));
      setNotice("Saved. Refreshing the editor…");
      await loadAdminData();
      router.refresh();
      saveIdempotencyKey.current = null;
      savePayloadSignature.current = null;
      setNotice("Saved " + result.whitelistCount + " handles and " + result.problemCount + " problems.");
    } catch (caught) {
      setHasUnsavedChanges(true);
      setNotice("");
      setError(caught instanceof Error ? caught.message : "Could not save tracker data.");
    } finally {
      actionInFlight.current = false;
      setBusy(false);
    }
  }

  const saveRef = useRef(save);
  saveRef.current = save;

  useEffect(() => () => {
    if (undoToastTimer.current !== null) window.clearTimeout(undoToastTimer.current);
  }, []);

  useEffect(() => {
    function onSaveShortcut(event: globalThis.KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s" && isAdmin && hasUnsavedChanges) {
        event.preventDefault();
        if (!busy && !lookingUpProblem) void saveRef.current();
      }
    }
    window.addEventListener("keydown", onSaveShortcut);
    return () => window.removeEventListener("keydown", onSaveShortcut);
  }, [isAdmin, hasUnsavedChanges, busy, lookingUpProblem]);

  useEffect(() => {
    if (!isAdmin || !hasLoadedAdminData) return;
    const focus = new URLSearchParams(window.location.search).get("focus");
    const targetId = focus === "problems" ? "admin-problem-search" : focus === "whitelist" ? "whitelist-handles" : null;
    if (!targetId) return;
    const timer = window.setTimeout(() => document.getElementById(targetId)?.focus(), 0);
    return () => window.clearTimeout(timer);
  }, [isAdmin, hasLoadedAdminData]);

  const whitelistCount = whitelistText.split(/\r?\n/).filter((entry) => entry.trim()).length;
  const visibleProblems = problems
    .map((problem) => ({ problem: problemEdits[problemKey(problem)] ?? problem }))
    .filter(({ problem }) => !removedProblems.some((removed) => problemKey(removed) === problemKey(problem)));
  const currentSearch = problemQuery.trim();
  const sectionSuggestions = [...new Set([
    ...BUILTIN_SOLUTION_SECTIONS,
    "Probation Sheet",
    ...problems.map((problem) => problem.section),
    ...newProblems.map((problem) => problem.section),
  ])].filter(Boolean);
  const draftHasSolution = hasDraftSolutionContent(draftSolution);

  if (checkingSession) {
    return <AdminSessionSkeleton />;
  }

  if (isAdmin && !hasLoadedAdminData && !error) {
    return <AdminDataSkeleton />;
  }

  if (isAdmin && !hasLoadedAdminData && error) {
    return (
      <Card className="login-panel" aria-live="polite">
        <CardHeader>
          <CardTitle><h2>Tracker data didn&apos;t load</h2></CardTitle>
          <CardDescription>Retry the request or sign out and try again.</CardDescription>
        </CardHeader>
        <CardContent className="login-panel-content">
          <Alert variant="destructive" className="form-error"><AlertDescription>{error}</AlertDescription></Alert>
          <div className="toolbar-controls">
            <Button type="button" onClick={() => void retryLoadAdminData()} disabled={busy}>{busy ? "Loading..." : "Retry loading"}</Button>
            <Button variant="outline" size="icon" type="button" onClick={() => void signOut()} disabled={busy} aria-label="Sign out" title="Sign out"><LogOut aria-hidden="true" /></Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      {!isAdmin ? (
        <Card className="login-panel">
          <CardHeader className="login-panel-header">
            <span className="admin-login-icon" aria-hidden="true"><LockKeyhole /></span>
            <CardTitle><h2>Admin sign in</h2></CardTitle>
            <CardDescription>Manage the Codeforces whitelist and probation sheet.</CardDescription>
          </CardHeader>
          <CardContent className="login-panel-content">
            {error ? <Alert variant="destructive" className="form-error"><AlertDescription>{error}</AlertDescription></Alert> : null}
            <form className="login-form" onSubmit={signIn}>
              <div className="field password-input">
                <Label htmlFor="admin-password">Admin password</Label>
                <Input id="admin-password" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
              </div>
              <Button size="lg" type="submit" disabled={busy}>
                <LogIn data-icon="inline-start" aria-hidden="true" />{busy ? "Signing in..." : "Sign in"}
              </Button>
            </form>
            <p className="small muted setup-note">Use the admin password configured for this deployment.</p>
          </CardContent>
        </Card>
      ) : (
        <section className="admin-workspace" aria-label="Tracker administration">
          <div className="admin-toolbar">
            <div className="admin-toolbar-copy">
              <div className="admin-toolbar-state">
                <Badge variant="secondary" className="admin-status"><span className="admin-status-dot" aria-hidden="true" />Signed in</Badge>
                {hasUnsavedChanges ? (
                  <Badge variant="outline" className="admin-dirty-state">Unsaved changes</Badge>
                ) : (
                  <span className="admin-saved-state"><Check aria-hidden="true" />All changes saved</span>
                )}
              </div>
              <p className="admin-save-note">Removing a problem also removes its saved results. Removing a handle only hides it and keeps its progress.</p>
            </div>
            <div className="admin-toolbar-actions">
              <Button variant="outline" type="button" onClick={() => void refreshAllSolved()} disabled={busy || lookingUpProblem}>
                <RefreshCw data-icon="inline-start" aria-hidden="true" className={busy ? "animate-spin" : undefined} />Refresh solved counts
              </Button>
              <Button variant="outline" size="icon" type="button" onClick={() => void signOut()} disabled={busy || lookingUpProblem} aria-label="Sign out" title="Sign out">
                <LogOut aria-hidden="true" />
              </Button>
              <Button id="admin-save-button" size="icon" type="button" onClick={() => void save()} disabled={busy || lookingUpProblem || !hasUnsavedChanges} aria-label={busy ? "Saving changes" : "Save changes"} aria-busy={busy} title="Save changes (Ctrl/⌘ S)">
                <Save aria-hidden="true" />
              </Button>
            </div>
          </div>

          {error ? <Alert variant="destructive" className="form-error"><AlertDescription>{error}</AlertDescription></Alert> : null}
          {notice ? <Alert role="status" className="form-success"><AlertDescription>{notice}</AlertDescription></Alert> : null}

          <div className="admin-grid">
            <Card className="admin-section whitelist-section">
              <CardHeader>
                <div className="admin-card-heading">
                  <CardTitle><h2>Whitelist</h2></CardTitle>
                  <CardDescription>One handle per line. Prefix IoT Lab members with an asterisk (*).</CardDescription>
                </div>
                <Badge variant="secondary" className="admin-count-badge">{whitelistCount} {whitelistCount === 1 ? "handle" : "handles"}</Badge>
              </CardHeader>
              <CardContent className="admin-card-content">
                <div className="field">
                  <Label htmlFor="whitelist-handles">Codeforces handles</Label>
                  <Textarea
                    id="whitelist-handles"
                    className="whitelist-textarea"
                    aria-describedby="whitelist-help"
                    value={whitelistText}
                    onChange={(event) => { setWhitelistText(event.target.value); setHasUnsavedChanges(true); setError(""); setNotice(""); }}
                    placeholder={"handle_one\n*iot_lab_member"}
                    disabled={busy}
                    spellCheck={false}
                  />
                </div>
                <p id="whitelist-help" className="small muted admin-hint">The asterisk marks IoT Lab membership; it is not part of the Codeforces handle.</p>
              </CardContent>
            </Card>

            <Card className="admin-section probation-section">
              <CardHeader>
                <div className="admin-card-heading">
                  <CardTitle><h2>Probation sheet</h2></CardTitle>
                  <CardDescription>Paste a Codeforces problem link to add it. Edit its section inline.</CardDescription>
                </div>
                <Badge variant="secondary" className="admin-count-badge">
                  {problemQuery.trim() ? problemCount + " matches" : problemCount + " problems"}
                </Badge>
              </CardHeader>
              <CardContent className="admin-card-content">
                <div className="admin-add-panel admin-add-panel-top">
                  <div className="admin-add-heading">
                    <h3>Add a problem</h3>
                    <p>Problem name and rating fill in automatically.</p>
                  </div>
                  <datalist id="admin-section-suggestions">
                    {sectionSuggestions.map((sectionName) => (
                      <option value={sectionName} key={sectionName} />
                    ))}
                  </datalist>
                  <form className="admin-add-form" onSubmit={addProblem} aria-label="Add a problem">
                    <div className="admin-add-grid">
                      <div className="field problem-url-field">
                        <Label htmlFor="new-problem-url">Codeforces problem link</Label>
                        <Input id="new-problem-url" className="admin-problem-input problem-url-input" inputMode="url" autoComplete="off" autoCapitalize="off" spellCheck={false} value={draft.url} onChange={(event) => setDraft((current) => ({ ...current, url: event.target.value }))} placeholder="https://codeforces.com/contest/1915/problem/A" disabled={busy || lookingUpProblem} required />
                      </div>
                      <div className="field section-field">
                        <Label htmlFor="new-problem-section">Section</Label>
                        <Input id="new-problem-section" list="admin-section-suggestions" className="admin-problem-input section-input" value={draft.section} onChange={(event) => setDraft((current) => ({ ...current, section: event.target.value }))} placeholder="Section" disabled={busy || lookingUpProblem} />
                      </div>
                      <Button type="submit" disabled={busy || lookingUpProblem}>
                        <Plus data-icon="inline-start" aria-hidden="true" />{lookingUpProblem ? "Looking up..." : "Add problem"}
                      </Button>
                    </div>

                    <div className="admin-add-solution-bar">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        aria-expanded={showAddSolution}
                        aria-controls="new-problem-solution-panel"
                        onClick={() => setShowAddSolution((open) => !open)}
                        disabled={busy || lookingUpProblem}
                      >
                        <FileCode2 data-icon="inline-start" aria-hidden="true" />
                        {showAddSolution ? "Hide solution fields" : draftHasSolution ? "Edit attached solution" : "Attach solution (optional)"}
                        {showAddSolution ? <ChevronUp data-icon="inline-end" aria-hidden="true" /> : <ChevronDown data-icon="inline-end" aria-hidden="true" />}
                      </Button>
                      {draftHasSolution ? (
                        <div className="admin-solution-attached">
                          <Badge variant="secondary">Solution attached</Badge>
                          <Button
                            type="button"
                            variant="ghost"
                            size="xs"
                            onClick={() => setDraftSolution(emptySolutionDraft())}
                            disabled={busy || lookingUpProblem}
                          >
                            Clear
                          </Button>
                        </div>
                      ) : null}
                    </div>

                    {showAddSolution ? (
                      <div id="new-problem-solution-panel" className="admin-add-solution-panel">
                        <SolutionEditorFields
                          draft={draftSolution}
                          onChange={(next) => { setDraftSolution(next); setError(""); }}
                          idPrefix="new-problem"
                          disabled={busy || lookingUpProblem}
                        />
                      </div>
                    ) : null}
                  </form>
                </div>

                <div className="admin-problem-tools">
                  <div className="admin-search-field">
                    <Search className="admin-search-icon" aria-hidden="true" />
                    <Input
                      id="admin-problem-search"
                      aria-label="Search problems by name, ID, rating, or section"
                      value={problemQuery}
                      onChange={(event) => { setProblemQuery(event.target.value); setProblemPage(1); }}
                      placeholder="Search problems..."
                      disabled={busy || (problemCount === 0 && !problemQuery.trim())}
                    />
                  </div>
                  <span className="admin-result-count" aria-live="polite">
                    {loadingProblems ? "Loading..." : visibleProblems.length + " shown"}
                  </span>
                </div>

                {problemCount === 0 && newProblems.length === 0 ? (
                  <Alert role="status" className="admin-empty">
                    <AlertDescription>{currentSearch ? "No problems match this search." : "No problems on the sheet yet. Add the first one above."}</AlertDescription>
                  </Alert>
                ) : visibleProblems.length === 0 && newProblems.length === 0 ? (
                  <Alert role="status" className="admin-empty"><AlertDescription>No problems on this page match the search. Try another name, ID, rating, or section.</AlertDescription></Alert>
                ) : visibleProblems.length > 0 ? (
                  <div className="admin-problems" role="list" aria-label="Problems on this page">
                    {visibleProblems.map(({ problem }) => {
                      const key = problemKey(problem);
                      const hasStaged = Object.prototype.hasOwnProperty.call(solutionEdits, key);
                      const stagedSolution = solutionEdits[key];
                      const solutionButtonLabel = hasStaged
                        ? stagedSolution
                          ? "Edited"
                          : "Cleared"
                        : problem.hasCustomSolution
                          ? "Solution"
                          : problem.hasBuiltinSolution
                            ? "Built-in"
                            : "+ Solution";
                      const solutionHasContent = hasStaged
                        ? Boolean(stagedSolution)
                        : Boolean(problem.hasCustomSolution || problem.hasBuiltinSolution);

                      return (
                      <div className="admin-problem" role="listitem" key={key}>
                        <div className="admin-problem-details">
                          <a href={"https://codeforces.com/contest/" + encodeURIComponent(problem.contestId) + "/problem/" + encodeURIComponent(problem.index)} target="_blank" rel="noreferrer">
                            <span className="admin-problem-id mono">{problem.contestId}{problem.index}</span>
                            <span className="admin-problem-name">{problem.name}</span>
                          </a>
                          <div className="admin-problem-badges">
                            {problem.rating ? <Badge variant="outline" className="admin-problem-rating">Rating {problem.rating}</Badge> : <span className="admin-problem-unrated">No rating</span>}
                            <Button
                              variant={solutionHasContent ? "secondary" : "outline"}
                              size="xs"
                              type="button"
                              className="admin-solution-trigger"
                              onClick={() => openSolutionEditor(problem, false)}
                              disabled={busy}
                              aria-label={`Manage solution for ${problem.contestId}${problem.index}`}
                            >
                              <FileCode2 data-icon="inline-start" aria-hidden="true" />
                              {solutionButtonLabel}
                            </Button>
                          </div>
                        </div>
                        <div className="field admin-section-field">
                          <Label className="sr-only" htmlFor={"problem-section-" + problem.contestId + "-" + problem.index}>Section for {problem.contestId}{problem.index}</Label>
                          <Input id={"problem-section-" + problem.contestId + "-" + problem.index} list="admin-section-suggestions" className="admin-problem-input section-input" value={problem.section} onChange={(event) => editProblem(problem, event.target.value)} placeholder="Section" disabled={busy} />
                        </div>
                        <Button variant="ghost" size="icon" className="remove-problem" type="button" aria-label={"Remove " + (problem.name || "problem " + problem.contestId + problem.index)} title="Remove problem" onClick={() => removeProblem(problem)} disabled={busy}>
                          <Trash2 aria-hidden="true" />
                        </Button>
                      </div>
                      );
                    })}
                    {loadingProblems ? Array.from({ length: 3 }, (_, index) => (
                      <div className="admin-problem admin-loading-problem-row" aria-hidden="true" key={"loading-" + index}>
                        <Skeleton className="h-4 w-32" />
                        <Skeleton className="h-8 w-full" />
                        <Skeleton className="size-8" />
                      </div>
                    )) : null}
                  </div>
                ) : null}

                {newProblems.length > 0 ? (
                  <div className="admin-pending-problems" aria-label="Unsaved problem additions">
                    <div className="admin-pending-heading">
                      <strong>Pending additions</strong>
                      <span>These will be added when you save.</span>
                    </div>
                    {newProblems.map((problem) => (
                      <div className="admin-problem admin-pending-problem" key={problemKey(problem)}>
                        <div className="admin-problem-details">
                          <a href={"https://codeforces.com/contest/" + encodeURIComponent(problem.contestId) + "/problem/" + encodeURIComponent(problem.index)} target="_blank" rel="noreferrer">
                            <span className="admin-problem-id mono">{problem.contestId}{problem.index}</span>
                            <span className="admin-problem-name">{problem.name}</span>
                          </a>
                          <div className="admin-problem-badges">
                            {problem.rating ? <Badge variant="outline" className="admin-problem-rating">Rating {problem.rating}</Badge> : <span className="admin-problem-unrated">No rating</span>}
                            <Button
                              variant={problem.solution ? "secondary" : "outline"}
                              size="xs"
                              type="button"
                              className="admin-solution-trigger"
                              onClick={() => openSolutionEditor(problem, true)}
                              disabled={busy}
                              aria-label={`Manage solution for pending ${problem.contestId}${problem.index}`}
                            >
                              <FileCode2 data-icon="inline-start" aria-hidden="true" />
                              {problem.solution ? "Solution attached" : "+ Solution"}
                            </Button>
                          </div>
                        </div>
                        <span className="admin-pending-section">{problem.section}</span>
                        <Button variant="ghost" size="icon" className="remove-problem" type="button" aria-label={"Remove pending " + problem.name} title="Remove pending addition" onClick={() => removePendingProblem(problem)} disabled={busy}>
                          <Trash2 aria-hidden="true" />
                        </Button>
                      </div>
                    ))}
                  </div>
                ) : null}

                {totalProblemPages > 1 ? (
                  <nav className="admin-pagination" aria-label="Probation sheet pages">
                    <Button variant="outline" size="icon-sm" type="button" onClick={() => void loadProblemPage(problemPage - 1, problemQuery)} disabled={busy || loadingProblems || problemPage <= 1 || problemQuery !== loadedProblemQuery.current} aria-label="Previous page" title="Previous page"><ChevronLeft aria-hidden="true" /></Button>
                    <span aria-live="polite">Page {problemPage} of {totalProblemPages}</span>
                    <Button variant="outline" size="icon-sm" type="button" onClick={() => void loadProblemPage(problemPage + 1, problemQuery)} disabled={busy || loadingProblems || problemPage >= totalProblemPages || problemQuery !== loadedProblemQuery.current} aria-label="Next page" title="Next page"><ChevronRight aria-hidden="true" /></Button>
                  </nav>
                ) : null}
              </CardContent>
            </Card>
          </div>
          {undoToast ? (
            <div className="admin-undo-toast" role="status" aria-live="polite">
              <span>{undoToast.message}</span>
              <Button variant="outline" size="icon-sm" type="button" onClick={() => { undoToast.undo(); dismissUndoToast(); }} disabled={busy} aria-label="Undo" title="Undo"><Undo2 aria-hidden="true" /></Button>
              <Button variant="ghost" size="icon-sm" type="button" onClick={dismissUndoToast} disabled={busy} aria-label="Dismiss undo message"><X aria-hidden="true" /></Button>
            </div>
          ) : null}
          {editingSolutionTarget ? (
            <SolutionEditorDialog
              open={Boolean(editingSolutionTarget)}
              contestId={editingSolutionTarget.contestId}
              index={editingSolutionTarget.index}
              name={editingSolutionTarget.name}
              sourceLabel={editingSolutionTarget.sourceLabel}
              initialDraft={editingSolutionTarget.initialDraft}
              loading={editingSolutionTarget.loading}
              onApply={applyEditedSolution}
              onClear={clearEditedSolution}
              onClose={() => setEditingSolutionTarget(null)}
            />
          ) : null}
        </section>
      )}
    </>
  );
}
