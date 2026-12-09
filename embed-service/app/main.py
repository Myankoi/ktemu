from contextlib import asynccontextmanager
import os
from fastapi import FastAPI, File, HTTPException, UploadFile
from pydantic import BaseModel, Field
from app.encoder import MultimodalEncoder

MODEL_NAME = os.getenv("EMBED_MODEL_NAME", "google/siglip2-base-patch16-224")
CACHE_DIR = os.getenv("FASTEMBED_CACHE_PATH")
THREADS = int(os.getenv("OMP_NUM_THREADS", "2"))

encoder: MultimodalEncoder | None = None


@asynccontextmanager
async def lifespan(_: FastAPI):
    global encoder
    encoder = MultimodalEncoder(
        model_name=MODEL_NAME,
        cache_dir=CACHE_DIR,
        threads=THREADS,
    )
    yield


app = FastAPI(title="Ktemu Embed Sidecar", version="1.0.0", lifespan=lifespan)


class TextEmbedRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=1000)


@app.get("/health")
def health() -> dict:
    if encoder is None:
        raise HTTPException(status_code=503, detail="Model is loading")
    return {
        "status": "ok",
        "model": encoder.model_name,
        "dim": encoder.dim,
    }


@app.post("/embed/text")
def embed_text(payload: TextEmbedRequest) -> dict:
    if encoder is None:
        raise HTTPException(status_code=503, detail="Model is loading")
    if not payload.text.strip():
        raise HTTPException(status_code=400, detail="Text must not be blank")
    vec = encoder.encode_text(payload.text)
    return {"vector": vec, "dim": encoder.dim}


@app.post("/embed/image")
async def embed_image(file: UploadFile = File(...)) -> dict:
    if encoder is None:
        raise HTTPException(status_code=503, detail="Model is loading")
    raw = await file.read()
    if not raw or len(raw) > 10 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Invalid image payload")
    try:
        vec = encoder.encode_image_bytes(raw)
    except Exception as exc:
        raise HTTPException(status_code=400, detail="Corrupted or unsupported image") from exc
    return {"vector": vec, "dim": encoder.dim}
