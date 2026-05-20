import { useState } from 'react';
import { AnalyzeForm } from './AnalyzeForm';
import { PersonTable } from './PersonTable';
import { TranscriptBlock } from './TranscriptBlock';
import type { AnalyzeResponse, AnalyzeError } from './types';

type Status =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ok'; data: AnalyzeResponse };

export function App() {
  const [status, setStatus] = useState<Status>({ kind: 'idle' });

  async function handleSubmit(url: string): Promise<void> {
    setStatus({ kind: 'loading' });
    try {
      const response = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url }),
      });
      const body = (await response.json()) as AnalyzeResponse | AnalyzeError;
      if (!response.ok) {
        const message =
          'error' in body && typeof body.error === 'string'
            ? body.error
            : `HTTP ${response.status}`;
        throw new Error(message);
      }
      setStatus({ kind: 'ok', data: body as AnalyzeResponse });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      setStatus({ kind: 'error', message });
    }
  }

  return (
    <main>
      <header>
        <h1>Creative Analyzer</h1>
        <p className="subtitle">Аналіз креативу з Google Drive через Gemini AI.</p>
      </header>

      <AnalyzeForm onSubmit={handleSubmit} disabled={status.kind === 'loading'} />

      <section className="status-row" aria-live="polite">
        {status.kind === 'loading' && <span>Analyzing…</span>}
        {status.kind === 'error' && (
          <span className="error">Error: {status.message}</span>
        )}
      </section>

      {status.kind === 'ok' && (
        <section className="result">
          <h2>Параметри людини</h2>
          <PersonTable person={status.data.person} />

          <h2>Транскрипт</h2>
          <TranscriptBlock transcript={status.data.transcript} />

          <details>
            <summary>Raw JSON</summary>
            <pre>{JSON.stringify(status.data, null, 2)}</pre>
          </details>
        </section>
      )}
    </main>
  );
}
