import type { AnalyzeResponse } from './types';

type Person = AnalyzeResponse['person'];

interface Props {
  person: Person;
}

export function PersonTable({ person }: Props) {
  if (!person) {
    return (
      <p className="empty">У кадрі немає людини у фокусі.</p>
    );
  }

  const rows = Object.entries(person);

  return (
    <table className="person-table">
      <tbody>
        {rows.map(([key, value]) => (
          <tr key={key}>
            <th>{formatLabel(key)}</th>
            <td>{value == null ? '—' : String(value)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function formatLabel(key: string): string {
  return key
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}
