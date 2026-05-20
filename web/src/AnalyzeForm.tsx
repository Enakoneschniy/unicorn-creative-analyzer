import { useState, type FormEvent } from 'react';

interface Props {
  onSubmit: (url: string) => void | Promise<void>;
  disabled?: boolean;
}

export function AnalyzeForm({ onSubmit, disabled = false }: Props) {
  const [url, setUrl] = useState('');

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const trimmed = url.trim();
    if (!trimmed) return;
    void onSubmit(trimmed);
  }

  return (
    <form onSubmit={handleSubmit} className="analyze-form" autoComplete="off">
      <div className="field">
        <label htmlFor="drive-url">Google Drive URL</label>
        <input
          id="drive-url"
          name="url"
          type="url"
          required
          placeholder="https://drive.google.com/file/d/…/view"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          disabled={disabled}
          spellCheck={false}
        />
      </div>
      <button type="submit" className="btn btn-primary" disabled={disabled}>
        {disabled ? 'Analyzing…' : 'Analyze'}
      </button>
    </form>
  );
}
