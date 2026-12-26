/** "K", "K and Q", "K, Q and M": names in a sentence. */
export const listed = (parts: string[]): string => (parts.length <= 2 ? parts.join(' and ') : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`);
