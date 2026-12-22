# VisionGuard

VisionGuard is a construction-site safety dashboard with a live computer-vision loop. It runs a React command center in the browser and a FastAPI service that uses YOLO11 to detect people and vehicles from a webcam feed.

> **Prototype notice:** the live webcam detector is real. Fleet metrics, incidents, analytics, site map, and Safety Agent content are deliberately labelled **Demo Mode** until they are connected to persistent site data and safety rules.

## Project overview

VisionGuard is a construction-site safety monitoring dashboard that combines a
browser-based React interface with a Python vision service. The browser captures
webcam frames, the FastAPI backend runs YOLO11 inference, and the dashboard
renders detections over the live video preview.

## Technology stack

- **Frontend:** React 19, Vite, Recharts, and Lucide icons.
- **Backend:** Python, FastAPI, Uvicorn, and Pydantic-compatible request handling.
- **Vision:** OpenCV frame decoding, NumPy arrays, and Ultralytics YOLO11
  (`yolo11n`) inference.
- **Runtime:** Browser webcam APIs, JPEG frame uploads, and JSON responses.

## System architecture

1. The React page requests camera access and displays the browser webcam stream.
2. The frontend captures a JPEG frame at a controlled interval.
3. The frame is sent to `POST /api/detect` with `Content-Type: image/jpeg`.
4. FastAPI decodes the JPEG with OpenCV and passes the frame to YOLO11.
5. The API filters supported COCO labels and returns detection boxes and metrics.
6. The frontend draws boxes on a canvas and updates latency, FPS, and visibility.

## What it does

- Streams browser webcam frames to the vision API as JPEGs.
- Draws YOLO11 bounding boxes, labels, confidence, inference latency, and AI processing FPS over the live preview.
- Reports API health and a heuristic image-visibility score based on brightness, contrast, and sharpness.
- Provides responsive operations screens for cameras, alerts, events, analytics, map, settings, and a demo safety-agent experience.

The bundled `yolo11n` model detects general COCO classes such as people and vehicles. It does **not** verify helmets, vests, restricted zones, identities, or other PPE policies. Do not use this prototype as the sole safety-control system.

### Live detection versus demo data

- **Live:** the browser webcam stream, JPEG upload loop, YOLO11 detections,
  bounding boxes, inference latency, processing FPS, and visibility score.
- **Demo:** fleet totals, incident records, analytics charts, site-map risk,
  and Safety Agent responses.

Demo labels are intentionally visible throughout the interface so illustrative
operations data cannot be mistaken for a connected safety system.

## Project structure

```text
visionguard/
├── src/                 # React + Vite frontend
├── backend/             # FastAPI + YOLO11 service
│   ├── main.py
│   └── requirements.txt
├── .env.example         # Frontend API URL example
├── package.json
└── start.ps1            # Windows convenience launcher
```

## Requirements

- Node.js 20 or later
- Python 3.10 or later
- A webcam and a modern Chromium-based browser for the live-view feature

CUDA is optional. The API automatically falls back to CPU when CUDA is not available.

## Run locally

### 1. Start the backend

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

On the first run, Ultralytics may download `yolo11n.pt`. The service is ready when `http://127.0.0.1:8000/api/health` returns `"ok": true`.

You can verify readiness from PowerShell:

```powershell
(Invoke-RestMethod http://127.0.0.1:8000/api/health).ok
```

### 2. Start the frontend

In a second terminal from the project root:

```powershell
Copy-Item .env.example .env
npm ci
npm run dev
```

Open the local Vite URL printed in the terminal (normally `http://127.0.0.1:5173`). Open **Overview**, press **Start webcam**, and allow camera access.

`VITE_VISION_API` in `.env` can point the frontend at another API URL. Restart Vite after changing it.

### Environment template

Copy `.env.example` to `.env` before starting Vite. The template contains:

```dotenv
VITE_VISION_API=http://127.0.0.1:8000
```

The value must be the browser-reachable base URL of the FastAPI service. Do not
append `/api/detect`; the frontend adds endpoint paths itself.

### Windows shortcut

From the project root, this starts the backend in a separate PowerShell window and Vite in the current one:

```powershell
Set-ExecutionPolicy -Scope Process Bypass
.\start.ps1
```

## API

- `GET /api/health` — service, device, model, and readiness state.
- `POST /api/detect` — accepts a JPEG request body and returns detections, class counts, image visibility, frame size, latency, and inference device.
- `GET /docs` — interactive FastAPI documentation.

## Future scope

- Train or integrate a custom PPE model for helmets, vests, and restricted-zone
  rules.
- Replace illustrative incident and fleet data with a persistent
  SQLite or PostgreSQL event store.
- Add authenticated site configuration, audit history, and production alert
  routing after the safety-policy model is defined.

### `POST /api/detect` contract

Send the raw JPEG bytes as the request body with
`Content-Type: image/jpeg`. A successful response contains:

```json
{
  "detections": [
    {"label": "person", "confidence": 0.91, "box": [10, 20, 100, 200]}
  ],
  "counts": {"person": 1},
  "visibility": 82,
  "frame_width": 1280,
  "frame_height": 720,
  "inference_ms": 41.2,
  "device": "cpu"
}
```

Each `box` is `[x1, y1, x2, y2]` in input-frame pixels. Error responses retain
the same `detections` and `visibility` fields and add an `error` message.

### Visibility heuristic

The API converts each frame to grayscale and combines three bounded signals:

- **Brightness:** rewards pixels near the target midpoint and penalizes very
  dark or washed-out frames.
- **Contrast:** rewards a wider grayscale distribution.
- **Sharpness:** uses the variance of the Laplacian to estimate edge definition.

The result is clamped to a 20–100 score for display. It is a visibility hint,
not a calibrated safety or image-quality certification.

## Configuration and safety notes

- `VISIONGUARD_ALLOWED_ORIGINS` is an optional comma-separated environment variable for API CORS origins. By default, only local Vite addresses are accepted.
- Model weights, virtual environments, build output, environment files, caches, and operating-system files are ignored by Git.
- The visibility score is a UI signal, not a calibrated safety measurement.
