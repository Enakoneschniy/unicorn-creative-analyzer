import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PersonTable } from './PersonTable';

describe('<PersonTable>', () => {
  it('renders the empty-state paragraph when person is null', () => {
    render(<PersonTable person={null} />);
    expect(screen.getByText(/No person in focus/i)).toBeInTheDocument();
    // The table itself should not be in the DOM.
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('renders a row per attribute when person is populated', () => {
    const person = {
      gender: 'female',
      age_range: '25-35',
      ethnicity: 'caucasian',
      hair_color: 'blonde',
      body_type: 'athletic',
      expression: 'smiling',
      setting: 'beach',
    };
    render(<PersonTable person={person} />);
    expect(screen.getByRole('table')).toBeInTheDocument();
    // Seven attribute rows, each with a label cell and a value cell.
    expect(screen.getAllByRole('rowheader')).toHaveLength(7);
    expect(screen.getByText('female')).toBeInTheDocument();
    expect(screen.getByText('beach')).toBeInTheDocument();
  });

  it('humanises snake_case labels (e.g. "age_range" → "Age Range")', () => {
    const person = {
      gender: 'female',
      age_range: '25-35',
      ethnicity: null,
      hair_color: null,
      body_type: null,
      expression: null,
      setting: null,
    };
    render(<PersonTable person={person} />);
    expect(screen.getByText('Age Range')).toBeInTheDocument();
    expect(screen.getByText('Hair Color')).toBeInTheDocument();
  });

  it('renders an em-dash for field-level null values', () => {
    const person = {
      gender: 'female',
      age_range: null,
      ethnicity: null,
      hair_color: null,
      body_type: null,
      expression: null,
      setting: null,
    };
    render(<PersonTable person={person} />);
    // Six dashes (six null fields).
    const dashes = screen.getAllByText('—');
    expect(dashes).toHaveLength(6);
  });
});
