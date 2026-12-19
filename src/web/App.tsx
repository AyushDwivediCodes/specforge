import { useEffect, useMemo, useState } from "react";
import { getTotalStoryPoints, planToMarkdown } from "../shared/markdown";
import type { Plan, PlanMeta, PlanResponse, ProjectType } from "../shared/schema";

const SAMPLE_REQUIREMENTS = `We are a regional FMCG distributor operating 3 warehouses and supplying ~400 local retail shops. Today our team coordinates stock and daily dispatches using Excel sheets and WhatsApp messages, which causes overselling, late deliveries, and messy reconciliation at the end of the day.

We need an internal web app where:
- Warehouse staff can view current stock per warehouse, record inbound supplier deliveries, and get alerts when SKUs dip below reorder levels.
- Operations managers can build daily dispatch orders for retailers, assign drivers, and reserve stock so two orders never double-book the same units.
- Drivers can see only their assigned stops for the day and mark deliveries as completed or failed with a reason.
- Managers can export daily dispatch summaries and stock aging reports to CSV for finance.
- Role-based access separates Admin, Warehouse, and Driver permissions. Every stock change must have an audit trail.`;

const HISTORY_KEY = "specforge_history_v1";
const MAX_HISTORY = 5;

type SavedPlan = {
  id: string;
  createdAt: string;
  projectType: ProjectType;
  snippet: string;
  response: PlanResponse;
};

function loadHistory(): SavedPlan[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, MAX_HISTORY) : [];
  } catch {
    return [];
  }
}

function saveHistory(items: SavedPlan[]): void {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(items.slice(0, MAX_HISTORY)));
  } catch {
    // Ignore storage quota errors
  }
}

const PROJECT_TYPES: Array<{ value: ProjectType; label: string }> = [
  { value: "internal-tool", label: "Internal Tool" },
  { value: "web", label: "Web App" },
  { value: "mobile", label: "Mobile App" },
  { value: "api", label: "Backend API" },
];

export default function App() {
  const [requirements, setRequirements] = useState("");
  const [projectType, setProjectType] = useState<ProjectType>("internal-tool");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PlanResponse | null>(null);
  const [copied, setCopied] = useState(false);
  const [history, setHistory] = useState<SavedPlan[]>(() => loadHistory());

  useEffect(() => {
    saveHistory(history);
  }, [history]);

  const charCount = requirements.trim().length;
  const totalPoints = useMemo(
    () => (result ? getTotalStoryPoints(result.plan) : 0),
    [result]
  );
  const totalDays = useMemo(
    () =>
      result
        ? result.plan.milestones.reduce((sum, m) => sum + m.durationDays, 0)
        : 0,
    [result]
  );

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setCopied(false);

    if (charCount < 30) {
      setError("Please enter at least 30 characters of client requirements.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/plan", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ requirements: requirements.trim(), projectType }),
      });

      const data = (await res.json()) as Partial<PlanResponse> & { error?: string };
      if (!res.ok || !data.plan || !data.meta) {
        setError(data.error ?? `Request failed with status ${res.status}.`);
        return;
      }

      const full: PlanResponse = { plan: data.plan, meta: data.meta };
      setResult(full);

      const entry: SavedPlan = {
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
        projectType,
        snippet: requirements.trim().slice(0, 72) + (requirements.trim().length > 72 ? "…" : ""),
        response: full,
      };
      setHistory((prev) => [entry, ...prev].slice(0, MAX_HISTORY));
    } catch {
      setError("Network error while calling /api/plan. Please check that the API server is running.");
    } finally {
      setLoading(false);
    }
  }

  function handleLoadSample() {
    setRequirements(SAMPLE_REQUIREMENTS);
    setProjectType("internal-tool");
    setError(null);
  }

  async function handleCopyMarkdown() {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(planToMarkdown(result.plan));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Unable to copy to clipboard in this browser context.");
    }
  }

  function handleDownloadMarkdown() {
    if (!result) return;
    const md = planToMarkdown(result.plan);
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "specforge-delivery-plan.md";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="page">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <span className="brand-mark">SF</span>
            <div>
              <h1>SpecForge</h1>
              <p className="subtitle">Raw client notes &rarr; delivery-ready engineering plan</p>
            </div>
          </div>
          <span className="pill">TypeScript · React · Hono · Gemini · Zod</span>
        </div>
      </header>

      <main className="container">
        <section className="card input-card">
          <form onSubmit={handleGenerate}>
            <div className="form-header">
              <label htmlFor="requirements">Client Requirements / Meeting Notes</label>
              <button type="button" className="btn btn-ghost" onClick={handleLoadSample}>
                Load sample brief
              </button>
            </div>

            <textarea
              id="requirements"
              value={requirements}
              onChange={(e) => setRequirements(e.target.value)}
              placeholder="Paste raw client goals, workflows, constraints, user roles, or discovery call notes..."
              rows={7}
              maxLength={6000}
            />

            <div className="form-footer">
              <div className="controls">
                <label className="select-wrap" htmlFor="projectType">
                  <span>Project type</span>
                  <select
                    id="projectType"
                    value={projectType}
                    onChange={(e) => setProjectType(e.target.value as ProjectType)}
                  >
                    {PROJECT_TYPES.map((pt) => (
                      <option key={pt.value} value={pt.value}>
                        {pt.label}
                      </option>
                    ))}
                  </select>
                </label>
                <span className={`char-count ${charCount > 0 && charCount < 30 ? "warn" : ""}`}>
                  {charCount} / 6000 chars
                </span>
              </div>

              <button type="submit" className="btn btn-primary" disabled={loading}>
                {loading ? "Generating plan…" : "Generate delivery plan"}
              </button>
            </div>

            {error && (
              <div className="alert alert-error" role="alert">
                {error}
              </div>
            )}
          </form>

          {history.length > 0 && (
            <div className="history">
              <span className="history-label">Recent plans:</span>
              <div className="history-list">
                {history.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="history-chip"
                    onClick={() => {
                      setResult(item.response);
                      setError(null);
                    }}
                    title={item.snippet}
                  >
                    {item.projectType} · {item.snippet.slice(0, 32)}
                    {item.snippet.length > 32 ? "…" : ""}
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>

        {result && (
          <PlanView
            plan={result.plan}
            meta={result.meta}
            totalPoints={totalPoints}
            totalDays={totalDays}
            copied={copied}
            onCopy={handleCopyMarkdown}
            onDownload={handleDownloadMarkdown}
          />
        )}
      </main>
    </div>
  );
}

type PlanViewProps = {
  plan: Plan;
  meta: PlanMeta;
  totalPoints: number;
  totalDays: number;
  copied: boolean;
  onCopy: () => void;
  onDownload: () => void;
};

function PlanView({
  plan,
  meta,
  totalPoints,
  totalDays,
  copied,
  onCopy,
  onDownload,
}: PlanViewProps) {
  return (
    <div className="results">
      {meta.mode === "demo" && (
        <div className="alert alert-demo" role="status">
          <strong>Demo mode:</strong> Running with the deterministic mock planner because no{" "}
          <code>GEMINI_API_KEY</code> is configured on this server.
        </div>
      )}

      <section className="card">
        <div className="section-top">
          <div>
            <h2>Executive Summary</h2>
            <p className="meta-line">
              Mode: <strong>{meta.mode}</strong> · Model: <code>{meta.model}</code> ·{" "}
              {meta.latencyMs} ms
            </p>
          </div>
          <div className="export-actions">
            <button type="button" className="btn btn-secondary" onClick={onCopy}>
              {copied ? "Copied!" : "Copy Markdown"}
            </button>
            <button type="button" className="btn btn-secondary" onClick={onDownload}>
              Download .md
            </button>
          </div>
        </div>

        <p className="summary-text">{plan.summary}</p>

        <div className="stats-row">
          <div className="stat">
            <span className="stat-val">{plan.userStories.length}</span>
            <span className="stat-lbl">User Stories</span>
          </div>
          <div className="stat">
            <span className="stat-val">{totalPoints}</span>
            <span className="stat-lbl">Story Points</span>
          </div>
          <div className="stat">
            <span className="stat-val">{plan.apiEndpoints.length}</span>
            <span className="stat-lbl">API Endpoints</span>
          </div>
          <div className="stat">
            <span className="stat-val">{totalDays}d</span>
            <span className="stat-lbl">Est. Timeline</span>
          </div>
        </div>

        {plan.assumptions.length > 0 && (
          <div className="subsection">
            <h3>Assumptions</h3>
            <ul className="clean-list">
              {plan.assumptions.map((a, i) => (
                <li key={i}>{a}</li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {plan.clarifyingQuestions.length > 0 && (
        <section className="card">
          <h2>Clarifying Questions for Client</h2>
          <ol className="clean-list ordered">
            {plan.clarifyingQuestions.map((q, i) => (
              <li key={i}>{q}</li>
            ))}
          </ol>
        </section>
      )}

      <section className="card">
        <div className="section-top">
          <h2>Prioritized User Stories</h2>
          <span className="points-total">Total: {totalPoints} pts</span>
        </div>
        <div className="stories-grid">
          {plan.userStories.map((story) => (
            <article key={story.id} className="story-card">
              <div className="story-head">
                <span className="story-id">{story.id}</span>
                <div className="badges">
                  <span className={`badge badge-${story.priority.toLowerCase()}`}>
                    {story.priority}
                  </span>
                  <span className="badge badge-pts">{story.estimatePoints} pts</span>
                </div>
              </div>
              <p className="story-text">
                As a <strong>{story.role}</strong>, I want to {story.goal} so that{" "}
                {story.benefit}.
              </p>
              <ul className="ac-list">
                {story.acceptanceCriteria.map((ac, i) => (
                  <li key={i}>{ac}</li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </section>

      {plan.dataModel.length > 0 && (
        <section className="card">
          <h2>Data Model</h2>
          <div className="entities-grid">
            {plan.dataModel.map((entity) => (
              <div key={entity.entity} className="entity-card">
                <h3>{entity.entity}</h3>
                <table>
                  <thead>
                    <tr>
                      <th>Field</th>
                      <th>Type</th>
                      <th>Notes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {entity.fields.map((f) => (
                      <tr key={f.name}>
                        <td>
                          <code>{f.name}</code>
                        </td>
                        <td>
                          <code>{f.type}</code>
                        </td>
                        <td>{f.notes ?? "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
          </div>
        </section>
      )}

      {plan.apiEndpoints.length > 0 && (
        <section className="card">
          <h2>REST API Endpoints</h2>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Method</th>
                  <th>Path</th>
                  <th>Description</th>
                </tr>
              </thead>
              <tbody>
                {plan.apiEndpoints.map((ep, i) => (
                  <tr key={`${ep.method}-${ep.path}-${i}`}>
                    <td>
                      <span className={`method method-${ep.method.toLowerCase()}`}>
                        {ep.method}
                      </span>
                    </td>
                    <td>
                      <code>{ep.path}</code>
                    </td>
                    <td>{ep.description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <div className="two-col">
        {plan.milestones.length > 0 && (
          <section className="card">
            <h2>Milestones</h2>
            <div className="milestone-list">
              {plan.milestones.map((m, i) => (
                <div key={i} className="milestone-item">
                  <div className="milestone-head">
                    <h3>{m.name}</h3>
                    <span className="badge badge-pts">{m.durationDays}d</span>
                  </div>
                  <ul className="clean-list">
                    {m.deliverables.map((d, j) => (
                      <li key={j}>{d}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>
        )}

        {plan.risks.length > 0 && (
          <section className="card">
            <h2>Risks &amp; Mitigations</h2>
            <div className="risk-list">
              {plan.risks.map((r, i) => (
                <div key={i} className="risk-item">
                  <p className="risk-title">{r.risk}</p>
                  <p className="risk-mitigation">
                    <strong>Mitigation:</strong> {r.mitigation}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
