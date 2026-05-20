interface Props {
  transcript: string | null;
}

/**
 * Render the transcript on a dark code surface, or an italic empty-state line
 * if there is no speech (image, music-only, or silence).
 */
export function TranscriptBlock({ transcript }: Props) {
  if (transcript == null) {
    return (
      <p className="transcript is-empty">
        No speech in this creative (image, music-only, or silence).
      </p>
    );
  }
  return <pre className="transcript">{transcript}</pre>;
}
