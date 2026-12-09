# ProductMind AI — AI Product Manager Copilot

### *End-to-End Evidence-Driven Product Intelligence, Prioritization & PRD Execution Platform*

[![React 19](https://img.shields.io/badge/Frontend-React_19_+_Vite-61DAFB?logo=react&logoColor=white)](https://react.dev/)
[![FastAPI](https://img.shields.io/badge/Backend-FastAPI_(Python_3.11+)-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![MongoDB Atlas](https://img.shields.io/badge/Database-MongoDB_Atlas-47A248?logo=mongodb&logoColor=white)](https://www.mongodb.com/)
[![AI Routing](https://img.shields.io/badge/AI-Google_Gemini_+_Groq_(SSE_Streaming)-8B5CF6)](https://aistudio.google.com/)
[![Live Demo](https://img.shields.io/badge/Live-Vercel_+_AWS_EC2-000000?logo=vercel&logoColor=white)](https://product-mind-ai-kappa.vercel.app/)

> **ProductMind AI** transforms raw customer feedback and product usage telemetry into clustered feature opportunities, algorithmic 6-factor priority rankings, validated 13-section PRDs, interactive roadmaps, and grounded conversational intelligence — all governed by multi-tenant workspaces and module-level IAM access control.

---

## 🌐 Live Production Architecture

- **Frontend (SPA):** Hosted on **Vercel** (`https://product-mind-ai-kappa.vercel.app`)
- **Backend + AI Orchestration:** Hosted on **AWS EC2 (Amazon Linux)** behind **Nginx** (HTTPS via Let's Encrypt, `proxy_buffering off` for SSE streaming) and `systemd`
- **Database:** **MongoDB Atlas** (multi-tenant workspace-isolated collections)

```mermaid
flowchart LR
    U["Product Team / Employees<br/>(React 19 + Vite on Vercel)"] -->|HTTPS + JWT + SSE| N["Nginx Reverse Proxy<br/>(AWS EC2 · SSL)"]
    N --> F["FastAPI Backend<br/>(Uvicorn + systemd)"]
    F -->|MongoDB Motor| DB[("MongoDB Atlas")]
    F -->|"PRD Studio & Feature Aggregation"| G["Google Gemini<br/>(gemini-3.5-flash-lite)"]
    F -->|"AI Copilot, Feedback & Prioritization"| Q["Groq Cloud<br/>(qwen/qwen3.8-27b)"]
    G <-->|"Auto 429 / 503 Failover"| Q
```

---

## ✨ Core Modules & Capabilities

| Module | Route | What It Does |
| :--- | :--- | :--- |
| **1. Auth & Workspaces** | `/signin`, `/signup` | JWT access + refresh token rotation, multi-tenant workspaces, and workspace switching/creation/deletion. |
| **2. Workspace IAM Access** | `/iam-access` | Per-workspace employee management with module-level permission toggles (`dashboard`, `analytics`, `feedback`, `aggregation`, `prioritization`, `prd`, `roadmap`, `copilot`, `reports`, `iam`) enforced on both React routes and FastAPI endpoints (`403 Forbidden`). |
| **3. Dashboard** | `/` | Workspace KPI overview, recent signals, and quick navigation across the product lifecycle. |
| **4. Product Analytics** | `/analytics` | CSV/JSON telemetry ingestion with interactive column mapping, daily rollups, feature usage metrics, and multi-step funnel evaluation. |
| **5. Feedback Explorer & AI Insights** | `/feedback`, `/insights` | Manual and batch CSV/JSON feedback ingestion with background AI classification (sentiment, urgency, category, pain points, and extracted themes). |
| **6. Feature Request Aggregation** | `/aggregation` | Semantic AI clustering of feature requests into consolidated feature groups with unique customer counts, top pain-point quotes, duplicate detection, and cluster merging. |
| **7. Feature Prioritization Matrix** | `/prioritization` | Evidence-based **6-Factor Composite Scoring Engine** with Table, Card, and Kanban views, backend search, factor breakdowns, team notes, and 1-click PRD promotion. |
| **8. PRD Studio** | `/prd-generator` | Dual-pane **13-section PRD authoring engine** with parallel SSE stage streaming, Given-When-Then User Story Studio, 6-category Quality Audit, single-section AI regeneration, `.md` / Print-PDF export, and Draft → Review → Approved/Locked lifecycle. |
| **9. Roadmap & Release Readiness** | `/roadmap`, `/release-readiness` | Delivery timeline planning, PRD promotion to roadmap, and Go/No-Go release readiness tracking. |
| **10. AI Copilot** | `/copilot` | Token-streaming (`SSE`) conversational PM assistant with persistent session history, grounded in live workspace feedback, clusters, scores, and PRDs. |
| **11. Extended Suite** | `/personas`, `/experiments`, `/competitors`, `/journey`, `/reports`, `/history` | Customer Personas, Experiment Lab, Competitor Intelligence, Customer Journey Mapping, Saved Reports, and Workspace Audit History. |

---

## 🧠 Multi-Model AI Routing & Streaming Engine

ProductMind AI routes each AI workload to the best-fit free-tier provider with **automatic cross-provider failover** (`429` rate limit, `503` high demand, or timeout):

| Agent / Feature | Primary Provider & Model | Optimization |
| :--- | :--- | :--- |
| **PRD Studio (`product_planning`)** | Google Gemini (`gemini-3.5-flash-lite`) | 4 independent PRD stages run concurrently via `asyncio.gather` and stream progressively over `POST /api/v1/ai/planning/generate/stream`. |
| **Feature Aggregation (`feature_intelligence`)** | Google Gemini (`gemini-3.5-flash-lite`) | Single-pass clustering (`BATCH_CHUNK_SIZE=30`) so duplicate customer requests across a workspace merge accurately. |
| **AI Copilot (`copilot`)** | Groq (`qwen/qwen3.8-27b`) | Token-by-token SSE streaming (`POST /api/v1/copilot/chat/stream`) with `reasoning_effort="none"` and intent-first DB skipping for fast TTFT. |
| **Feedback Intelligence (`feedback_intelligence`)** | Groq (`qwen/qwen3.8-27b`) | Background worker queue classifying incoming feedback records automatically. |
| **Prioritization (`prioritization`)** | Groq (`qwen/qwen3.8-27b`) | Deterministic 6-factor math combined with AI rationale, benefits, and delay risks. |

---

## ⚖️ 6-Factor Prioritization Formula

The Feature Prioritization Matrix ranks features on a `0–100` composite scale:

$$\text{Composite Score} = 0.25\,\text{Demand} + 0.20\,\text{Urgency} + 0.20\,\text{Business Impact} + 0.15\,\text{Strategic Alignment} + 0.10\,\text{Sentiment} + 0.10\,\text{Usage Impact}$$

---

## 📁 Project Structure

```text
ProductMind-Ai-/
├── backend/
│   ├── app/
│   │   ├── ai/
│   │   │   ├── agents/                 # feature_intelligence, feedback_intelligence, prioritization, product_planning
│   │   │   ├── orchestrator/           # End-to-end AI pipeline orchestrator
│   │   │   ├── providers/              # base.py, gemini.py, groq.py (text, structured, astream_text)
│   │   │   ├── config.py               # Per-agent provider/model routing (for_agent / for_provider)
│   │   │   └── llm_service.py          # Unified LLMService with 429/503/timeout failover & stream_chat
│   │   ├── api/
│   │   │   ├── v1/endpoints/           # auth, workspaces (+ IAM), feedback, analytics, feature_ai,
│   │   │   │                           # prioritization_ai, planning_ai, copilot, roadmap, reports, search
│   │   │   ├── dependencies.py         # FastAPI DI & agent-scoped LLMService wiring
│   │   │   └── workspace_access.py     # Multi-tenant membership + IAM module enforcement
│   │   ├── core/                       # config.py, enums.py, iam.py, security.py
│   │   ├── database/                   # MongoDB Motor connection & collection registry
│   │   ├── models/                     # Pydantic v2 domain models
│   │   ├── repositories/               # Tenant-isolated MongoDB repositories
│   │   ├── schemas/                    # Request/Response DTOs
│   │   └── services/                   # Copilot, Roadmap, and background AI workers
│   ├── data/seed_data.json             # Sample seed dataset
│   ├── scripts/                        # init_db.py & seed_db.py
│   └── requirements.txt
│
├── src/
│   ├── components/                     # AppShell, Sidebar, TopNavbar, ModuleAccessGuard, common UI
│   ├── context/                        # AuthContext, WorkspaceContext (with IAM permissions), ThemeContext, AppContext
│   ├── pages/                          # Dashboard, Analytics, Feedback, Aggregation, Prioritization,
│   │                                   # PRDGeneratorPage, Roadmap, Copilot, IamAccessPage, etc.
│   ├── services/api/                   # apiClient, sseClient, authService, workspaceService, prdService, copilotService, etc.
│   └── tests/                          # Vitest + React Testing Library test suites
│
├── .vercelignore                       # Excludes local .env and backend/ from Vercel uploads
├── package.json
└── README.md
```

---

## 🚀 Local Development Setup

### Prerequisites
- **Node.js** `18+`
- **Python** `3.11+`
- **MongoDB Atlas** URI + **Groq API Key** + **Google Gemini API Key**

### 1. Backend (FastAPI)
```bash
cd backend
python -m venv venv
# Windows: venv\Scripts\activate  |  macOS/Linux: source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
# Fill in MONGODB_URI, GROQ_API_KEY, GOOGLE_API_KEY in backend/.env

uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```
API docs available at `http://127.0.0.1:8000/docs`.

### 2. Frontend (React + Vite)
```bash
# From project root
npm install
# Create .env with: VITE_API_BASE_URL=http://127.0.0.1:8000
npm run dev
```
App runs at `http://localhost:5173`.

---

## 🧪 Scripts & Verification

```bash
# Frontend lint, unit tests, and production build
npm run lint
npm test
npm run build
```

---

## 📄 License
MIT License. Built for **ProductMind AI**.
