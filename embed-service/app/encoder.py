import io
import os
from PIL import Image
import numpy as np
from fastembed import ImageEmbedding, TextEmbedding


def _l2_normalize(vec: np.ndarray) -> list[float]:
    arr = np.asarray(vec, dtype=np.float32).reshape(-1)
    norm = float(np.linalg.norm(arr))
    if norm > 0.0:
        arr = arr / norm
    return arr.tolist()


class MultimodalEncoder:
    def __init__(self, model_name: str, cache_dir: str | None = None, threads: int = 2) -> None:
        self.model_name = model_name
        self.text_model = TextEmbedding(
            model_name=model_name,
            cache_dir=cache_dir,
            threads=threads,
        )
        self.image_model = ImageEmbedding(
            model_name=model_name,
            cache_dir=cache_dir,
            threads=threads,
        )
        sample = next(iter(self.text_model.embed(["warmup"])))
        self.dim = int(np.asarray(sample).reshape(-1).shape[0])

    def encode_text(self, text: str) -> list[float]:
        cleaned = text.strip()
        vec = next(iter(self.text_model.embed([cleaned])))
        return _l2_normalize(vec)

    def encode_image_bytes(self, raw_bytes: bytes) -> list[float]:
        with Image.open(io.BytesIO(raw_bytes)) as img:
            rgb = img.convert("RGB")
            vec = next(iter(self.image_model.embed([rgb])))
        return _l2_normalize(vec)
