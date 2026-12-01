# DISASTERA AI

**Tagline:** *From Disaster Data to Intelligent Emergency Action.*

DISASTERA AI is an end-to-end, agentic AI-powered disaster assessment and emergency response platform. It ingests satellite imagery, UAV/drone images and video, and GIS datasets; runs multimodal object detection and before/after damage estimation; projects detections into real-world WGS84 coordinates using camera intrinsics and affine GeoTransforms; correlates nearby hospitals, shelters, and road accessibility; and coordinates seven specialized AI agents under mandatory human command supervision.

---

## Implemented Architecture & Features

- **Landing Page & Command Centre Dashboard**: Dark aerospace-inspired UI with 7 live KPI metrics, embedded interactive GIS map, agent execution panel, severity breakdown, and recent mission activity.
- **Data Upload & Ingestion**: Multipart upload supporting `JPG`, `JPEG`, `PNG`, `TIFF`, `MP4`, `MOV`, `GeoJSON`, and `CSV` (up to 50 MB) with SHA-256 checksums, optional UAV GNSS/gimbal metadata, and live upload progress.
- **AI Image & Video Analysis Workspace**: Interactive SVG bounding boxes (`person`, `vehicle`, `building`, `road`, `flood_region`), clickable detection inspector, before/after comparison slider, frame scrubber, and explicit decision-support safeguards.
- **1 + 7 Multi-Agent Orchestrator (`server/orchestrator.ts`)**:
  1. `Data Collection Agent` — File validation & metadata extraction
  2. `Computer Vision Agent` — Gemini Vision (`gemini-4-hydrogen`) detection or clearly labeled `SIMULATED` demonstration mode
  3. `Damage Assessment Agent` — Pre/post change evaluation across 5 cautious severity tiers
  4. `Georeferencing Agent` — Pinhole camera + Euler orientation (`yaw`, `pitch`, `roll`) and satellite GeoTransform solver (marks absent-metadata detections `unlocated`)
  5. `Geospatial Intelligence Agent` — Haversine proximity analysis to hospitals, shelters, and flooded road segments
  6. `Emergency Response Agent` — Explainable prioritized response plans with uncertainty disclosures and human approval state
  7. `Report Generation Agent` — Mission briefing synthesis & multi-format exports
- **Georeferencing Engine & Accuracy Audit (`src/lib/georeferencing.ts`)**: Computes ground projection and evaluates Mean Positional Error (targeting `<= 10.0m`) strictly against ground-truth reference coordinates when provided.
- **Interactive Disaster Map (`src/components/DisasterMapView.tsx`)**: Leaflet + OpenStreetMap view with layer toggles, class/severity filters, search, and detailed inspection popups.
- **Emergency Response Planner (`src/components/PlannerView.tsx`)**: Human-in-the-loop verification (`Approve Assessment`, `Escalate`, `Dismiss`) with audit logging.
- **Analytics & Reports (`src/components/AnalyticsReportsView.tsx`)**: Recharts bar/pie/area visualizations and downloadable **PDF**, **CSV**, and **GeoJSON** exports.
- **Chennai Urban Flood Assessment – Demonstration Mission**: Seeded end-to-end flood scenario launchable without API keys.

---

## Quick Start

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment variables** (optional for live Gemini Vision; demo mode works out-of-the-box)
   Copy `.env.example` to `.env` and set `GEMINI_API_KEY` if you want live multimodal vision inference on newly uploaded images.

3. **Run unit tests**
   ```bash
   npx --yes tsx --test src/lib/georeferencing.test.ts src/lib/analytics.test.ts
   ```

4. **Start the full-stack server (port 3000)**
   ```bash
   npm run dev
   ```

5. **Production build & start**
   ```bash
   npm run build
   npm run start
   ```

---

## Backend REST API

- `GET /api/health` — Server and Gemini configuration status
- `GET /api/auth/session`, `POST /api/auth/login` — Role-based operator session (`Commander`, `Analyst`, `Viewer`)
- `GET /api/missions`, `POST /api/missions`, `GET /api/missions/:id` — Mission lifecycle & full data bundle
- `POST /api/upload`, `GET /api/files/:id` — Validated file ingestion and confined file retrieval
- `POST /api/analyze/:missionId`, `GET /api/analyze/:missionId/status` — Trigger and monitor the 7-agent orchestrator
- `GET /api/detections/:missionId`, `GET /api/geojson/:missionId` — Detections and RFC 7946 GeoJSON FeatureCollection
- `GET /api/agents/status`, `GET /api/agents/executions/:missionId` — Agent definitions, live task status, and handoffs
- `GET /api/recommendations/:missionId`, `PATCH /api/recommendations/:id/verify` — Human verification workflow
- `GET /api/reports/:missionId`, `POST /api/reports/:missionId/generate`, `GET /api/reports/:missionId/export/:format` — Report synthesis and CSV/GeoJSON export
- `POST /api/demo/launch` — Launch live replay of the Chennai Urban Flood Assessment demonstration mission
- `GET /api/audit-logs` — Operations and verification audit trail
