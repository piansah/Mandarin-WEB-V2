export function isTransientAuthError(error: unknown): boolean {
  return error instanceof Error && [
    "AuthRetryableFetchError",
    "AbortError",
    "TypeError",
  ].includes(error.name)
}
