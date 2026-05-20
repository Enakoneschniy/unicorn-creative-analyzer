interface Props {
  transcript: string | null;
}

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
