/**
 * Whether an option is the right one. The AI sometimes answers with just the
 * option's letter ("B") instead of its full text, so both are accepted.
 */
export function isCorrectOption(option: string, answer: string): boolean {
  const o = option.trim();
  const a = answer.trim();
  if (o === a) return true;
  if (a.length <= 2 && /^[A-Za-z]/.test(a) && new RegExp(`^${a}[).\\s]`).test(o)) return true;
  return false;
}
