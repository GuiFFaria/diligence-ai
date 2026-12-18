export const isAbort = (cause: unknown): boolean =>
  cause instanceof DOMException && cause.name === "AbortError";
