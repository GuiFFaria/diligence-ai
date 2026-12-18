"""Server-Sent Events plumbing for `POST /ask/stream`."""

import json
import logging
from collections.abc import AsyncIterator, Callable, Iterator
from contextlib import closing

import anyio
import httpx
from anyio import to_thread
from pydantic import TypeAdapter

from diligence_ai.qa.answer import Answer, Event, Final, Status, Token

log = logging.getLogger(__name__)

_ANSWER = TypeAdapter(Answer)

SSE_HEADERS = {
    # no-transform keeps proxies and compression middleware from buffering the stream.
    "Cache-Control": "no-cache, no-transform",
    "X-Accel-Buffering": "no",
}


def sse(event: str, data: str) -> str:
    # `data` is single-line JSON, so one data: line is enough.
    return f"event: {event}\ndata: {data}\n\n"


def encode(event: Event) -> str:
    if isinstance(event, Status):
        return sse("status", json.dumps({"stage": event.stage}))
    if isinstance(event, Token):
        return sse("token", json.dumps({"text": event.text}))
    assert isinstance(event, Final)
    return sse("final", _ANSWER.dump_json(event.answer).decode())


def error_event(detail: str) -> str:
    return sse("error", json.dumps({"detail": detail}))


def event_stream(open_events: Callable[[], Iterator[Event]]) -> Iterator[str]:
    """Encode pipeline events; turn any failure into a terminal `error` event.

    Once the response has started the HTTP status can no longer change, so every failure ends
    the stream with exactly one `error` event instead of raising. Closing this generator (client
    disconnect) closes the pipeline underneath it through the `with`/`finally` blocks there.
    """
    try:
        with closing(open_events()) as events:
            for event in events:
                yield encode(event)
    except httpx.HTTPError:
        log.warning("LLM backend failed during stream", exc_info=True)
        yield error_event("LLM backend unavailable")
    except Exception:
        log.exception("streaming answer failed")
        yield error_event("Internal error")


async def run_in_thread(gen: Iterator[str]) -> AsyncIterator[bytes]:
    """Drive a blocking generator without blocking the event loop, and always close it.

    When the client disconnects the task is cancelled; the `finally` then closes the generator
    (shielded from the cancellation), which aborts the Ollama request and frees the DB connection.
    """
    done = object()
    try:
        while True:
            item = await to_thread.run_sync(next, gen, done)
            if item is done:
                return
            yield item.encode()
    finally:
        with anyio.CancelScope(shield=True):
            await to_thread.run_sync(gen.close)  # type: ignore[attr-defined]
