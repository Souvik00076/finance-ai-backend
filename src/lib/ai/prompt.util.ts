/** Escapes { and } so literal JSON in a prompt isn't read as a PromptTemplate variable. */
export function addBraces(str: string) {
  return str.replace(/{/g, "{{").replace(/}/g, "}}");
}
