/** What an error says to the person. The data layer throws errors with this name when their message is meant for them. */
export const errorWords = (error: unknown): string | null =>
  error instanceof Error && error.name === 'Readable' ? error.message : null
