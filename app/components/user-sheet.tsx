"use client";

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Search, X } from "lucide-react";
import { ProgressCharts } from "./progress-charts";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { fetchDeduped } from "@/lib/client-fetch";
import { clearStaleCache, readStaleCache, writeStaleCache } from "@/lib/stale-cache";

type ProblemStatus = "not_attempted" | "accepted" | "tle_mle" | "wrong_answer";
type Problem = {
  id: string;
  contestId: number;
  index: string;
  name: string;
  rating: number | null;
  section: string;
  status: ProblemStatus;
  acceptedAt: string | null;
  hasSolution?: boolean;
};
type Sheet = {
  handle: string;
  rating: number | null;
  rank: string | null;
  avatar: string | null;
  lastOnlineAt?: string | null;
  profileAvailable: boolean;
  problems: Problem[];
  solvedCount: number;
  problemCount: number;
  warning?: string | null;
};

const statusLabels: Record<ProblemStatus, string> = {
  not_attempted: "Not attempted",
  accepted: "Accepted",
  tle_mle: "TLE / MLE",
  wrong_answer: "Wrong answer",
};

const LAST_HANDLE_STORAGE_KEY = "cf-probation-last-handle";
const codeforcesRanks = new Set([
  "newbie",
  "pupil",
  "specialist",
  "expert",
  "candidate master",
  "master",
  "international master",
  "grandmaster",
  "international grandmaster",
  "legendary grandmaster",
]);

function rankSlug(rank: string | null) {
  const normalized = rank?.trim().toLowerCase() ?? "";
  return codeforcesRanks.has(normalized) ? normalized.replaceAll(" ", "-") : "unrated";
}

function displayRank(rank: string) {
  return rank.replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function rememberHandle(value: string) {
  const clean = value.trim();
  try {
    if (clean) window.localStorage.setItem(LAST_HANDLE_STORAGE_KEY, clean);
    else window.localStorage.removeItem(LAST_HANDLE_STORAGE_KEY);
  } catch {
    // Keep the lookup usable when browser storage is unavailable.
  }
}

function formatAcceptedDate(value: string | null) {
  if (!value) return "—";
  return new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", year: "numeric" }).format(new Date(value));
}

function matchesProblemSearch(problem: Problem, rawQuery: string) {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return true;

  const cfId = `${problem.contestId}${problem.index}`.toLowerCase();
  const cfIdSpaced = `${problem.contestId} ${problem.index}`.toLowerCase();
  const cfIdSlashed = `${problem.contestId}/${problem.index}`.toLowerCase();
  const cfIdDashed = `${problem.contestId}-${problem.index}`.toLowerCase();
  const name = problem.name.toLowerCase();

  if (
    name.includes(query) ||
    cfId.includes(query) ||
    cfIdSpaced.includes(query) ||
    cfIdSlashed.includes(query) ||
    cfIdDashed.includes(query)
  ) {
    return true;
  }

  const urlMatch = query.match(/(?:problemset\/problem|contest)\/(\d+)\/(?:problem\/)?([a-z0-9]+)/i);
  if (urlMatch) {
    const [, contestId, index] = urlMatch;
    return `${contestId}${index}`.toLowerCase() === cfId;
  }

  return false;
}

// Relative wording such as "3 hours ago"; the exact time is in the tooltip.
function formatLastOnline(iso: string) {
  const seconds = Math.round((new Date(iso).getTime() - Date.now()) / 1000);
  const formatter = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  const units: Array<[Intl.RelativeTimeFormatUnit, number]> = [["day", 86400], ["hour", 3600], ["minute", 60]];
  for (const [unit, size] of units) {
    if (Math.abs(seconds) >= size) return formatter.format(Math.round(seconds / size), unit);
  }
  return "just now";
}

function UserSheetLoading() {
  return (
    <div className="user-sheet-loading" role="status" aria-busy="true">
      <span className="sr-only">Checking Codeforces submissions and loading the probation sheet…</span>

      <Card className="user-summary" aria-hidden="true">
        <CardContent className="user-summary-content">
          <div className="user-loading-profile">
            <div className="user-loading-identity">
              <Skeleton className="h-7 w-40" />
              <Skeleton className="h-6 w-24" />
            </div>
            <Skeleton className="h-3 w-64 max-w-full" />
          </div>
          <Skeleton className="h-8 w-32" />
        </CardContent>
      </Card>

      <section className="progress-charts user-loading-charts" aria-hidden="true">
        {Array.from({ length: 2 }, (_, index) => (
          <Card className="progress-chart-card user-loading-chart-card" key={index}>
            <CardHeader className="progress-chart-heading">
              <div className="user-loading-chart-heading">
                <Skeleton className="h-5 w-32" />
                <Skeleton className="h-3 w-48 max-w-full" />
              </div>
            </CardHeader>
            <CardContent className="progress-chart-content">
              <Skeleton className="loading-chart-surface h-48 w-full" />
            </CardContent>
          </Card>
        ))}
      </section>

      <section className="user-loading-table-section" aria-hidden="true">
        <div className="problem-section">
          <div className="problem-section-head">
            <div className="problem-section-title">
              <Skeleton className="h-5 w-36" />
              <Skeleton className="h-3 w-24" />
            </div>
            <div className="problem-progress"><Skeleton className="h-full w-1/3" /></div>
          </div>
        <div className="user-loading-table">
          {Array.from({ length: 5 }, (_, index) => (
            <div className="user-loading-row" key={index}>
              <div className="user-loading-primary">
                <Skeleton className="h-4 w-44 max-w-full" />
                <Skeleton className="h-3 w-24" />
              </div>
              <Skeleton className="h-4 w-16" />
              <Skeleton className="h-5 w-14" />
              <Skeleton className="h-6 w-24" />
              <Skeleton className="h-4 w-20" />
            </div>
          ))}
        </div>
        </div>
      </section>
    </div>
  );
}

export function UserSheet() {
  const [handle, setHandle] = useState("");
  const [problemSearch, setProblemSearch] = useState("");
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [warning, setWarning] = useState("");
  const lookupSequence = useRef(0);

  const lookup = useCallback(async (nextHandle: string) => {
    const clean = nextHandle.trim();
    if (!clean) {
      lookupSequence.current += 1;
      setError("Enter a Codeforces handle to look up a sheet.");
      setWarning("");
      setSheet(null);
      setLoading(false);
      return;
    }
    const sequence = ++lookupSequence.current;
    const cacheKey = "user-sheet:" + clean.toLowerCase();
    const cached = readStaleCache<Sheet>(cacheKey);
    setHandle(clean);
    setSheet(cached);
    setLoading(true);
    setError("");
    setWarning(cached ? "Showing saved results while refreshing Codeforces status…" : "");
    try {
      const response = await fetchDeduped(`/api/user?handle=${encodeURIComponent(clean)}`, { cache: "no-store" });
      const payload = await response.json();
      if (!response.ok) {
        if (sequence !== lookupSequence.current) return;
        if (response.status === 404 || response.status < 500) {
          clearStaleCache(cacheKey);
          setSheet(null);
        }
        throw Object.assign(new Error(payload.error || "Could not load this user's sheet."), { status: response.status });
      }
      if (sequence !== lookupSequence.current) return;
      const freshSheet = payload as Sheet;
      writeStaleCache(cacheKey, freshSheet);
      rememberHandle(clean);
      setSheet(freshSheet);
      setWarning(typeof payload.warning === "string" ? payload.warning : "");
    } catch (caught) {
      if (sequence === lookupSequence.current) {
        const status = (caught as Error & { status?: number }).status;
        const message = caught instanceof Error ? caught.message : "Could not load this user's sheet.";
        if (cached && (!status || status >= 500)) {
          setSheet(cached);
          setWarning("Refresh failed. Showing the last saved results.");
        } else {
          setError(message);
          setWarning("");
        }
      }
    } finally {
      if (sequence === lookupSequence.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const initialHandle = params.get("handle")?.trim();
    if (params.get("focus") === "handle") window.setTimeout(() => document.getElementById("codeforces-handle")?.focus(), 0);
    if (initialHandle) {
      void lookup(initialHandle);
      return;
    }

    let savedHandle: string | undefined;
    try {
      savedHandle = window.localStorage.getItem(LAST_HANDLE_STORAGE_KEY)?.trim();
    } catch {
      // Keep the form usable when browser storage is unavailable.
    }
    if (savedHandle) void lookup(savedHandle);
  }, [lookup]);

  const trimmedProblemSearch = problemSearch.trim();

  const filteredProblems = useMemo(() => {
    const problems = sheet?.problems ?? [];
    if (!trimmedProblemSearch) return problems;
    return problems.filter((problem) => matchesProblemSearch(problem, trimmedProblemSearch));
  }, [sheet, trimmedProblemSearch]);

  const groups = useMemo(() => {
    const grouped = new Map<string, Problem[]>();
    for (const problem of filteredProblems) {
      const list = grouped.get(problem.section) ?? [];
      list.push(problem);
      grouped.set(problem.section, list);
    }
    for (const problems of grouped.values()) {
      problems.sort((a, b) => {
        const ratingA = a.rating ?? Number.POSITIVE_INFINITY;
        const ratingB = b.rating ?? Number.POSITIVE_INFINITY;
        return ratingA - ratingB || a.contestId - b.contestId || a.index.localeCompare(b.index);
      });
    }
    return [...grouped.entries()];
  }, [filteredProblems]);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void lookup(handle);
  }

  return (
    <>
      <section className="lookup-row" aria-label="Find a user">
        <form className="lookup-form" onSubmit={onSubmit}>
          <div className="field handle-input">
            <Input
              id="codeforces-handle"
              aria-label="Codeforces ID"
              value={handle}
              onChange={(event) => {
                const nextHandle = event.target.value;
                setHandle(nextHandle);
              }}
              placeholder="Enter a handle"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              required
              maxLength={64}
            />
          </div>
          <Button type="submit" disabled={loading}>{loading ? sheet ? "Refreshing…" : "Checking…" : sheet ? "Refresh sheet" : "View sheet"}</Button>
        </form>
      </section>

      {error ? <Alert variant="destructive" className="form-error"><AlertDescription>{error}</AlertDescription></Alert> : null}
      {warning ? <Alert role="status" className="form-warning"><AlertDescription>{warning}</AlertDescription></Alert> : null}
      {loading && sheet ? <p className="lookup-refreshing" role="status">Refreshing saved results in the background…</p> : null}
      {loading && !sheet ? <UserSheetLoading /> : null}

      {sheet ? (
        <>
          <Card className="user-summary" aria-label="User progress">
            <CardContent className="user-summary-content">
              <div className="user-identity">
                {sheet.avatar ? (
                  <img className="user-avatar" src={sheet.avatar} alt="" width={44} height={44} loading="lazy" referrerPolicy="no-referrer" />
                ) : null}
                <div className="user-identity-text">
                <div className="user-profile-line">
                  <h2><a href={`https://codeforces.com/profile/${encodeURIComponent(sheet.handle)}`} target="_blank" rel="noreferrer">{sheet.handle}</a></h2>
                  <Badge variant="outline" className="codeforces-rating" data-rank={rankSlug(sheet.rank)} aria-label={sheet.profileAvailable ? `Codeforces rating ${sheet.rating ?? "unrated"}${sheet.rank ? `, ${sheet.rank}` : ""}` : "Codeforces rating unavailable"}>
                    <strong>{sheet.profileAvailable ? sheet.rating ?? "Unrated" : "Unavailable"}</strong>
                    {sheet.rank ? <span>{displayRank(sheet.rank)}</span> : null}
                  </Badge>
                </div>
                {sheet.lastOnlineAt ? (
                  <p className="user-last-online">
                    Last online <time dateTime={sheet.lastOnlineAt} title={new Date(sheet.lastOnlineAt).toLocaleString("en", { dateStyle: "medium", timeStyle: "short" })}>{formatLastOnline(sheet.lastOnlineAt)}</time>
                  </p>
                ) : null}
                </div>
              </div>
              <div className="progress-count" aria-label={`${sheet.solvedCount} of ${sheet.problemCount} problems accepted`}>
                <strong>{String(sheet.solvedCount).padStart(2, "0")}</strong>
                <span>/ {sheet.problemCount} accepted</span>
              </div>
            </CardContent>
          </Card>

          {sheet.problems.length > 0 ? <ProgressCharts problems={sheet.problems} /> : null}

          {sheet.problems.length > 0 ? (
            <div className="user-problem-tools">
              <div className="user-search-field">
                <Search className="user-search-icon" aria-hidden="true" />
                <Input
                  id="user-problem-search"
                  className={problemSearch ? "has-clear" : undefined}
                  aria-label="Search problems by name or Codeforces ID"
                  value={problemSearch}
                  onChange={(event) => setProblemSearch(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Escape" && problemSearch) {
                      event.preventDefault();
                      setProblemSearch("");
                    }
                  }}
                  placeholder="Search problems by name or CF ID (e.g. 1900A)..."
                  autoComplete="off"
                  spellCheck={false}
                />
                {problemSearch ? (
                  <button
                    type="button"
                    className="user-search-clear"
                    aria-label="Clear problem search"
                    onClick={() => setProblemSearch("")}
                  >
                    <X aria-hidden="true" />
                  </button>
                ) : null}
              </div>
              <span className="user-result-count" aria-live="polite">
                {trimmedProblemSearch
                  ? `${filteredProblems.length} of ${sheet.problems.length} shown`
                  : `${sheet.problems.length} ${sheet.problems.length === 1 ? "problem" : "problems"}`}
              </span>
            </div>
          ) : null}

          {sheet.problems.length === 0 ? (
            <Alert role="status" className="empty-sheet"><AlertDescription>No problems have been added to the probation sheet yet. Check back after the admin configures it.</AlertDescription></Alert>
          ) : filteredProblems.length === 0 ? (
            <Alert role="status" className="empty-sheet">
              <AlertDescription>
                No problems match &ldquo;{trimmedProblemSearch}&rdquo;. Try a problem name or Codeforces ID.
              </AlertDescription>
            </Alert>
          ) : groups.map(([section, problems]) => {
            const acceptedInSection = problems.filter((problem) => problem.status === "accepted").length;
            const percent = Math.round((acceptedInSection / problems.length) * 100);
            return (
            <section className="problem-section" key={section} aria-label={section}>
              <div className="problem-section-head">
                <div className="problem-section-title">
                  <h3>{section}</h3>
                  <span className="problem-section-count">{acceptedInSection} / {problems.length} accepted</span>
                </div>
                <div className="problem-progress" aria-hidden="true"><span style={{ width: percent + "%" }} /></div>
              </div>
              <div className="problem-table-wrap">
                <Table className="problem-table">
                  <TableHeader><TableRow><TableHead>Problem</TableHead><TableHead>CF ID</TableHead><TableHead>Rating</TableHead><TableHead>Status</TableHead><TableHead>Accepted on</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {problems.map((problem) => (
                      <TableRow key={problem.id}>
                        <TableCell className="whitespace-normal">
                          <div className="problem-title-row">
                            <span className="problem-name">{problem.name}</span>
                            {problem.hasSolution ? (
                              <Link
                                className="problem-solution-link"
                                href={`/solutions#problem-${problem.contestId}-${encodeURIComponent(problem.index.trim().toUpperCase())}`}
                                prefetch={false}
                              >
                                Solution
                              </Link>
                            ) : null}
                          </div>
                          <span className="problem-subline">{problem.contestId}{problem.index}{problem.rating ? ` · ${problem.rating}` : ""}</span>
                        </TableCell>
                        <TableCell className="problem-id">
                          <a href={`https://codeforces.com/problemset/problem/${problem.contestId}/${encodeURIComponent(problem.index)}`} target="_blank" rel="noreferrer">
                            {problem.contestId}{problem.index}
                          </a>
                        </TableCell>
                        <TableCell className="problem-rating-cell">
                          <Badge variant="outline" className="problem-rating-badge" aria-label={`Difficulty rating ${problem.rating ?? "unrated"}`}>
                            {problem.rating ?? "Unrated"}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className={`status-label status-chip ${problem.status}`}>
                            <span className="status-dot" aria-hidden="true" />
                            {statusLabels[problem.status]}
                          </Badge>
                        </TableCell>
                        <TableCell className="date-cell">{problem.status === "accepted" ? formatAcceptedDate(problem.acceptedAt) : "—"}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </section>
            );
          })}
        </>
      ) : null}
    </>
  );
}
