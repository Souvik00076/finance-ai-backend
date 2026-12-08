/**
 * Cheap check run before the LLM call: a message with no digits and no number words
 * cannot be an expense or an income, so it's marked irrelevant without spending tokens.
 * Kept conservative — anything that might hold an amount still goes to the model.
 */
const NUMBER_WORDS =
  /\b(zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|lakh|lakhs|lac|lacs|crore|crores|grand)\b/i;

export function mayContainAmount(text: string): boolean {
  return /\d/.test(text) || NUMBER_WORDS.test(text);
}
