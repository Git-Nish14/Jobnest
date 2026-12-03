const MARKER = "\nFOLLOW_UPS:";
export function parseFollowUps(fullText: string): { content: string; suggestions: string[] } {
  const index = fullText.lastIndexOf(MARKER);
  if (index === -1) return { content: fullText, suggestions: [] };
  return {
    content: fullText.slice(0, index).trimEnd(),
    suggestions: fullText.slice(index + MARKER.length).split("|")
      .map(suggestion => suggestion.trim().replace(/^\[|\]$/g, "").trim()).filter(Boolean).slice(0, 3),
  };
}
