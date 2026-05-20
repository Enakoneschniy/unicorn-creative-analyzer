import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { TranscriptBlock } from './TranscriptBlock';

describe('<TranscriptBlock>', () => {
  it('renders the empty-state line when transcript is null', () => {
    render(<TranscriptBlock transcript={null} />);
    expect(screen.getByText(/No speech in this creative/i)).toBeInTheDocument();
  });

  it('renders the transcript text verbatim when present', () => {
    render(<TranscriptBlock transcript="Hello, world." />);
    expect(screen.getByText('Hello, world.')).toBeInTheDocument();
  });

  it('uses a <pre> for non-empty transcript (preserves whitespace)', () => {
    const { container } = render(<TranscriptBlock transcript="line 1\nline 2" />);
    expect(container.querySelector('pre')).not.toBeNull();
  });
});
