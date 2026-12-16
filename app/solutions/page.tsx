import { ChevronRight, ExternalLink } from "lucide-react";
import { Card } from "@/components/ui/card";
import { SolutionCodeTabs } from "../components/solution-code-tabs";
import { SolutionsAccordionHelper } from "../components/solutions-accordion-helper";
import { getCombinedSolutionSections } from "@/lib/solutions";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Solutions",
  description: "Solution notes for every problem on the probation sheet, with C++, Java, and Python code.",
};

export default async function SolutionsPage() {
  const sections = await getCombinedSolutionSections();

  return (
    <div className="solutions-page">
      <SolutionsAccordionHelper />
      <header className="solutions-header">
        <h1>Solutions</h1>
        <p className="solutions-intro">
          Solution notes for each problem on the sheet: the idea, the approach, complexity, pitfalls, and C++, Java, and Python code.
        </p>
      </header>

      {sections.map((section) => (
        <section className="solutions-section" key={section.section}>
          <div className="solutions-section-head">
            <h2>{section.section}</h2>
            <span className="solutions-section-count">
              {section.problems.length} {section.problems.length === 1 ? "problem" : "problems"}
            </span>
          </div>
          <Card size="sm" className="solutions-card">
            <div className="solutions-list">
              {section.problems.map((problem) => {
                const normalizedIndex = problem.index.trim().toUpperCase();
                const hasComplexity = Boolean(problem.complexity.time.trim() || problem.complexity.space.trim());
                const hasCode = Boolean(
                  problem.code.cpp.trim() || problem.code.java.trim() || problem.code.python.trim(),
                );
                return (
                <details
                  className="solution-problem"
                  id={`problem-${problem.contestId}-${normalizedIndex}`}
                  key={`${problem.contestId}-${normalizedIndex}`}
                >
                  <summary className="solution-summary">
                    <span className="solution-summary-title">
                      <ChevronRight className="solution-chevron" aria-hidden="true" />
                      <span className="solution-name">{problem.name}</span>
                    </span>
                    <span className="solution-meta">
                      <span className="solution-index">
                        <span className="sr-only">Index </span>
                        {problem.index}
                      </span>
                      <span className="solution-rating">
                        <span className="sr-only">Rating </span>
                        {problem.rating ?? "Unrated"}
                      </span>
                      <a
                        className="solution-link"
                        href={`https://codeforces.com/problemset/problem/${problem.contestId}/${problem.index}`}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Codeforces
                        <ExternalLink aria-hidden="true" />
                      </a>
                    </span>
                  </summary>

                  <div className="solution-body">
                    {problem.idea ? <p className="solution-idea">{problem.idea}</p> : null}

                    {problem.approach.length > 0 ? (
                      <div className="solution-block">
                        <h3 className="solution-label">Approach</h3>
                        {problem.approach.map((paragraph, index) => (
                          <p className="solution-text" key={index}>{paragraph}</p>
                        ))}
                      </div>
                    ) : null}

                    {hasComplexity ? (
                      <dl className="solution-complexity">
                        {problem.complexity.time.trim() ? (
                          <div>
                            <dt>Time</dt>
                            <dd>{problem.complexity.time}</dd>
                          </div>
                        ) : null}
                        {problem.complexity.space.trim() ? (
                          <div>
                            <dt>Space</dt>
                            <dd>{problem.complexity.space}</dd>
                          </div>
                        ) : null}
                      </dl>
                    ) : null}

                    {problem.pitfalls.length > 0 ? (
                      <div className="solution-block">
                        <h3 className="solution-label">Pitfalls</h3>
                        <ul className="solution-pitfalls">
                          {problem.pitfalls.map((pitfall, index) => (
                            <li key={index}>{pitfall}</li>
                          ))}
                        </ul>
                      </div>
                    ) : null}

                    {hasCode ? (
                      <div className="solution-block">
                        <h3 className="solution-label">Code</h3>
                        <SolutionCodeTabs code={problem.code} />
                      </div>
                    ) : null}

                    {problem.reviewNote ? (
                      <p className="solution-review">
                        <span className="solution-label">Note</span>
                        {problem.reviewNote}
                      </p>
                    ) : null}
                  </div>
                </details>
                );
              })}
            </div>
          </Card>
        </section>
      ))}
    </div>
  );
}
