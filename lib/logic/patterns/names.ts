/** The name of an idea in the middle of a sentence. One that is a question gets quotes there. */
export function inText(name: string): string {
  return name.endsWith('?') ? `“${name}”` : name;
}
