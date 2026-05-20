import { useState } from 'react';
import { AnalyzeForm } from './components/AnalyzeForm';
import { PersonTable } from './components/PersonTable';
import { TranscriptBlock } from './components/TranscriptBlock';
import { fetchAnalyze } from './api/client';
import { extractUserMessage } from './api/errors';
import type { AnalyzeResponse } from './types';

type Status =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ok'; data: AnalyzeResponse };

/**
 * Root SPA component — page layout, status state machine, and result rendering.
 *
 * State machine: `idle` → `loading` → (`ok` | `error`) → next submit returns to
 * `loading`. The persistent `aria-live="polite"` status region announces
 * loading and error transitions to screen readers.
 */
export function App() {
  const [status, setStatus] = useState<Status>({ kind: 'idle' });

  async function handleSubmit(url: string): Promise<void> {
    setStatus({ kind: 'loading' });
    try {
      const response = await fetchAnalyze(url);
      setStatus({ kind: 'ok', data: response });
    } catch (err) {
      setStatus({ kind: 'error', message: extractUserMessage(err) });
    }
  }

  return (
    <div className="page">
      <div className="brand">Unicorn Pro · internal tool</div>

      <header className="hero">
        <h1>
          Creative <span className="accent">Analyzer*</span>
        </h1>
        <p>
          Paste a public Google Drive URL of an ad creative — image or short video — and
          get a structured analysis of the person in focus and the spoken transcript.
          Powered by Gemini.
        </p>
      </header>

      <section className="card" aria-label="Analyze a creative">
        <AnalyzeForm onSubmit={handleSubmit} disabled={status.kind === 'loading'} />

        {/* why: persistent aria-live wrapper must exist from initial render so
            the browser registers it as a live region before content is injected.
            Mounting it only when status changes means screen readers miss the
            first announcement. aria-atomic="true" reads the whole region at once. */}
        <div aria-live="polite" aria-atomic="true" className="status-region">
          {status.kind === 'loading' && (
            <p className="status is-loading">Analyzing creative…</p>
          )}
          {status.kind === 'error' && (
            <p className="status is-error">Error: {status.message}</p>
          )}
        </div>
      </section>

      {status.kind === 'ok' && (
        <section className="card" aria-label="Analysis result">
          <div>
            <h2 className="section-heading">Person in focus</h2>
            <PersonTable person={status.data.person} />
          </div>

          <div className="section-heading-wrap">
            <h2 className="section-heading">Transcript</h2>
            <TranscriptBlock transcript={status.data.transcript} />
          </div>

          <details className="raw-details">
            <summary>Raw JSON</summary>
            <pre className="raw-json">{JSON.stringify(status.data, null, 2)}</pre>
          </details>
        </section>
      )}

      <footer className="footnote">
        <span>* Built for the Unicorn Pro performance-marketing team.</span>
        <span>Single Gemini call · Cloudflare Workers · React + Vite</span>
      </footer>
    </div>
  );
}
