from __future__ import annotations

import logging
import os
import time
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any, AsyncIterator, TypedDict

import cv2
import numpy as np
import torch
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from ultralytics import YOLO

logger = logging.getLogger("visionguard.api")

BASE_DIR = Path(__file__).resolve().parent
MODEL_PATH = BASE_DIR / "yolo11n.pt"
MODEL_NAME = "yolo11n"
MAX_IMAGE_BYTES = int(os.getenv("VISIONGUARD_MAX_IMAGE_BYTES", "5000000"))

DEVICE = "cuda:0" if torch.cuda.is_available() else "cpu"
model: YOLO | None = None
model_error: str | None = None

ALLOWED_LABELS = {
    "person",
    "car",
    "truck",
    "bus",
    "motorcycle",
    "bicycle",
    "forklift",
}


class Detection(TypedDict):
    """A single detection returned by the vision API."""

    label: str
    confidence: float
    box: list[float]


def get_allowed_origins() -> list[str]:
    """Return configured CORS origins without empty entries."""
    value = os.getenv("VISIONGUARD_ALLOWED_ORIGINS", "")
    return [origin.strip() for origin in value.split(",") if origin.strip()]


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    """Load the detector once and keep the API responsive if model loading fails."""
    global model, model_error, DEVICE

    try:
        # Prefer bundled weights, but allow Ultralytics to resolve the named model.
        model = YOLO(str(MODEL_PATH) if MODEL_PATH.exists() else f"{MODEL_NAME}.pt")
        if DEVICE.startswith("cuda"):
            try:
                model.to(DEVICE)
            except Exception:
                DEVICE = "cpu"
    except Exception:
        logger.exception("Unable to load the YOLO model during startup")
        model = None
        model_error = "The YOLO model could not be loaded. Check the model weights and server logs."

    yield

    model = None


# Prefer explicit origins when configured; otherwise allow only local Vite ports.
origins = get_allowed_origins()
app = FastAPI(title="VisionGuard Vision API", version="1.1.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_origin_regex=None if origins else r"^https?://(localhost|127\.0\.0\.1):\d+$",
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)


def visibility_score(frame: np.ndarray) -> int:
    """Return a bounded image-quality hint; this is not a safety certification."""
    gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
    # Laplacian variance approximates edge sharpness for this UI hint.
    sharpness = float(cv2.Laplacian(gray, cv2.CV_64F).var())
    brightness = float(gray.mean())
    contrast = float(gray.std())

    sharp_score = min(45.0, sharpness / 18.0)
    brightness_score = max(0.0, 30.0 - abs(brightness - 125.0) * 0.30)
    contrast_score = min(25.0, contrast * 0.70)
    return int(max(20, min(100, round(sharp_score + brightness_score + contrast_score))))


def error_response(message: str, status_code: int) -> JSONResponse:
    return JSONResponse(
        status_code=status_code,
        content={"detections": [], "visibility": 0, "error": message},
    )


@app.get("/")
def root() -> dict[str, Any]:
    """Report service identity and whether the detector is ready."""
    return {"service": "VisionGuard Vision API", "ok": model is not None, "docs": "/docs"}


@app.get("/api/health")
def health() -> dict[str, Any]:
    """Expose model readiness and runtime configuration."""
    ready = model is not None
    return {
        "ok": ready,
        "ready": ready,
        "service": "vision",
        "model": MODEL_NAME,
        "device": DEVICE,
        "cuda_available": bool(torch.cuda.is_available()),
        "max_image_bytes": MAX_IMAGE_BYTES,
        "error": model_error,
    }


@app.post("/api/detect")
async def detect(request: Request) -> JSONResponse | dict[str, Any]:
    """Detect supported COCO classes from one JPEG frame.

    Successful responses retain the original frontend contract: detections,
    counts, visibility, frame dimensions, inference time, and device.
    The request body is decoded directly; no multipart form parsing is needed.
    """
    global DEVICE
    started = time.perf_counter()

    if model is None:
        return error_response("Vision model is not ready.", 503)

    raw = await request.body()
    if not raw:
        return error_response("Frame body is empty.", 400)
    if len(raw) > MAX_IMAGE_BYTES:
        return error_response("Frame is larger than the allowed upload size.", 413)

    # Decode directly from the raw JPEG body so the API stays compatible with
    # the frontend's browser-generated Blob upload.
    frame: np.ndarray | None = cv2.imdecode(
        np.frombuffer(raw, np.uint8), cv2.IMREAD_COLOR
    )
    if frame is None:
        return error_response("Frame must be a valid JPEG image.", 400)

    # Keep the request contract stable while retrying CUDA inference on CPU.
    try:
        result = model.predict(frame, verbose=False, conf=0.35, imgsz=640, device=DEVICE)[0]
    except Exception:
        if DEVICE.startswith("cuda"):
            try:
                DEVICE = "cpu"
                result = model.predict(frame, verbose=False, conf=0.35, imgsz=640, device=DEVICE)[0]
            except Exception:
                logger.exception("CUDA inference failed and CPU fallback also failed")
                return error_response("Inference failed. Check the model and runtime.", 500)
        else:
            logger.exception("YOLO inference failed")
            return error_response("Inference failed. Check the model and runtime.", 500)

    names: dict[int, str] = result.names
    detections: list[Detection] = []
    counts: dict[str, int] = {}

    if result.boxes is not None:
        for box in result.boxes:
            class_id = int(box.cls[0])
            confidence = float(box.conf[0])
            label = str(names[class_id])
            if label not in ALLOWED_LABELS:
                continue

            # Preserve the frontend contract as [x1, y1, x2, y2] in frame pixels.
            x1, y1, x2, y2 = [round(float(value), 1) for value in box.xyxy[0]]
            detections.append(
                {
                    "label": label,
                    "confidence": round(confidence, 4),
                    "box": [x1, y1, x2, y2],
                }
            )
            counts[label] = counts.get(label, 0) + 1

    # Report wall-clock request latency in milliseconds for the live dashboard.
    elapsed = (time.perf_counter() - started) * 1000
    return {
        "detections": detections,
        "counts": counts,
        "visibility": visibility_score(frame),
        "frame_width": int(frame.shape[1]),
        "frame_height": int(frame.shape[0]),
        "inference_ms": round(elapsed, 1),
        "device": DEVICE,
    }
