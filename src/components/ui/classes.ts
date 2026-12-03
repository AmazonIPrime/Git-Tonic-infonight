/** Assemble des classes Tailwind en ignorant les valeurs fausses. */
export function cx(...c: (string | false | null | undefined)[]): string {
  return c.filter(Boolean).join(" ");
}
