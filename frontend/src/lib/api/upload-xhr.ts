import { ApiError } from "./errors";
import { detailOf } from "./http";

/**
 * Posts one file as multipart form data. XHR (not fetch) because only XHR reports upload progress.
 * Resolves with the parsed JSON body of a 2xx answer; any other status becomes an `ApiError`
 * carrying the server's `detail`.
 */
export function postFile<T>(
  url: string,
  file: File,
  options: { onProgress?: (percent: number | null) => void; signal?: AbortSignal } = {},
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const { signal, onProgress } = options;
    if (signal?.aborted) return reject(new DOMException("Aborted", "AbortError"));

    const xhr = new XMLHttpRequest();
    const abort = () => xhr.abort();
    const cleanup = () => signal?.removeEventListener("abort", abort);
    signal?.addEventListener("abort", abort, { once: true });

    xhr.open("POST", url);
    xhr.responseType = "text";
    xhr.upload.onprogress = (event) => {
      onProgress?.(event.lengthComputable ? Math.round((event.loaded / event.total) * 100) : null);
    };
    xhr.onload = () => {
      cleanup();
      let body: unknown = null;
      try {
        body = JSON.parse(xhr.responseText);
      } catch {
        /* an error page or an empty body */
      }
      if (xhr.status >= 200 && xhr.status < 300) resolve(body as T);
      else reject(new ApiError(xhr.status, detailOf(body)));
    };
    xhr.onerror = () => {
      cleanup();
      reject(new ApiError(0, "Network error"));
    };
    xhr.ontimeout = xhr.onerror;
    xhr.onabort = () => {
      cleanup();
      reject(new DOMException("Aborted", "AbortError"));
    };

    const form = new FormData();
    form.append("file", file, file.name);
    xhr.send(form);
  });
}
