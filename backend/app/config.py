from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")
    app_name: str = "MediVerify"
    database_url: str = "sqlite:///./mediverify.db"
    demo_mode: bool = True
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    external_apis_enabled: bool = False
    openfda_api_key: str = ""
    tesseract_cmd: str = ""
    ocr_provider: str = "local"
    google_vision_api_key: str = ""
    rate_limit_per_minute: int = 60
    source_max_age_days: int = 180


@lru_cache
def settings() -> Settings:
    return Settings()
