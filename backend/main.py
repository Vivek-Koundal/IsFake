import hashlib
import json
import logging
import os
import sqlite3
import time
import uuid
from contextlib import asynccontextmanager, contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Literal
from urllib.parse import urlsplit, urlunsplit

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, model_validator

from analyzer import MODEL_NAME, SAMPLES
from ingestion import InputNormalizationError, detect_language, fetch_article_text, normalize_text
from pipeline import analyze_submission, get_fact_check_api_key

load_dotenv()
logging.basicConfig(level=os.getenv("LOG_LEVEL", "INFO"))
logger = logging.getLogger(__name__)

DEFAULT_DATABASE_PATH = (
    "/tmp/isfake-history.db"
    if os.getenv("VERCEL")
    else str(Path(__file__).with_name("history.db"))
)
DATABASE_PATH = Path(os.getenv("DATABASE_PATH") or DEFAULT_DATABASE_PATH)
FRONTEND_ORIGIN = os.getenv("FRONTEND_ORIGIN", "http://localhost:5173")
CACHE_TTL_DAYS = 7


@contextmanager
def _connect():
    DATABASE_PATH.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(DATABASE_PATH, timeout=10)
    connection.row_factory = sqlite3.Row
    try:
        yield connection
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()


def _initialize_database() -> None:
    with _connect() as connection:
        connection.execute(
            """
            CREATE TABLE IF NOT EXISTS analyses (
                id TEXT PRIMARY KEY,
                created_at TEXT NOT NULL,
                article_text TEXT NOT NULL,
                analysis_json TEXT NOT NULL,
                input_type TEXT NOT NULL DEFAULT 'text',
                source_url TEXT,
                language TEXT NOT NULL DEFAULT 'und',
                latency_ms INTEGER NOT NULL DEFAULT 0,
                input_tokens INTEGER NOT NULL DEFAULT 0,
                output_tokens INTEGER NOT NULL DEFAULT 0,
                estimated_cost_usd REAL
            )
            """
        )
        columns = {row["name"] for row in connection.execute("PRAGMA table_info(analyses)")}
        migrations = {
            "input_type": "TEXT NOT NULL DEFAULT 'text'",
            "source_url": "TEXT",
            "language": "TEXT NOT NULL DEFAULT 'und'",
            "latency_ms": "INTEGER NOT NULL DEFAULT 0",
            "input_tokens": "INTEGER NOT NULL DEFAULT 0",
            "output_tokens": "INTEGER NOT NULL DEFAULT 0",
            "estimated_cost_usd": "REAL",
        }
        for name, declaration in migrations.items():
            if name not in columns:
                connection.execute(f"ALTER TABLE analyses ADD COLUMN {name} {declaration}")
        connection.execute(
            """
            CREATE TABLE IF NOT EXISTS claim_cache (
                cache_key TEXT PRIMARY KEY,
                claim_text TEXT NOT NULL,
                result_json TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
            """
        )


@asynccontextmanager
async def lifespan(_: FastAPI):
    _initialize_database()
    yield


app = FastAPI(
    title="IsFake | Misinformation Analysis",
    description="A staged, evidence-informed analysis pipeline with transparent uncertainty.",
    version="1.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[origin.strip() for origin in FRONTEND_ORIGIN.split(",") if origin.strip()],
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)


class AnalyzeRequest(BaseModel):
    text: str | None = Field(default=None, max_length=20_000)
    url: str | None = Field(default=None, max_length=2_048)
    input_type: Literal["text", "url", "image"] = "text"

    @model_validator(mode="after")
    def validate_submission(self):
        if self.input_type == "url":
            if not self.url or not self.url.strip() or self.text:
                raise ValueError("Provide one article URL and no text for URL analysis.")
        elif not self.text or not self.text.strip() or self.url:
            raise ValueError("Provide article text, or OCR text with input_type='image'.")
        return self


def _cache_key(claim: str) -> str:
    normalized = " ".join(claim.split()).casefold()
    cache_material = f"{MODEL_NAME}:{normalized}".encode("utf-8")
    return hashlib.sha256(cache_material).hexdigest()


def _get_cached_claim(claim: str) -> dict | None:
    cutoff = (datetime.now(timezone.utc) - timedelta(days=CACHE_TTL_DAYS)).isoformat()
    with _connect() as connection:
        row = connection.execute(
            "SELECT result_json FROM claim_cache WHERE cache_key = ? AND created_at >= ?",
            (_cache_key(claim), cutoff),
        ).fetchone()
    if not row:
        return None
    cached = json.loads(row["result_json"])
    return cached if cached.get("assessment_source") == "NVIDIA NIM" else None


def _store_cached_claim(claim: str, result: dict) -> None:
    with _connect() as connection:
        connection.execute(
            """
            INSERT OR REPLACE INTO claim_cache (cache_key, claim_text, result_json, created_at)
            VALUES (?, ?, ?, ?)
            """,
            (
                _cache_key(claim),
                claim,
                json.dumps(result, ensure_ascii=False),
                datetime.now(timezone.utc).isoformat(),
            ),
        )


def _safe_source_url(url: str | None) -> str | None:
    if not url:
        return None
    parsed = urlsplit(url)
    return urlunsplit((parsed.scheme, parsed.netloc, parsed.path, "", ""))


@app.get("/api/health")
def health() -> dict:
    return {
        "status": "ok",
        "model": MODEL_NAME,
        "live_model_configured": bool(os.getenv("NVIDIA_API_KEY", "").strip()),
        "fact_check_configured": bool(get_fact_check_api_key()),
        "evidence_search_configured": bool(os.getenv("TAVILY_API_KEY", "").strip()),
        "verifier_enabled": os.getenv("ENABLE_VERIFIER", "false").strip().casefold() in {"1", "true", "yes"},
    }


@app.get("/api/samples")
def get_samples() -> list[dict]:
    return SAMPLES


@app.post("/api/analyze")
def analyze(request: AnalyzeRequest) -> dict:
    request_started = time.perf_counter()
    normalization_started = time.perf_counter()
    try:
        if request.input_type == "url":
            text, source_url = fetch_article_text(request.url or "")
        else:
            text = normalize_text(request.text or "")
            source_url = None
        language = detect_language(text)
    except InputNormalizationError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error

    input_step = {
        "stage": "Input Normalizer",
        "status": "completed",
        "detail": f"Normalized {len(text):,} characters; detected language: {language}.",
        "duration_ms": round((time.perf_counter() - normalization_started) * 1000),
    }

    try:
        result = analyze_submission(text, language, _get_cached_claim, _store_cached_claim, input_step)
        analysis_id = str(uuid.uuid4())
        created_at = datetime.now(timezone.utc).isoformat()
        stored_source_url = _safe_source_url(source_url)
        result["input_type"] = request.input_type
        result["source_url"] = stored_source_url
        result["language"] = language
        result["pipeline"][-1]["detail"] = "Aggregated the claim assessments and persisted the run in SQLite."

        with _connect() as connection:
            connection.execute(
                """
                INSERT INTO analyses (
                    id, created_at, article_text, analysis_json, input_type, source_url, language,
                    latency_ms, input_tokens, output_tokens, estimated_cost_usd
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    analysis_id,
                    created_at,
                    text,
                    "{}",
                    request.input_type,
                    stored_source_url,
                    language,
                    0,
                    result["metrics"]["input_tokens"],
                    result["metrics"]["output_tokens"],
                    result["metrics"]["estimated_cost_usd"],
                ),
            )
            result["metrics"]["latency_ms"] = round((time.perf_counter() - request_started) * 1000)
            connection.execute(
                "UPDATE analyses SET analysis_json = ?, latency_ms = ? WHERE id = ?",
                (json.dumps(result, ensure_ascii=False), result["metrics"]["latency_ms"], analysis_id),
            )

        return {
            "id": analysis_id,
            "created_at": created_at,
            "text": text,
            "input_type": request.input_type,
            "source_url": stored_source_url,
            "language": language,
            **result,
        }
    except HTTPException:
        raise
    except Exception as error:
        logger.exception("Could not complete or save the analysis pipeline.")
        raise HTTPException(status_code=500, detail="The analysis could not be completed or saved.") from error


@app.get("/api/history")
def get_history(limit: int = Query(default=30, ge=1, le=100)) -> list[dict]:
    try:
        with _connect() as connection:
            rows = connection.execute(
                """
                SELECT id, created_at, article_text, analysis_json, input_type, source_url, language,
                       latency_ms, input_tokens, output_tokens, estimated_cost_usd
                FROM analyses ORDER BY created_at DESC LIMIT ?
                """,
                (limit,),
            ).fetchall()
        items = []
        for row in rows:
            stored = json.loads(row["analysis_json"])
            analysis = stored.get("analysis", stored)
            metrics = stored.get("metrics", {})
            items.append(
                {
                    "id": row["id"],
                    "created_at": row["created_at"],
                    "preview": row["article_text"][:180],
                    "category": analysis["category"],
                    "input_type": row["input_type"],
                    "source_url": row["source_url"],
                    "language": row["language"],
                    "latency_ms": metrics.get("latency_ms", row["latency_ms"]),
                    "input_tokens": metrics.get("input_tokens", row["input_tokens"]),
                    "output_tokens": metrics.get("output_tokens", row["output_tokens"]),
                    "estimated_cost_usd": metrics.get("estimated_cost_usd", row["estimated_cost_usd"]),
                }
            )
        return items
    except sqlite3.Error as error:
        logger.exception("Could not load analysis history.")
        raise HTTPException(status_code=500, detail="Analysis history is temporarily unavailable.") from error


@app.get("/api/history/{analysis_id}")
def get_history_item(analysis_id: str) -> dict:
    try:
        with _connect() as connection:
            row = connection.execute(
                """
                SELECT id, created_at, article_text, analysis_json, input_type, source_url, language
                FROM analyses WHERE id = ?
                """,
                (analysis_id,),
            ).fetchone()
        if row is None:
            raise HTTPException(status_code=404, detail="This analysis is no longer in history.")
        stored = json.loads(row["analysis_json"])
        if "analysis" not in stored:
            stored = {"analysis": stored, "pipeline": [], "metrics": {}}
        return {
            "id": row["id"],
            "created_at": row["created_at"],
            "text": row["article_text"],
            "input_type": row["input_type"],
            "source_url": row["source_url"],
            "language": row["language"],
            **stored,
        }
    except HTTPException:
        raise
    except sqlite3.Error as error:
        logger.exception("Could not load an analysis from history.")
        raise HTTPException(status_code=500, detail="This analysis could not be loaded.") from error
