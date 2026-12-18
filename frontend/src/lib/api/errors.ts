/** Status given to a request that was still running when the page was closed. */
export const INTERRUPTED = 499;

/** Status given to an answer stream that ended without a `final` (or `error`) event. */
export const STREAM_INCOMPLETE = 598;

/** Error raised by the Ask client. `status` is 0 when the server was unreachable. */
export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }

  /** User-facing title and hint for this failure. */
  describe(): { title: string; hint: string } {
    if (this.status === 502) {
      return {
        title: "The analysis service is unavailable",
        hint: "The language model backend did not respond. Try again in a moment.",
      };
    }
    if (this.status === 422) {
      return {
        title: "That question can't be sent",
        hint: this.message || "Questions must be between 3 and 1000 characters.",
      };
    }
    if (this.status === INTERRUPTED) {
      return {
        title: "Request interrupted",
        hint: "The page was closed or reloaded before the answer arrived. Try again.",
      };
    }
    if (this.status === STREAM_INCOMPLETE) {
      return {
        title: "The answer was cut off",
        hint: "The connection closed before the answer was finished, so nothing was kept. Try again.",
      };
    }
    if (this.status === 0) {
      return {
        title: "Can't reach the server",
        hint: "Check your connection and that the API is running, then try again.",
      };
    }
    return {
      title: "Something went wrong",
      hint: this.message || `The server answered with status ${this.status}.`,
    };
  }
}
