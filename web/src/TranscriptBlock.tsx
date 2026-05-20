interface Props {
  transcript: string | null;
}

export function TranscriptBlock({ transcript }: Props) {
  if (transcript == null) {
    return <pre className="transcript empty">— (немає мови у креативі)</pre>;
  }
  return <pre className="transcript">{transcript}</pre>;
}
