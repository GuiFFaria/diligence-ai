from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file="../.env", extra="ignore")

    llm_provider: str = "ollama"
    ollama_base_url: str = "http://localhost:11434"
    ollama_chat_model: str = "qwen2.5:7b-instruct"
    ollama_embed_model: str = "nomic-embed-text"
    # Ollama's default window is 4096 tokens, which ten dense contract passages plus the reply
    # overflow (it then silently drops the start of the prompt).
    ollama_num_ctx: int = 8192
    # A 7B model writes about 10 tokens/s on a laptop: a 1,200-token extraction reply can take
    # two minutes, which the old 120 s limit cut off mid-answer.
    ollama_timeout_s: float = 300
    gemini_api_key: str = ""
    upload_dir: str = "../data/uploads"  # relative to backend/; git-ignored
    max_upload_mb: int = 30
    database_url: str = "postgresql://diligence:diligence@localhost:5434/diligence"


settings = Settings()
