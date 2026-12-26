// Screen addresses (#/practice/pair/K/R) and the characters they hold.

/** One part of a path that may hold any character (? and / are lessons' characters too). */
export const encodePart = (s: string) => encodeURIComponent(s);

export function decodePart(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}
