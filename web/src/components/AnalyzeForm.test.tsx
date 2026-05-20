import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AnalyzeForm } from './AnalyzeForm';

describe('<AnalyzeForm>', () => {
  it('renders an input and a submit button', () => {
    render(<AnalyzeForm onSubmit={() => {}} />);
    expect(
      screen.getByRole('textbox', { name: /Google Drive URL/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Analyze/i })).toBeInTheDocument();
  });

  it('calls onSubmit with the trimmed URL on submit', async () => {
    const onSubmit = vi.fn();
    const user = userEvent.setup();
    render(<AnalyzeForm onSubmit={onSubmit} />);

    const input = screen.getByRole('textbox', { name: /Google Drive URL/i });
    await user.type(input, '  https://drive.google.com/file/d/abc/view  ');
    await user.click(screen.getByRole('button', { name: /Analyze/i }));

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith('https://drive.google.com/file/d/abc/view');
  });

  it('does not call onSubmit when the input is whitespace-only', () => {
    const onSubmit = vi.fn();
    render(<AnalyzeForm onSubmit={onSubmit} />);

    // why: react state must change for the component's trim() guard to be
    //      exercised. fireEvent.change updates React state via onChange, then
    //      we submit the form directly to bypass the native `required`
    //      validator (which would otherwise block the submit before our guard
    //      runs).
    const input = screen.getByRole('textbox', {
      name: /Google Drive URL/i,
    }) as HTMLInputElement;
    fireEvent.change(input, { target: { value: '   ' } });
    fireEvent.submit(input.closest('form')!);

    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('disables input and button when `disabled` is true', () => {
    render(<AnalyzeForm onSubmit={() => {}} disabled />);
    expect(screen.getByRole('textbox', { name: /Google Drive URL/i })).toBeDisabled();
    const button = screen.getByRole('button', { name: /Analyzing/i });
    expect(button).toBeDisabled();
    expect(button).toHaveTextContent('Analyzing…');
  });
});
