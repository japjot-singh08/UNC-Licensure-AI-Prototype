"use client";
import { useEffect, useRef, useState } from "react";
import type { Context, Reply } from "../lib/chat";
import type { RecordValue } from "../lib/db";
type Message = { role: "user" | "assistant"; text: string; reply?: Reply };
type Status = {
  interpretation?: {
    configured: boolean;
    model: string | null;
    perMinute: number;
    perDay: number;
  };
  snapshot?: {
    id: string;
    filename: string;
    imported_at: string;
    counts: string;
  };
  providers?: { gemini: boolean; ollama: boolean; ollamaAvailable: boolean };
  error?: string;
};
const empty: Context = { programIds: [], jurisdictionIds: [], pendingIds: [] };
const suggestions = [
  {
    icon: "↗",
    title: "Check a program",
    text: "Does Mental Health Counseling meet requirements in California?",
  },
  {
    icon: "⇄",
    title: "Compare jurisdictions",
    text: "Compare Advanced Standing Architecture in North Carolina and California.",
  },
  {
    icon: "⌕",
    title: "Explore a determination",
    text: "What does alternative pathway mean?",
  },
];
function RecordCard({ record: r }: { record: RecordValue }) {
  const labels: Record<string, string> = {
    direct: "Educational requirements satisfied",
    alternative_pathway: "Alternative pathway recorded",
    not_licensable: "Not a licensable profession",
    no_pathway: "No known alternative pathway",
    unable_to_determine: "Unable to determine",
    unknown: "Unknown source value",
  };
  return (
    <section className="record">
      <div className="record-top">
        <span className={"tag " + r.category}>{r.jurisdiction}</span>
        <span className={r.inactive ? "inactive" : "active"}>
          {r.inactive ? "Inactive · historical record" : "Active"}
        </span>
      </div>
      <h3>{r.name}</h3>
      <p className="verdict">{labels[r.category]}</p>
      <dl>
        <div>
          <dt>Educational licensure determination</dt>
          <dd>{r.raw ?? "Not recorded"}</dd>
        </div>
        <div className="fields">
          <div>
            <dt>Enrollment eligibility</dt>
            <dd>{r.enrollment ?? "Not recorded"}</dd>
          </div>
          <div>
            <dt>Public disclosure category</dt>
            <dd>{r.disclosure ?? "Not recorded"}</dd>
          </div>
        </div>
      </dl>
      <details>
        <summary>View verified source details</summary>
        <dl className="sources">
          <dt>Program Unique ID</dt>
          <dd className="program-identifier">{r.id}</dd>
          <dt>Degree / campus code</dt>
          <dd>
            {r.degree || "Not recorded"} / {r.campus || "Not recorded"}
          </dd>
          <dt>Educational determination</dt>
          <dd>{r.determinationSource}</dd>
          <dt>Enrollment</dt>
          <dd>{r.enrollmentSource ?? "Not recorded"}</dd>
          <dt>Disclosure</dt>
          <dd>{r.disclosureSource ?? "Not recorded"}</dd>
          {r.rawDisclosureJurisdiction && (
            <>
              <dt>Raw disclosure jurisdiction</dt>
              <dd>{r.rawDisclosureJurisdiction}</dd>
            </>
          )}
        </dl>
      </details>
    </section>
  );
}
export default function Home() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [context, setContext] = useState<Context>(empty);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState<Status>({});
  const [settings, setSettings] = useState(false);
  const [interpretation, setInterpretation] = useState<"local" | "gemini">(
    "local",
  );
  const [provider, setProvider] = useState("deterministic");
  const bottom = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const activeRequest = useRef<{
    id: number;
    controller: AbortController | null;
  }>({
    id: 0,
    controller: null,
  });
  useEffect(() => {
    fetch("/api/status")
      .then((r) => r.json())
      .then(setStatus)
      .catch(() => setStatus({ error: "Unable to load datastore status." }));
  }, []);
  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, busy]);
  async function send(value = input) {
    const message = value.trim();
    if (!message || busy || activeRequest.current.controller) return;
    const id = ++activeRequest.current.id;
    const controller = new AbortController();
    activeRequest.current.controller = controller;
    setInput("");
    setError("");
    setBusy(true);
    setMessages((m) => [...m, { role: "user", text: message }]);
    try {
      const r = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, context, provider, interpretation }),
        signal: AbortSignal.any([
          controller.signal,
          AbortSignal.timeout(45000),
        ]),
      });
      const data = await r.json();
      if (activeRequest.current.id !== id) return;
      if (!r.ok) throw Error(data.error || "Request failed.");
      setContext(data.context);
      setMessages((m) => [
        ...m,
        { role: "assistant", text: data.text, reply: data },
      ]);
    } catch (e) {
      if (activeRequest.current.id !== id) return;
      setError(e instanceof Error ? e.message : "Request failed.");
      setInput(message);
    } finally {
      if (activeRequest.current.id === id) {
        activeRequest.current.controller = null;
        setBusy(false);
        inputRef.current?.focus();
      }
    }
  }
  function reset() {
    // Invalidate first: late responses and failures belong to the old conversation.
    activeRequest.current.id++;
    activeRequest.current.controller?.abort();
    activeRequest.current.controller = null;
    setBusy(false);
    setMessages([]);
    setContext(empty);
    setError("");
    setInput("");
  }
  const counts = status.snapshot ? JSON.parse(status.snapshot.counts) : null;
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="/" aria-label="Licensure assistant home">
          <span className="brand-mark">C</span>
          <span>
            CHARLOTTE<span className="brand-sub">RESEARCH PROTOTYPE</span>
          </span>
        </a>
        <button className="new-chat" onClick={reset}>
          ＋ <span>New conversation</span>
          <span>↗</span>
        </button>
        <div className="side-label">YOUR WORKSPACE</div>
        <div className="nav-active">
          <span>◈</span> Licensure assistant
        </div>
        <div className="side-info">
          <div className="shield">✓</div>
          <h3>Answers with a source.</h3>
          <p>
            Official workbook values, retrieved locally. Every determination
            stays connected to its source.
          </p>
          <div className="mini-rule" />
          <p className="snapshot-label">DATASTORE SNAPSHOT</p>
          <strong>
            {counts
              ? `${counts.programs} programs · ${counts.jurisdictions} jurisdictions`
              : "Loading datastore…"}
          </strong>
          <small>
            {status.snapshot
              ? `SHA-256 ${status.snapshot.id.slice(0, 12)}…`
              : status.error || "Checking source"}
          </small>
        </div>
        <button
          className="settings-btn"
          onClick={() => setSettings(!settings)}
          aria-expanded={settings}
        >
          ⚙ <span>Settings & data source</span>
        </button>
        <div className="side-footer">
          <span className="dot" /> Local research environment
        </div>
      </aside>
      <main>
        <header className="topbar">
          <div>
            <strong>Professional Licensure Assistant</strong>
            <span className="header-sub">
              UNC Charlotte · Hybrid AI Prototype
            </span>
          </div>
          <div className="header-actions">
            <span className="prototype">Experimental prototype</span>
            <div className="mobile-tools">
              <button onClick={reset} aria-label="New conversation">
                ＋
              </button>
              <button
                onClick={() => setSettings(!settings)}
                aria-label="Settings & data source"
              >
                ⚙
              </button>
            </div>
          </div>
        </header>
        {settings && (
          <section className="settings" aria-label="Settings">
            <div className="settings-head">
              <h2>Settings & data source</h2>
              <button
                onClick={() => setSettings(false)}
                aria-label="Close settings"
              >
                ×
              </button>
            </div>
            <label htmlFor="interpretation">Question understanding</label>
            <select
              id="interpretation"
              value={interpretation}
              onChange={(e) =>
                setInterpretation(e.target.value as "local" | "gemini")
              }
            >
              <option value="local">Local matching · no external calls</option>
              <option
                value="gemini"
                disabled={!status.interpretation?.configured}
              >
                Gemini fallback ·{" "}
                {status.interpretation?.configured
                  ? "configured"
                  : "disabled / not configured"}
              </option>
            </select>
            <p>
              Gemini fallback sends difficult questions and two
              context-availability flags to Google. The app does not attach the
              workbook, official values, catalog, selected IDs, or chat history.
              Anything you type is sent, so avoid confidential information.
              Clear questions stay local. Maximum 10 calls/minute and 100/day
              per server process; no retries. Responses use local templates.
            </p>
            <label htmlFor="provider">Explanation mode</label>
            <select
              id="provider"
              value={provider}
              disabled={interpretation === "gemini"}
              onChange={(e) => setProvider(e.target.value)}
            >
              <option value="deterministic">
                Deterministic · no AI required
              </option>
              <option value="gemini" disabled={!status.providers?.gemini}>
                Gemini{" "}
                {status.providers?.gemini
                  ? "· configured (external)"
                  : "· disabled / not configured"}
              </option>
              <option
                value="ollama"
                disabled={!status.providers?.ollamaAvailable}
              >
                Ollama{" "}
                {status.providers?.ollamaAvailable
                  ? "· local model available"
                  : "· unavailable"}
              </option>
            </select>
            <p>
              External transmission requires server-side opt-in and workbook
              permission. AI can select audited explanatory notes; official
              fields always come from SQLite.
            </p>
            <p>
              <b>Workbook:</b> {status.snapshot?.filename || "Not available"}
              <br />
              <b>Imported:</b> {status.snapshot?.imported_at || "Not available"}
              <br />
              <b>SHA-256:</b> <code>{status.snapshot?.id}</code>
            </p>
            <p>RAG inactive: no approved supporting documents supplied.</p>
          </section>
        )}
        <div className={"conversation " + (!messages.length ? "is-empty" : "")}>
          <div className="chat-width">
            {!messages.length ? (
              <section className="welcome">
                <div className="eyebrow">
                  <span className="dot" /> VERIFIED DATA. CLEARER NEXT STEPS.
                </div>
                <div className="welcome-symbol">✳</div>
                <h1>
                  Your program.
                  <br />
                  Your state. <em>A clearer answer.</em>
                </h1>
                <p className="welcome-copy">
                  Explore professional licensure requirements for UNC Charlotte
                  programs. Ask in your own words — we’ll check the datastore.
                </p>
                <div className="suggestions">
                  {suggestions.map((s) => (
                    <button
                      key={s.title}
                      onClick={() => send(s.text)}
                      disabled={busy}
                    >
                      <span className="suggestion-icon">{s.icon}</span>
                      <strong>{s.title}</strong>
                      <span>{s.text}</span>
                      <b>↗</b>
                    </button>
                  ))}
                </div>
                <div className="trust-line">
                  <span>✓ Exact source references</span>
                  <span>◈ No AI key needed</span>
                  <span>⌂ Local by default</span>
                </div>
              </section>
            ) : (
              <div className="messages" role="log" aria-label="Conversation">
                {messages.map((m, i) => (
                  <article key={i} className={"message " + m.role}>
                    {m.role === "assistant" && (
                      <div className="assistant-label">
                        <span>✳</span> LICENSURE ASSISTANT
                      </div>
                    )}
                    <div className="message-text">{m.text}</div>
                    {m.reply?.choices && (
                      <div className="choices">
                        {m.reply.choices.map((p) => (
                          <button
                            key={p.id}
                            onClick={() => send(p.id)}
                            disabled={busy}
                          >
                            <strong>{p.name}</strong>
                            <span>
                              {p.inactive ? "Inactive" : "Active"} · {p.id} ·
                              Campus {p.campus || "Not recorded"}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                    {m.reply?.records && (
                      <div
                        className={
                          "records " +
                          (m.reply.records.length > 1 ? "comparison" : "")
                        }
                      >
                        {m.reply.records.map((r) => (
                          <RecordCard key={r.id + r.jurisdiction} record={r} />
                        ))}
                      </div>
                    )}
                    {m.reply?.interpretationNote && (
                      <p className="provider-note">
                        {m.reply.interpretationNote}
                      </p>
                    )}
                    {m.reply?.providerNote && (
                      <p className="provider-note">{m.reply.providerNote}</p>
                    )}
                    {m.reply && (
                      <small className="response-meta">
                        {m.reply.provider === "gemini"
                          ? "Gemini"
                          : m.reply.provider === "ollama"
                            ? "Ollama"
                            : "Deterministic lookup"}{" "}
                        · {m.reply.elapsedMs} ms
                      </small>
                    )}
                  </article>
                ))}
              </div>
            )}
            {busy && (
              <div className="loading" role="status">
                ✳ Checking verified records<span>•••</span>
              </div>
            )}
            {error && (
              <div className="error" role="alert">
                {error} Your question is restored below so you can retry.
              </div>
            )}
            <div ref={bottom} />
          </div>
        </div>
        <footer className="composer-area">
          <div className="chat-width">
            <form
              className="composer"
              onSubmit={(e) => {
                e.preventDefault();
                send();
              }}
            >
              <textarea
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                maxLength={4000}
                rows={2}
                placeholder="Ask about a program and a state or territory…"
                aria-label="Message"
                onKeyDown={(e) => {
                  if (
                    e.key === "Enter" &&
                    !e.shiftKey &&
                    !e.nativeEvent.isComposing
                  ) {
                    e.preventDefault();
                    send();
                  }
                }}
              />
              <div className="composer-bottom">
                <span>
                  <span className="dot" />{" "}
                  {provider === "deterministic"
                    ? "Verified datastore · deterministic mode"
                    : provider + " · audited explanations"}
                </span>
                <button
                  type="submit"
                  disabled={busy || !input.trim()}
                  aria-label="Send message"
                >
                  ↑
                </button>
              </div>
            </form>
            <p className="disclaimer">
              Experimental university research prototype. Not an officially
              approved student service.
              <br />
              Educational determinations do not guarantee individual licensure.
              Verify current requirements with the appropriate licensing board.
            </p>
          </div>
        </footer>
      </main>
    </div>
  );
}
