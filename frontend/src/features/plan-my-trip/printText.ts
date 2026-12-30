/**
 * The first sentence of a text from the site's data, for the short line of a
 * printed day (board D15). Nothing is reworded. A dot inside a number, as in
 * "2.5 km", does not end a sentence.
 */
export function firstSentence(text: string | null): string | null {
  const trimmed = text?.trim();
  if (!trimmed) return null;
  return trimmed.match(/^[\s\S]*?[.!?](?=\s|$)/)?.[0] ?? trimmed;
}

/** "10 km" from the record's "10km". */
export function spacedDistance(text: string | null): string | null {
  return text ? text.replace(/(\d)(km|m)\b/g, '$1 $2') : null;
}
