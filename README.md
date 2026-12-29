<div align="center">

# 🏙️ CityBrain — Smart Civic Grievance & Dispatch Network

**AI-Powered Semantic Civic Triage, Live Evidence Capture & Municipal Command Platform**

[![Live Demo](https://img.shields.io/badge/Vercel-Live%20Production-000000?style=for-the-badge&logo=vercel)](https://city-brainn.vercel.app/)
[![FastAPI](https://img.shields.io/badge/FastAPI-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![scikit-learn](https://img.shields.io/badge/Semantic%20NLP-TF--IDF-F7931E?style=for-the-badge&logo=scikit-learn&logoColor=white)](https://scikit-learn.org/)
[![SQLite](https://img.shields.io/badge/SQLite-WAL%20Mode-003B57?style=for-the-badge&logo=sqlite&logoColor=white)](https://www.sqlite.org/)

🔗 **Live Production Website:** **[https://city-brainn.vercel.app/](https://city-brainn.vercel.app/)**

</div>

---

## ✨ Key Features

- 🧠 **Own Semantic NLP Scoring Engine (No External AI APIs):** Evaluates complaints by **meaning** across 6 weighted risk dimensions using dual TF-IDF (word + character n-grams) and cosine similarity, outputting a `0–100` score, priority (`CRITICAL`, `HIGH`, `MEDIUM`, `LOW`), SLA, and automatic department routing.
- 📷 **Live Evidence Capture:** Built-in live camera photo & video capture with privacy auto-masking (no static file uploads).
- 👤 **Citizen Portal:** File grievances, track live status by `CB-XXXXXX` UID, explore the **Public GIS Command Map**, read **Public Notices**, and view **Live Citizen Dispatches**.
- 🔐 **Admin Command Portal:** Authenticated municipal official dashboard (`POST /api/auth/login`) to review prioritized queues, **`⚡ Approve`** (`Assigned`), and **`✅ Resolve`** (`Resolved`) complaints in real time.

---

## 🏗️ System Architecture

```mermaid
flowchart LR
    C[👤 Citizen Portal] -->|POST /api/analyze| NLP[🧠 Dual TF-IDF Semantic Engine]
    C -->|POST /complaints| API[⚡ FastAPI Backend]
    A[🔐 Admin Portal] -->|PATCH /api/complaints/uid| API
    API <--> DB[(🗄️ SQLite WAL DB)]
    API -->|GET /api/alerts| C
    API -->|GET /complaints| GIS[🗺️ Public GIS Map]
```

---

## 📊 Semantic Priority Scoring Model

| Dimension | Weight | What It Understands |
|---|---|---|
| **Life & Physical Safety** | `35%` | Live wires, fire/gas leaks, structural collapse, open manholes, injuries |
| **Essential Utility Disruption** | `20%` | Burst water pipelines, power blackouts, blocked roads/drains |
| **Scale & Population Impact** | `15%` | Entire colonies/wards, main roads, bus stands, markets |
| **Vulnerability & Context** | `15%` | Schools, children, hospitals, elderly, food markets |
| **Urgency & Escalation** | `10%` | Active/worsening hazards vs. prolonged unresolved issues |
| **Public Health & Environment** | `5%` | Raw sewage, stench, rotting waste, disease vectors |

- **72–100:** `CRITICAL` (`< 30 Minutes` SLA)
- **48–71:** `HIGH` (`2–6 Hours` SLA)
- **25–47:** `MEDIUM` (`24–48 Hours` SLA)
- **0–24:** `LOW` (`3–5 Days` SLA)

---

## 🚀 Run Locally

### 1. Start the Backend (`http://localhost:8000`)
```powershell
pip install -r requirements.txt
python -m uvicorn main:app --host 0.0.0.0 --port 8000 --app-dir backend
```

### 2. Start the Frontend (`http://localhost:3000`)
```powershell
python -m http.server 3000 --directory "front end"
```

---

## ☁️ Deploy to Vercel (Full-Stack)
```powershell
vercel --prod --yes
```
Configured via [vercel.json](vercel.json) to serve `front end/` as static assets and `backend/main.py` as `@vercel/python` serverless functions.
