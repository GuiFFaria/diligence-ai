from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file="../.env", extra="ignore")

    llm_provider: str = "ollama"
    ollama_base_url: str = "http://localhost:11434"
    ollama_chat_model: str = "qwen2.5:7b-instruct"
    ollama_embed_model: str = "nomic-embed-text"
    gemini_api_key: str = ""
    upload_dir: str = "../data/uploads"  # relative to backend/; git-ignored
    max_upload_mb: int = 30
    database_url: str = "postgresql://diligence:diligence@localhost:5434/diligence"


settings = Settings()
