import type { AnalyzeResponse } from './types';

type Person = AnalyzeResponse['person'];

interface Props {
  person: Person;
}

export function PersonTable({ person }: Props) {
  if (!person) {
    return (
      <p className="empty-person">
        No person in focus — the creative may be a product shot, scenery, or
        text-only.
      </p>
    );
  }

  const rows = Object.entries(person);

  return (
    <table className="person-table">
      <tbody>
        {rows.map(([key, value]) => {
          const isNull = value == null;
          return (
            <tr key={key}>
              <th scope="row">{formatLabel(key)}</th>
              <td className={isNull ? 'is-null' : undefined}>
                {isNull ? '—' : String(value)}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function formatLabel(key: string): string {
  return key
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}
