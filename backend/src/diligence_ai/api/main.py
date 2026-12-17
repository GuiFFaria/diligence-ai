from fastapi import FastAPI

app = FastAPI(title="diligence-ai")


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}
