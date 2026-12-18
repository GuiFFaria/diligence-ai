/** Plain-language explanations for the backend's verification flags. */
const FLAG_TEXT: Record<string, string> = {
  "number not found in quote":
    "A figure in the summary does not appear in the quote. Check the number against the filing.",
  "quote lacks the key term":
    "The quote doesn't mention the key term for this field, so it may be the wrong passage.",
  "short quote": "The quote is very short, so it may be missing context.",
  "quote corrected on retry":
    "The first quote did not match the filing. It was corrected on a second attempt.",
  "source number corrected": "The source reference was corrected to match the passage.",
};

/** Unknown flags still read as a sentence: first letter capitalised, full stop added. */
function fallback(flag: string): string {
  const text = flag.trim().replace(/[_-]+/g, " ");
  if (!text) return "";
  const sentence = text.charAt(0).toUpperCase() + text.slice(1);
  return /[.!?]$/.test(sentence) ? sentence : `${sentence}.`;
}

export function flagText(flag: string): string {
  return FLAG_TEXT[flag.trim().toLowerCase()] ?? fallback(flag);
}

/** Readable, de-duplicated flag explanations; blank flags are dropped. */
export function flagTexts(flags: readonly string[]): string[] {
  const seen = new Set<string>();
  for (const flag of flags) {
    const text = flagText(flag);
    if (text) seen.add(text);
  }
  return [...seen];
}
