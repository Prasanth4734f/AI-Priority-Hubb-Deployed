"""
CityBrain Full Production Backend API (FastAPI + SQLite + Own Semantic NLP Engine).
Connects all Citizen Portal and Admin Portal workspaces with real-time persistence,
HMAC token authentication, PII masking, live alerts, notices, and analytics.
"""

import hashlib
import hmac
import json
import os
import secrets
import sqlite3
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, field_validator

from semantic_engine import engine

DB_PATH = Path("/tmp/citybrain.db") if os.environ.get("VERCEL") else (Path(__file__).parent / "citybrain.db")
SECRET_KEY = os.environ.get("CITYBRAIN_SECRET", secrets.token_hex(32))
ADMIN_USER = os.environ.get("CITYBRAIN_ADMIN_USER", "admin")
ADMIN_PASS = os.environ.get("CITYBRAIN_ADMIN_PASS", "citybrain2026")

MAX_MEDIA_ITEMS = 5
MAX_MEDIA_CHARS = 2_500_000

app = FastAPI(title="CityBrain Full Backend", version="2.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["*"],
)


def get_conn() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH, timeout=15.0)
    conn.execute("PRAGMA journal_mode=WAL;")
    return conn


def init_db() -> None:
    with get_conn() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS complaints (
                uid TEXT PRIMARY KEY,
                name TEXT,
                phone TEXT,
                email TEXT,
                complaint TEXT NOT NULL,
                category TEXT,
                lat REAL,
                lng REAL,
                address TEXT,
                images TEXT,
                videos TEXT,
                priority TEXT,
                priority_score INTEGER,
                department TEXT,
                status TEXT,
                assigned_officer TEXT,
                resolution_notes TEXT,
                triage_result TEXT,
                created_at TEXT,
                updated_at TEXT
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS notices (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                department TEXT NOT NULL,
                priority TEXT NOT NULL,
                content TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS alerts (
                id TEXT PRIMARY KEY,
                uid TEXT,
                message TEXT NOT NULL,
                channel TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
            """
        )
        # Seed default notices if empty
        count = conn.execute("SELECT COUNT(*) FROM notices").fetchone()[0]
        if count == 0:
            now = datetime.now(timezone.utc).isoformat()
            defaults = [
                ("NOT-001", "Water Pipeline Maintenance", "Water Supply & Sewerage Board", "HIGH",
                 "Water Supply Board will execute scheduled infrastructure maintenance on 5th Ave from 10:00 PM to 4:00 AM. Low pressure expected.", now),
                ("NOT-002", "24/7 Mobile Emergency Ambulance Fleet", "Emergency Healthcare & Ambulance Services", "HIGH",
                 "Rapid-response ambulance units are stationed at Central Bus Stand and Sector 4 Clinic for immediate dispatch.", now),
                ("NOT-003", "Monsoon Road Safety & Pothole Repair Blitz", "Public Works Department (PWD)", "HIGH",
                 "PWD rapid action teams are resurfacing high-traffic corridors this weekend. Citizens can report road craters directly with GPS coordinates.", now),
            ]
            conn.executemany(
                "INSERT INTO notices (id, title, department, priority, content, created_at) VALUES (?, ?, ?, ?, ?, ?)",
                defaults,
            )
        conn.commit()


init_db()


def safe_json_loads(raw: Optional[str], default: Any) -> Any:
    if not raw:
        return default
    try:
        return json.loads(raw)
    except (json.JSONDecodeError, TypeError):
        return default


def mask_pii(item: Dict[str, Any]) -> Dict[str, Any]:
    phone = item.get("phone") or ""
    email = item.get("email") or ""
    item["phone"] = f"***{phone[-4:]}" if len(phone) >= 4 else "***"
    if "@" in email:
        local, domain = email.split("@", 1)
        item["email"] = f"{local[:2]}***@{domain}"
    else:
        item["email"] = "***"
    return item


def sign_token(username: str) -> str:
    sig = hmac.new(SECRET_KEY.encode(), username.encode(), hashlib.sha256).hexdigest()
    return f"{username}.{sig}"


def verify_admin(authorization: Optional[str] = Header(None)) -> str:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Admin authentication required")
    token = authorization.split(" ", 1)[1].strip()
    if "." not in token:
        raise HTTPException(status_code=401, detail="Invalid token")
    username, sig = token.split(".", 1)
    expected = hmac.new(SECRET_KEY.encode(), username.encode(), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(sig, expected):
        raise HTTPException(status_code=401, detail="Invalid or expired token")
    return username


class LoginRequest(BaseModel):
    username: str = Field(..., min_length=1, max_length=64)
    password: str = Field(..., min_length=1, max_length=128)


class AnalyzeRequest(BaseModel):
    complaint: str = Field(..., min_length=1, max_length=5000)
    category: Optional[str] = Field("", max_length=100)
    address: Optional[str] = Field("", max_length=300)


class ComplaintCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    phone: str = Field(..., min_length=5, max_length=30)
    email: str = Field(..., min_length=5, max_length=150)
    complaint: str = Field(..., min_length=8, max_length=5000)
    category: Optional[str] = Field("General", max_length=100)
    lat: Optional[float] = Field(None, ge=-90, le=90)
    lng: Optional[float] = Field(None, ge=-180, le=180)
    address: Optional[str] = Field("Location Recorded", min_length=3, max_length=300)
    images: Optional[List[str]] = Field(default_factory=list)
    videos: Optional[List[str]] = Field(default_factory=list)

    @field_validator("images", "videos")
    @classmethod
    def validate_media(cls, v: Optional[List[str]]) -> List[str]:
        items = v or []
        if len(items) > MAX_MEDIA_ITEMS:
            raise ValueError(f"Maximum {MAX_MEDIA_ITEMS} media items allowed.")
        for item in items:
            if len(item) > MAX_MEDIA_CHARS:
                raise ValueError("Media item exceeds maximum allowed size.")
        return items


class ComplaintUpdate(BaseModel):
    status: Optional[str] = Field(None, max_length=50)
    assigned_officer: Optional[str] = Field(None, max_length=120)
    resolution_notes: Optional[str] = Field(None, max_length=2000)
    priority: Optional[str] = Field(None, max_length=20)
    department: Optional[str] = Field(None, max_length=120)


class NoticeCreate(BaseModel):
    title: str = Field(..., min_length=3, max_length=200)
    department: str = Field(..., min_length=2, max_length=120)
    priority: str = Field("HIGH", max_length=20)
    content: str = Field(..., min_length=5, max_length=2000)


@app.get("/api/health")
def health() -> Dict[str, Any]:
    return {"status": "ok", "engine": "CityBrain Own Semantic NLP", "mode": "backend", "version": "2.0.0"}


@app.post("/api/admin/login")
@app.post("/api/auth/login")
def admin_login(req: LoginRequest) -> Dict[str, Any]:
    if req.username.strip() != ADMIN_USER or req.password != ADMIN_PASS:
        raise HTTPException(status_code=401, detail="Invalid official credentials")
    return {
        "token": sign_token(req.username.strip()),
        "username": req.username.strip(),
        "role": "Municipal Official",
    }


@app.post("/api/auth/logout")
def admin_logout() -> Dict[str, Any]:
    return {"status": "ok", "message": "Logged out"}


@app.post("/api/analyze")
def analyze_complaint(req: AnalyzeRequest) -> Dict[str, Any]:
    return engine.analyze(req.complaint, req.category or "", req.address or "")


@app.post("/api/complaints")
@app.post("/complaints")
def create_complaint(payload: ComplaintCreate) -> Dict[str, Any]:
    uid = f"CB-{uuid.uuid4().hex[:6].upper()}"
    semantic = engine.analyze(payload.complaint, payload.category or "", payload.address or "")
    now = datetime.now(timezone.utc).isoformat()

    triage_result = {
        "root_issue": f"{semantic['department']} Operational Maintenance",
        "recommended_department": semantic["department"],
        "priority": semantic["priority"],
        "priority_score": semantic["score"],
        "explanation": semantic["explanation"],
        "sla": semantic["sla"],
        "dimensions": semantic["dimensions"],
        "complications": [],
    }

    try:
        with get_conn() as conn:
            conn.execute(
                """
                INSERT INTO complaints (
                    uid, name, phone, email, complaint, category, lat, lng, address,
                    images, videos, priority, priority_score, department, status,
                    assigned_officer, resolution_notes, triage_result, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    uid, payload.name.strip(), payload.phone.strip(), payload.email.strip(),
                    payload.complaint.strip(), payload.category, payload.lat, payload.lng,
                    payload.address, json.dumps(payload.images or []), json.dumps(payload.videos or []),
                    semantic["priority"], semantic["score"], semantic["department"],
                    "Pending Review", "Pending Field Officer Assignment", "",
                    json.dumps(triage_result), now, now,
                ),
            )
            conn.execute(
                "INSERT INTO alerts (id, uid, message, channel, created_at) VALUES (?, ?, ?, ?, ?)",
                (f"ALT-{uuid.uuid4().hex[:6].upper()}", uid,
                 f"[{semantic['priority']} {semantic['score']}/100] New grievance {uid} routed to {semantic['department']}.",
                 "SMS & WhatsApp Gateway", now),
            )
            conn.commit()
    except sqlite3.Error as exc:
        raise HTTPException(status_code=500, detail="Database write error") from exc

    return {
        "uid": uid, "name": payload.name.strip(), "complaint": payload.complaint.strip(),
        "category": payload.category, "lat": payload.lat, "lng": payload.lng,
        "address": payload.address, "priority": semantic["priority"],
        "priority_score": semantic["score"], "department": semantic["department"],
        "status": "Pending Review", "assigned_officer": "Pending Field Officer Assignment",
        "triage_result": triage_result, "created_at": now, "updated_at": now,
    }


@app.get("/api/complaints")
@app.get("/complaints")
def list_complaints(authorization: Optional[str] = Header(None)) -> Dict[str, Any]:
    is_admin = False
    if authorization and authorization.startswith("Bearer "):
        try:
            verify_admin(authorization)
            is_admin = True
        except HTTPException:
            is_admin = False

    try:
        with get_conn() as conn:
            conn.row_factory = sqlite3.Row
            rows = conn.execute(
                "SELECT * FROM complaints ORDER BY priority_score DESC, created_at DESC"
            ).fetchall()
    except sqlite3.Error as exc:
        raise HTTPException(status_code=500, detail="Database read error") from exc

    results = []
    for r in rows:
        item = dict(r)
        item["images"] = safe_json_loads(item.get("images"), [])
        item["videos"] = safe_json_loads(item.get("videos"), [])
        item["triage_result"] = safe_json_loads(item.get("triage_result"), {})
        results.append(item if is_admin else mask_pii(item))
    return {"complaints": results}


@app.get("/api/complaints/{uid}")
@app.get("/complaints/{uid}")
def get_complaint(uid: str, authorization: Optional[str] = Header(None)) -> Dict[str, Any]:
    is_admin = False
    if authorization and authorization.startswith("Bearer "):
        try:
            verify_admin(authorization)
            is_admin = True
        except HTTPException:
            is_admin = False

    try:
        with get_conn() as conn:
            conn.row_factory = sqlite3.Row
            row = conn.execute(
                "SELECT * FROM complaints WHERE uid = ?", (uid.strip().upper(),)
            ).fetchone()
    except sqlite3.Error as exc:
        raise HTTPException(status_code=500, detail="Database read error") from exc

    if not row:
        raise HTTPException(status_code=404, detail="Complaint not found")

    item = dict(row)
    item["images"] = safe_json_loads(item.get("images"), [])
    item["videos"] = safe_json_loads(item.get("videos"), [])
    item["triage_result"] = safe_json_loads(item.get("triage_result"), {})
    return item if is_admin else mask_pii(item)


@app.patch("/api/complaints/{uid}")
def update_complaint(uid: str, patch: ComplaintUpdate, admin: str = Depends(verify_admin)) -> Dict[str, Any]:
    now = datetime.now(timezone.utc).isoformat()
    clean_uid = uid.strip().upper()
    try:
        with get_conn() as conn:
            conn.row_factory = sqlite3.Row
            row = conn.execute("SELECT * FROM complaints WHERE uid = ?", (clean_uid,)).fetchone()
            if not row:
                raise HTTPException(status_code=404, detail="Complaint not found")
            current = dict(row)
            new_status = patch.status or current["status"]
            new_officer = patch.assigned_officer or current["assigned_officer"]
            new_notes = patch.resolution_notes if patch.resolution_notes is not None else current["resolution_notes"]
            new_prio = patch.priority or current["priority"]
            new_dept = patch.department or current["department"]

            conn.execute(
                """
                UPDATE complaints
                SET status = ?, assigned_officer = ?, resolution_notes = ?, priority = ?, department = ?, updated_at = ?
                WHERE uid = ?
                """,
                (new_status, new_officer, new_notes, new_prio, new_dept, now, clean_uid),
            )
            conn.execute(
                "INSERT INTO alerts (id, uid, message, channel, created_at) VALUES (?, ?, ?, ?, ?)",
                (f"ALT-{uuid.uuid4().hex[:6].upper()}", clean_uid,
                 f"Update on {clean_uid}: Status changed to '{new_status}' (Officer: {new_officer}) by {admin}.",
                 "SMS & WhatsApp Gateway", now),
            )
            conn.commit()
    except sqlite3.Error as exc:
        raise HTTPException(status_code=500, detail="Database update error") from exc

    return {"uid": clean_uid, "status": new_status, "assigned_officer": new_officer, "updated_at": now}


@app.get("/api/notices")
@app.get("/notices")
def list_notices() -> List[Dict[str, Any]]:
    with get_conn() as conn:
        conn.row_factory = sqlite3.Row
        rows = conn.execute("SELECT * FROM notices ORDER BY created_at DESC").fetchall()
    return [dict(r) for r in rows]


@app.post("/api/notices")
def create_notice(notice: NoticeCreate, admin: str = Depends(verify_admin)) -> Dict[str, Any]:
    nid = f"NOT-{uuid.uuid4().hex[:6].upper()}"
    now = datetime.now(timezone.utc).isoformat()
    with get_conn() as conn:
        conn.execute(
            "INSERT INTO notices (id, title, department, priority, content, created_at) VALUES (?, ?, ?, ?, ?, ?)",
            (nid, notice.title, notice.department, notice.priority, notice.content, now),
        )
        conn.commit()
    return {"id": nid, "title": notice.title, "department": notice.department, "priority": notice.priority, "content": notice.content, "created_at": now}


@app.get("/api/alerts")
def list_alerts() -> List[Dict[str, Any]]:
    with get_conn() as conn:
        conn.row_factory = sqlite3.Row
        rows = conn.execute("SELECT * FROM alerts ORDER BY created_at DESC LIMIT 30").fetchall()
    return [dict(r) for r in rows]


@app.get("/api/stats")
def get_stats() -> Dict[str, Any]:
    with get_conn() as conn:
        rows = conn.execute("SELECT priority, status, department FROM complaints").fetchall()
    total = len(rows)
    return {
        "total": total,
        "critical": sum(1 for r in rows if r[0] == "CRITICAL"),
        "high": sum(1 for r in rows if r[0] == "HIGH"),
        "medium": sum(1 for r in rows if r[0] == "MEDIUM"),
        "low": sum(1 for r in rows if r[0] == "LOW"),
        "resolved": sum(1 for r in rows if r[1] == "Resolved"),
        "pending": sum(1 for r in rows if r[1] != "Resolved"),
    }
