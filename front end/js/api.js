/**
 * CityBrain Unified API Client (v2.1)
 * Supports FastAPI backend and offline localStorage fallback with Anti-Duplicate verification.
 */

const API_BASE = (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1") && window.location.port !== "8000"
  ? "http://localhost:8000"
  : window.location.origin;

const STORAGE_KEY = "citybrain_complaints_v2";
const NOTICES_KEY = "citybrain_notices_v2";

const INITIAL_DEMO_COMPLAINTS = [
  {
    uid: "CB-1092F1",
    name: "Sarah Jenkins",
    phone: "+1 555-019-2834",
    email: "sarah.j@example.com",
    complaint: "Major water pipe burst near central market intersection flooding pedestrian walkway.",
    category: "Water",
    lat: 37.7749,
    lng: -122.4194,
    address: "Market St & 5th Ave, Central District",
    images: ["https://images.unsplash.com/photo-1544717305-2782549b5136?auto=format&fit=crop&w=400&q=80"],
    videos: [],
    priority: "HIGH",
    department: "Water Supply & Sewerage Board",
    status: "In Progress",
    validity: "Verified Valid",
    assigned_officer: "Eng. Robert Thorne",
    created_at: "2026-11-01T08:15:00"
  },
  {
    uid: "CB-8491C2",
    name: "Marcus Vance",
    phone: "+1 555-014-8821",
    email: "m.vance@example.com",
    complaint: "Ambulance service for downtown clinic delayed by over 45 minutes during cardiac emergency.",
    category: "Ambulance",
    lat: 37.7833,
    lng: -122.4167,
    address: "42 Pine Street, Downtown",
    images: [],
    videos: [],
    priority: "HIGH",
    department: "Emergency Healthcare & Ambulance Services",
    status: "Submitted",
    validity: "Verified Valid",
    assigned_officer: "Dr. Angela Reyes (Dispatch Lead)",
    created_at: "2026-11-02T03:40:00"
  },
  {
    uid: "CB-3718A9",
    name: "Priya Sharma",
    phone: "+1 555-018-9943",
    email: "priya.s@example.com",
    complaint: "Deep dangerous pothole damaging vehicles on eastbound lane of Park Avenue.",
    category: "Roads",
    lat: 37.7690,
    lng: -122.4467,
    address: "Park Ave near Elm St",
    images: [],
    videos: [],
    priority: "HIGH",
    department: "Public Works Department (PWD)",
    status: "Resolved",
    validity: "Verified Valid",
    assigned_officer: "Officer David Cole",
    created_at: "2026-10-30T14:22:00"
  }
];

const INITIAL_DEMO_NOTICES = [
  {
    id: "NOT-881",
    title: "Scheduled Water Pipeline Maintenance in Central Ward",
    content: "Water Supply Board will execute scheduled infrastructure maintenance on 5th Ave from 10:00 PM to 4:00 AM. Low pressure expected.",
    department: "Water Supply & Sewerage Board",
    urgency: "Alert",
    category: "Water",
    created_at: "2026-11-02T06:00:00"
  },
  {
    id: "NOT-742",
    title: "24/7 Mobile Emergency Ambulance Fleet Deployed",
    content: "Four new rapid-response paramedic mobile units have been stationed near Civic Center to cut emergency transit times by 40%.",
    department: "Emergency Healthcare & Ambulance Services",
    urgency: "Info",
    category: "Healthcare",
    created_at: "2026-11-01T12:00:00"
  },
  {
    id: "NOT-509",
    title: "Monsoon Road Safety & Pothole Repair Blitz",
    content: "PWD rapid action teams are resurfacing high-traffic corridors this weekend. Citizens can report road craters directly with GPS coordinates.",
    department: "Public Works Department (PWD)",
    urgency: "Info",
    category: "Roads",
    created_at: "2026-10-31T09:30:00"
  }
];

class CityBrainAPI {
  constructor() {
    this.isBackendOnline = false;
    this.adminToken = sessionStorage.getItem("citybrain_admin_token") || null;
    this.adminUser = null;
    try {
      this.adminUser = JSON.parse(sessionStorage.getItem("citybrain_admin_user") || "null");
    } catch (e) {}
    this._initLocalStore();
  }

  getAuthHeaders() {
    const headers = { "Content-Type": "application/json" };
    const token = this.adminToken || sessionStorage.getItem("citybrain_admin_token");
    if (token) {
      headers["X-Admin-Role"] = "admin";
      headers["X-Admin-Token"] = token;
    }
    return headers;
  }

  async loginAdmin(username, password) {
    if (this.isBackendOnline) {
      try {
        const res = await fetch(`${API_BASE}/api/auth/login`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ username: (username || "admin").trim(), password: (password || "").trim() })
        });
        if (res.ok) {
          const data = await res.json();
          this.adminToken = data.token;
          this.adminUser = data;
          sessionStorage.setItem("citybrain_admin_token", data.token);
          sessionStorage.setItem("citybrain_admin_user", JSON.stringify(data));
          return data;
        } else {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.detail || "Invalid administrator credentials.");
        }
      } catch (e) {
        if (e.message && e.message.includes("Invalid administrator")) throw e;
      }
    }

    const user = (username || "admin").toLowerCase().trim();
    const pwd = (password || "").trim();
    if (pwd === "password" || pwd === "admin123" || pwd === "admin") {
      const mockToken = `adm_local_${Date.now()}`;
      const mockData = {
        success: true,
        token: mockToken,
        role: "admin",
        username: user,
        display_name: "Municipal Chief Dispatcher"
      };
      this.adminToken = mockToken;
      this.adminUser = mockData;
      sessionStorage.setItem("citybrain_admin_token", mockToken);
      sessionStorage.setItem("citybrain_admin_user", JSON.stringify(mockData));
      return mockData;
    }
    throw new Error("Invalid administrator credentials.");
  }

  async logoutAdmin() {
    if (this.isBackendOnline && this.adminToken) {
      try {
        await fetch(`${API_BASE}/api/auth/logout`, {
          method: "POST",
          headers: this.getAuthHeaders()
        });
      } catch (e) {}
    }
    this.adminToken = null;
    this.adminUser = null;
    sessionStorage.removeItem("citybrain_admin_token");
    sessionStorage.removeItem("citybrain_admin_user");
    return true;
  }

  isAdminAuthenticated() {
    return !!(this.adminToken || sessionStorage.getItem("citybrain_admin_token"));
  }

  _initLocalStore() {
    if (!localStorage.getItem(STORAGE_KEY)) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(INITIAL_DEMO_COMPLAINTS));
    }
    if (!localStorage.getItem(NOTICES_KEY)) {
      localStorage.setItem(NOTICES_KEY, JSON.stringify(INITIAL_DEMO_NOTICES));
    }
  }

  _getLocalComplaints() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
    } catch {
      return [];
    }
  }

  _saveLocalComplaints(list) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  }

  _getLocalNotices() {
    try {
      return JSON.parse(localStorage.getItem(NOTICES_KEY)) || [];
    } catch {
      return [];
    }
  }

  _saveLocalNotices(list) {
    localStorage.setItem(NOTICES_KEY, JSON.stringify(list));
  }

  async checkBackend() {
    try {
      const res = await fetch(`${API_BASE}/api/health`, { method: "GET", mode: "cors", signal: AbortSignal.timeout(2000) });
      if (res.ok) {
        this.isBackendOnline = true;
        return true;
      }
    } catch (e) {}
    this.isBackendOnline = false;
    return false;
  }

  checkDuplicateLocal(text, location = "", rootIssue = "", lat = null, lng = null) {
    if (typeof location === "number" && typeof rootIssue === "number") {
      lat = location;
      lng = rootIssue;
      location = "";
      rootIssue = "";
    } else if (typeof location === "number") {
      lat = location;
      location = "";
    }

    const existing = this._getLocalComplaints();
    const activeStatuses = ["PENDING REVIEW", "PENDING_REVIEW", "SUBMITTED", "ASSIGNED", "IN PROGRESS", "IN_PROGRESS"];

    const cleanText = String(text || "").toLowerCase().trim();
    const cleanLoc = String(location || "").toLowerCase().trim();
    const cleanRoot = String(rootIssue || "").toLowerCase().trim();

    let bestScore = 0;
    let topMatch = null;

    for (const c of existing) {
      const cStatus = (c.status || "").toUpperCase();
      if (!activeStatuses.includes(cStatus)) continue;

      let score = 0;
      const cRoot = ((c.triage_result?.root_issue || c.root_issue || c.category || "")).toLowerCase();
      if (cleanRoot && cRoot && (cleanRoot === cRoot || cleanRoot.includes(cRoot) || cRoot.includes(cleanRoot))) {
        score += 40;
      }

      const cLoc = (c.address || c.location || "").toLowerCase();
      if (lat && lng && c.lat && c.lng && (Math.abs(lat - c.lat) + Math.abs(lng - c.lng) < 0.0025)) {
        score += 30;
      } else if (cleanLoc && cLoc && (cleanLoc === cLoc || cleanLoc.includes(cLoc) || cLoc.includes(cleanLoc))) {
        score += 30;
      }

      const wordsA = cleanText.match(/\w{3,}/g) || [];
      const wordsB = (c.complaint || "").toLowerCase().match(/\w{3,}/g) || [];
      if (wordsA.length && wordsB.length) {
        const setA = new Set(wordsA);
        const setB = new Set(wordsB);
        let intersection = 0;
        setA.forEach(w => { if (setB.has(w)) intersection++; });
        const sim = (2.0 * intersection) / (setA.size + setB.size);
        score += (sim * 30);
      }

      if (score > bestScore) {
        bestScore = score;
        topMatch = {
          complaint_id: c.uid,
          status: c.status,
          duplicate_score: Math.round(score),
          root_issue: c.root_issue || c.department,
          location: c.address,
          complaint_text: c.complaint
        };
      }
    }

    if (bestScore >= 70 && topMatch) {
      return { isDuplicate: true, duplicateOf: topMatch.complaint_id, score: bestScore, matches: [topMatch] };
    }

    return { isDuplicate: false, duplicateOf: null, score: bestScore, matches: [] };
  }

  analyzeComplaintSemantics(complaintText, category = "", location = "") {
    const text = String(complaintText || "").toLowerCase();
    const loc = String(location || "").toLowerCase();
    const combined = `${text} ${loc}`.trim();
    const cat = String(category || "").toLowerCase();

    // Helper: score a semantic dimension (0-100) using contextual phrase/concept groups
    const scoreConcepts = (groups) => {
      let total = 0;
      const matched = [];
      for (const g of groups) {
        if (g.pattern.test(combined)) {
          total += g.weight;
          matched.push(g.label);
        }
      }
      return { score: Math.min(100, total), matched };
    };

    // 1. Life & Physical Safety Risk (35%)
    const safety = scoreConcepts([
      { pattern: /\b(fire|flames?|blaze|burning|smoke|explosion|blast|gas\s*leak|cylinder|fumes?|toxic)\b/, weight: 85, label: "fire/gas/toxic hazard" },
      { pattern: /\b(live\s*wire|hanging\s*wire|open\s*cable|electrocution|sparks?|sparking|short\s*circuit|high\s*voltage)\b/, weight: 80, label: "electrical shock risk" },
      { pattern: /\b(collaps\w*|caved?\s*in|sinkhole|open\s*manhole|deep\s*pit|unprotected\s*hole|falling\s*debris|crumbling)\b/, weight: 75, label: "structural/fall hazard" },
      { pattern: /\b(injur\w*|bleeding|unconscious|chest\s*pain|breathing|heart|stroke|accident|crash|collision|hit\s*and\s*run)\b/, weight: 80, label: "medical/trauma risk" },
      { pattern: /\b(assault|violence|weapon|knife|gun|threat\w*|attack\w*|robber\w*|harass\w*|unsafe\s*at\s*night)\b/, weight: 70, label: "personal safety threat" },
      { pattern: /\b(swerving|skidding|slippery|no\s*street\s*light|pitch\s*dark|dangerous\s*for\s*pedestrians?)\b/, weight: 45, label: "pedestrian/traffic danger" }
    ]);

    // 2. Essential Utility & Infrastructure Disruption (20%)
    const utility = scoreConcepts([
      { pattern: /\b(no\s*water|water\s*cut|burst\s*pipe|main\s*line|pipeline\s*leak|contaminated\s*water|sewage\s*in\s*water)\b/, weight: 75, label: "water supply failure" },
      { pattern: /\b(blackout|power\s*cut|no\s*electricity|transformer\s*fail|grid\s*down|outage)\b/, weight: 70, label: "power outage" },
      { pattern: /\b(road\s*blocked|impassable|bridge\s*damage|traffic\s*signal\s*out|flooded\s*road|waterlogging)\b/, weight: 65, label: "transport disruption" },
      { pattern: /\b(pothole|broken\s*footpath|damaged\s*road|drain\s*blocked|overflowing\s*drain|manhole\s*(is\s*)?(stuck|blocked|overflowing|open)|stuck\s*manhole)\b/, weight: 65, label: "manhole/drainage blockage" }
    ]);

    // 3. Scale & Population Impact (15%)
    const scale = scoreConcepts([
      { pattern: /\b(entire\s*(street|ward|sector|area|colony|neighborhood|block)|hundreds|thousands|many\s*families|whole\s*building)\b/, weight: 80, label: "community-wide impact" },
      { pattern: /\b(main\s*road|highway|junction|intersection|bus\s*stand|market|station|busy\s*street)\b/, weight: 65, label: "high-traffic public zone" },
      { pattern: /\b(multiple\s*houses|several\s*residents|our\s*(lane|colony|street|area)|apartment)\b/, weight: 55, label: "multi-household impact" }
    ]);

    // 4. Vulnerability & Sensitive Context (15%)
    const vulnerability = scoreConcepts([
      { pattern: /\b(school|college|students?|children|kids|playground|kindergarten|daycare)\b/, weight: 85, label: "children/school nearby" },
      { pattern: /\b(hospital|clinic|ambulance|icu|patient|elderly|senior\s*citizen|disabled|pregnant)\b/, weight: 85, label: "medical/vulnerable population" },
      { pattern: /\b(drinking\s*water|food\s*market|temple|mosque|church|public\s*park)\b/, weight: 55, label: "sensitive public facility" }
    ]);

    // 5. Urgency & Escalation Trajectory (10%)
    const urgency = scoreConcepts([
      { pattern: /\b(right\s*now|immediately|actively|spreading|getting\s*worse|worsening|rapidly|fast|about\s*to\s*fall|gushing|pouring)\b/, weight: 80, label: "active/escalating situation" },
      { pattern: /\b(since\s*(yesterday|morning|last\s*night)|for\s*\d+\s*(days?|hours?|weeks?)|repeatedly|still\s*not\s*fixed)\b/, weight: 55, label: "prolonged unresolved issue" }
    ]);

    // 6. Public Health & Environmental Hazard (5%)
    const health = scoreConcepts([
      { pattern: /\b(sewage|sewer|foul\s*smell|stench|rotting|dead\s*animal|carcass|mosquito|dengue|malaria|unhygienic|stagnant\s*water)\b/, weight: 80, label: "sanitation/disease risk" },
      { pattern: /\b(garbage|trash|waste|litter|dumping|dustbin\s*overflow)\b/, weight: 50, label: "waste accumulation" }
    ]);

    // Weighted semantic score (0-100) with peak-risk boost so single-domain hazards aren't diluted
    const maxDim = Math.max(safety.score, utility.score, scale.score, vulnerability.score, urgency.score, health.score);
    const rawScore = Math.max(
      maxDim * 0.65,
      safety.score * 0.35 +
      utility.score * 0.20 +
      scale.score * 0.15 +
      vulnerability.score * 0.15 +
      urgency.score * 0.10 +
      health.score * 0.05
    );

    const score = Math.min(100, Math.round(rawScore));

    let priority = "LOW";
    if (score >= 72) priority = "CRITICAL";
    else if (score >= 48) priority = "HIGH";
    else if (score >= 25) priority = "MEDIUM";

    // Semantic department routing
    let department = "General Administration";
    if (/\b(fire|flames?|blaze|explosion|blast|gas\s*leak|cylinder|building\s*collaps\w*|wall\s*collaps\w*|drowning)\b/.test(text)) {
      department = "Fire & Rescue Services";
    } else if (/\b(electric\w*|power|transformer|live\s*wire|hanging\s*wire|open\s*cable|high\s*voltage|short\s*circuit|blackout|street\s*lights?|electrocution|sparks?)\b/.test(text)) {
      department = "Electricity & Power Board";
    } else if (/\b(water|pipe(line)?|leak\w*|burst|sewer\w*|drain\w*|flooding|waterlogging|drinking\s*water)\b/.test(text)) {
      department = "Water Supply & Sewerage Board";
    } else if (/\b(roads?|potholes?|traffic|signals?|bridges?|flyovers?|footpaths?|sidewalks?|manholes?|sinkholes?|craters?|pavement|cave[- ]?in)\b/.test(text)) {
      department = "Public Works Department (PWD)";
    } else if (/\b(garbage|trash|waste|dumps?|dustbins?|stench|smell|dead\s*animal|carcass|sanitation|litter|unhygienic)\b/.test(text)) {
      department = "Public Health & Sanitation Department";
    } else if (/\b(police|theft|robber\w*|burglary|assault|violence|harass\w*|stolen|weapon|crime|threat)\b/.test(text)) {
      department = "Police & Law Enforcement";
    } else if (/\b(ambulance|hospital|patient|doctor|clinic|medic(al|ine)?|paramedic|icu|first\s*aid|dengue|malaria)\b/.test(text)) {
      department = "Emergency Healthcare & Ambulance Services";
    } else if (cat === "roads") department = "Public Works Department (PWD)";
    else if (cat === "water") department = "Water Supply & Sewerage Board";
    else if (cat === "electricity") department = "Electricity & Power Board";
    else if (cat === "sanitation") department = "Public Health & Sanitation Department";
    else if (cat === "ambulance") department = "Emergency Healthcare & Ambulance Services";
    else if (cat === "police") department = "Police & Law Enforcement";

    const reasons = [
      ...safety.matched,
      ...utility.matched,
      ...scale.matched,
      ...vulnerability.matched,
      ...urgency.matched,
      ...health.matched
    ];

    const explanation = reasons.length > 0
      ? `Semantic Score ${score}/100 (${priority}): ${reasons.slice(0, 4).join(", ")}.`
      : `Semantic Score ${score}/100 (${priority}): Standard civic service request.`;

    return {
      score,
      priority,
      department,
      explanation,
      sla: priority === "CRITICAL" ? "< 30 Minutes" : priority === "HIGH" ? "2-6 Hours" : priority === "MEDIUM" ? "24-48 Hours" : "3-5 Days",
      dimensions: {
        safety: safety.score,
        utility: utility.score,
        scale: scale.score,
        vulnerability: vulnerability.score,
        urgency: urgency.score,
        health: health.score
      }
    };
  }

  async createComplaint(payload) {
    let loc = (payload.address || "").trim();
    if (!loc || loc.length < 3) {
      if (payload.lat && payload.lng) {
        loc = `GPS Coordinates [${Number(payload.lat).toFixed(4)}, ${Number(payload.lng).toFixed(4)}]`;
        payload.address = loc;
      } else {
        throw new Error("Incident Location is mandatory to file a grievance.");
      }
    }

    if (!payload.images) payload.images = [];

    if (this.isBackendOnline) {
      try {
        const res = await fetch(`${API_BASE}/complaints`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        });
        if (res.ok) return await res.json();
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.detail || `Server returned error ${res.status}`);
      } catch (err) {
        if (err.message && (err.message.includes("mandatory") || err.message.includes("Grievance description"))) {
          throw err;
        }
      }
    }

    const dupCheck = this.checkDuplicateLocal(payload.complaint, payload.address, payload.category, payload.lat, payload.lng);
    if (dupCheck.isDuplicate && !payload.force_submit) {
      return {
        duplicate_detected: true,
        message: `Potential duplicate complaint detected (#${dupCheck.duplicateOf}) with ${dupCheck.score}% match confidence.`,
        possible_duplicates: dupCheck.matches
      };
    }

    const uid = `CB-${Math.random().toString(16).substring(2, 8).toUpperCase()}`;
    const semantic = this.analyzeComplaintSemantics(payload.complaint, payload.category, payload.address);
    const { priority, department, score, explanation, sla, dimensions } = semantic;

    const newRecord = {
      uid,
      name: payload.name,
      phone: payload.phone,
      email: payload.email,
      complaint: payload.complaint,
      category: payload.category || "General",
      lat: payload.lat,
      lng: payload.lng,
      address: payload.address || "Location Recorded",
      images: payload.images || [],
      videos: payload.videos || [],
      priority,
      priority_score: score,
      department,
      status: "Pending Review",
      validity: dupCheck.isDuplicate ? "Suspected Duplicate" : "Verified Valid",
      duplicate_of: dupCheck.duplicateOf || null,
      duplicate_score: dupCheck.score || 0,
      assigned_officer: "Pending Field Officer Assignment",
      triage_result: {
        root_issue: `${department} Operational Maintenance`,
        recommended_department: department,
        priority,
        priority_score: score,
        explanation,
        sla,
        dimensions,
        complications: []
      },
      created_at: new Date().toISOString()
    };

    if (this.isBackendOnline) {
      const headers = { "Content-Type": "application/json" };
      if (this.adminToken) headers["Authorization"] = `Bearer ${this.adminToken}`;
      const res = await fetch(`${API_BASE}/api/complaints/${uid}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({
          status: "Resolved",
          assigned_officer: assignedOfficer || undefined,
          resolution_notes: note || "Resolved by Municipal Official"
        })
      });
      if (!res.ok) throw new Error(`Backend resolve failed (${res.status})`);
      return await res.json();
    }

    const current = this._getLocalComplaints();
    current.unshift(newRecord);
    this._saveLocalComplaints(current);

    return {
      uid,
      duplicate_detected: false,
      priority,
      department,
      status: "Pending Review",
      validity: newRecord.validity,
      is_possible_duplicate: !!dupCheck.isDuplicate,
      is_duplicate: !!dupCheck.isDuplicate,
      duplicate_of: dupCheck.duplicateOf || null,
      duplicate_score: dupCheck.score || 0,
      triage_result: newRecord.triage_result,
      created_at: newRecord.created_at
    };
  }

  async getComplaints() {
    if (this.isBackendOnline) {
      try {
        const res = await fetch(`${API_BASE}/complaints`);
        if (res.ok) {
          const data = await res.json();
          return data.complaints || [];
        }
      } catch (e) {}
    }
    return this._getLocalComplaints();
  }

  async getAllComplaints() { return this.getComplaints(); }
  async updateComplaintStatus(uid, status) { return this.updateStatus(uid, status); }

  async getComplaint(uid) {
    if (this.isBackendOnline) {
      try {
        const res = await fetch(`${API_BASE}/complaints/${encodeURIComponent(uid)}`);
        if (res.ok) return await res.json();
      } catch (e) {}
    }
    return this._getLocalComplaints().find(c => c.uid.toUpperCase() === uid.toUpperCase()) || null;
  }

  async updateStatus(uid, status) {
    if (this.isBackendOnline) {
      try {
        const res = await fetch(`${API_BASE}/complaints/${encodeURIComponent(uid)}/status`, {
          method: "PUT",
          headers: this.getAuthHeaders(),
          body: JSON.stringify({ status })
        });
        if (res.ok) return await res.json();
      } catch (e) {}
    }
    if (this.isBackendOnline) {
      const headers = { "Content-Type": "application/json" };
      if (this.adminToken) headers["Authorization"] = `Bearer ${this.adminToken}`;
      const res = await fetch(`${API_BASE}/api/complaints/${uid}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({
          status: "Resolved",
          assigned_officer: assignedOfficer || undefined,
          resolution_notes: note || "Resolved by Municipal Official"
        })
      });
      if (!res.ok) throw new Error(`Backend resolve failed (${res.status})`);
      return await res.json();
    }

    const current = this._getLocalComplaints();
    const target = current.find(c => c.uid.toUpperCase() === uid.toUpperCase());
    if (target) {
      target.status = status;
      target.updated_at = new Date().toISOString();
      this._saveLocalComplaints(current);
      return { message: "Updated", complaint: target };
    }
    throw new Error("Complaint not found");
  }

  async validateComplaint(uid, validity, note) {
    if (this.isBackendOnline) {
      const headers = { "Content-Type": "application/json" };
      if (this.adminToken) headers["Authorization"] = `Bearer ${this.adminToken}`;
      const res = await fetch(`${API_BASE}/api/complaints/${uid}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({
          status: "Resolved",
          assigned_officer: assignedOfficer || undefined,
          resolution_notes: note || "Resolved by Municipal Official"
        })
      });
      if (!res.ok) throw new Error(`Backend resolve failed (${res.status})`);
      return await res.json();
    }

    const current = this._getLocalComplaints();
    const target = current.find(c => c.uid.toUpperCase() === uid.toUpperCase());
    if (target) {
      target.validity = validity;
      if (note) target.admin_note = note;
      target.updated_at = new Date().toISOString();
      this._saveLocalComplaints(current);
      return { message: `Status updated to ${validity}`, complaint: target };
    }
    throw new Error("Complaint not found");
  }

  async assignComplaint(uid, department, officer) {
    if (this.isBackendOnline) {
      const headers = { "Content-Type": "application/json" };
      if (this.adminToken) headers["Authorization"] = `Bearer ${this.adminToken}`;
      const res = await fetch(`${API_BASE}/api/complaints/${uid}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({
          status: "Resolved",
          assigned_officer: assignedOfficer || undefined,
          resolution_notes: note || "Resolved by Municipal Official"
        })
      });
      if (!res.ok) throw new Error(`Backend resolve failed (${res.status})`);
      return await res.json();
    }

    const current = this._getLocalComplaints();
    const target = current.find(c => c.uid.toUpperCase() === uid.toUpperCase());
    if (target) {
      target.department = department;
      target.assigned_officer = officer || `Assigned to ${department} Lead`;
      target.status = "Assigned";
      target.updated_at = new Date().toISOString();
      this._saveLocalComplaints(current);
      return { message: `Assigned to ${department}`, complaint: target };
    }
    throw new Error("Complaint not found");
  }

  async approveAndAssignComplaint(uid, department = null, officer = null, note = null) {
    if (this.isBackendOnline) {
      const headers = { "Content-Type": "application/json" };
      if (this.adminToken) headers["Authorization"] = `Bearer ${this.adminToken}`;
      const res = await fetch(`${API_BASE}/api/complaints/${uid}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({
          status: "Assigned",
          assigned_officer: officer || "Rapid Action Field Unit",
          department: department || undefined,
          resolution_notes: note || undefined
        })
      });
      if (!res.ok) throw new Error(`Backend approve failed (${res.status})`);
      return await res.json();
    }
    if (this.isBackendOnline) {
      const headers = { "Content-Type": "application/json" };
      if (this.adminToken) headers["Authorization"] = `Bearer ${this.adminToken}`;
      const res = await fetch(`${API_BASE}/api/complaints/${uid}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({
          status: "Resolved",
          assigned_officer: assignedOfficer || undefined,
          resolution_notes: note || "Resolved by Municipal Official"
        })
      });
      if (!res.ok) throw new Error(`Backend resolve failed (${res.status})`);
      return await res.json();
    }

    const current = this._getLocalComplaints();
    const target = current.find(c => c.uid.toUpperCase() === uid.toUpperCase());
    if (target) {
      const dept = department || target.department || "General Administration";
      target.department = dept;
      target.assigned_officer = officer || `Assigned to ${dept} Rapid Action Unit`;
      target.status = "Assigned";
      target.admin_decision = "APPROVED";
      if (note) target.admin_note = note;
      target.approved_at = new Date().toISOString();
      target.updated_at = target.approved_at;
      this._saveLocalComplaints(current);
      return { message: `Complaint approved and assigned to ${dept}`, complaint: target };
    }
    throw new Error("Complaint not found");
  }

  async rejectComplaint(uid, rejectionReason) {
    if (!rejectionReason || !rejectionReason.trim()) throw new Error("Rejection reason is mandatory.");
    if (this.isBackendOnline) {
      const headers = { "Content-Type": "application/json" };
      if (this.adminToken) headers["Authorization"] = `Bearer ${this.adminToken}`;
      const res = await fetch(`${API_BASE}/api/complaints/${uid}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({
          status: "Resolved",
          assigned_officer: assignedOfficer || undefined,
          resolution_notes: note || "Resolved by Municipal Official"
        })
      });
      if (!res.ok) throw new Error(`Backend resolve failed (${res.status})`);
      return await res.json();
    }

    const current = this._getLocalComplaints();
    const target = current.find(c => c.uid.toUpperCase() === uid.toUpperCase());
    if (target) {
      target.status = "Rejected";
      target.validity = "Rejected/Spam";
      target.admin_decision = "REJECTED";
      target.rejection_reason = rejectionReason.trim();
      target.rejected_at = new Date().toISOString();
      target.updated_at = target.rejected_at;
      this._saveLocalComplaints(current);
      return { message: `Complaint rejected: ${rejectionReason}`, complaint: target };
    }
    throw new Error("Complaint not found");
  }

  async resolveComplaint(uid, proofOrOptions = null, resolutionNote = "", officer = null) {
    let proofImage = proofOrOptions;
    let note = resolutionNote;
    let assignedOfficer = officer;

    if (proofOrOptions && typeof proofOrOptions === "object") {
      proofImage = proofOrOptions.after_image || proofOrOptions.resolution_proof_image || null;
      note = proofOrOptions.resolution_notes || proofOrOptions.resolution_note || "";
      assignedOfficer = proofOrOptions.resolved_by || proofOrOptions.officer || null;
    }

    if (this.isBackendOnline) {
      const headers = { "Content-Type": "application/json" };
      if (this.adminToken) headers["Authorization"] = `Bearer ${this.adminToken}`;
      const res = await fetch(`${API_BASE}/api/complaints/${uid}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({
          status: "Resolved",
          assigned_officer: assignedOfficer || undefined,
          resolution_notes: note || "Resolved by Municipal Official"
        })
      });
      if (!res.ok) throw new Error(`Backend resolve failed (${res.status})`);
      return await res.json();
    }

    const current = this._getLocalComplaints();
    const target = current.find(c => c.uid.toUpperCase() === uid.toUpperCase());
    if (target) {
      target.status = "Resolved";
      if (proofImage) {
        target.resolution_proof_image = proofImage;
        target.after_image = proofImage;
      }
      if (note) {
        target.resolution_note = note;
        target.resolution_notes = note;
      }
      if (assignedOfficer) {
        target.assigned_officer = assignedOfficer;
        target.resolved_by = assignedOfficer;
      }
      target.resolved_at = new Date().toISOString();
      target.updated_at = target.resolved_at;
      this._saveLocalComplaints(current);
      return { message: `Complaint ${uid} marked as Resolved with on-site proof.`, complaint: target };
    }
    throw new Error("Complaint not found");
  }

  async submitFeedback(uid, ratingOrOptions = 5, comment = "", reopen = false) {
    let rating = ratingOrOptions;
    let feedbackComment = comment;
    let shouldReopen = reopen;

    if (ratingOrOptions && typeof ratingOrOptions === "object") {
      rating = ratingOrOptions.rating !== undefined ? ratingOrOptions.rating : 5;
      feedbackComment = ratingOrOptions.feedback || ratingOrOptions.comment || "";
      shouldReopen = !!ratingOrOptions.reopen;
    }

    if (this.isBackendOnline) {
      const headers = { "Content-Type": "application/json" };
      if (this.adminToken) headers["Authorization"] = `Bearer ${this.adminToken}`;
      const res = await fetch(`${API_BASE}/api/complaints/${uid}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({
          status: "Resolved",
          assigned_officer: assignedOfficer || undefined,
          resolution_notes: note || "Resolved by Municipal Official"
        })
      });
      if (!res.ok) throw new Error(`Backend resolve failed (${res.status})`);
      return await res.json();
    }

    const current = this._getLocalComplaints();
    const target = current.find(c => c.uid.toUpperCase() === uid.toUpperCase());
    if (target) {
      if (shouldReopen) {
        target.status = "In Progress";
        target.disputed = true;
        target.dispute_note = feedbackComment || "Citizen reported resolution was incomplete.";
        target.reopened_at = new Date().toISOString();
      } else {
        target.status = "Verified Closed";
        target.citizen_verified = true;
      }
      target.citizen_rating = rating;
      target.citizen_feedback = feedbackComment || "";
      target.updated_at = new Date().toISOString();
      this._saveLocalComplaints(current);
      return { message: shouldReopen ? "Complaint reopened" : "Feedback submitted", complaint: target };
    }
    throw new Error("Complaint not found");
  }

  _enhanceSemanticMeaning(literal) {
    const clean = (literal || "").trim();
    return clean ? clean.charAt(0).toUpperCase() + clean.slice(1) : "";
  }

  async translateText(text, targetLang = "en") {
    const raw = (text || "").trim();
    if (!raw) return { translated_text: "", meaning_text: "", literal_text: "", detected_lang: "en", original_text: "" };
    try {
      const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${targetLang}&dt=t&q=${encodeURIComponent(raw)}`;
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        const literal = (data[0] || []).map(part => part[0]).filter(Boolean).join("");
        const meaning = this._enhanceSemanticMeaning(literal);
        return { translated_text: meaning, meaning_text: meaning, literal_text: literal, detected_lang: data[2] || "auto", original_text: raw };
      }
    } catch (e) {}
    return { translated_text: raw, meaning_text: raw, literal_text: raw, detected_lang: "auto", original_text: raw };
  }

  async getNotices() {
    if (this.isBackendOnline) {
      try {
        const res = await fetch(`${API_BASE}/notices`);
        if (res.ok) {
          const data = await res.json();
          return data.notices || [];
        }
      } catch (e) {}
    }
    return this._getLocalNotices();
  }

  async createNotice(payload) {
    const notices = this._getLocalNotices();
    const id = `NOT-${Math.random().toString(16).substring(2, 6).toUpperCase()}`;
    const newNotice = {
      id,
      title: payload.title,
      content: payload.content,
      department: payload.department,
      urgency: payload.urgency || "Info",
      category: payload.category || "General",
      created_at: new Date().toISOString()
    };
    notices.unshift(newNotice);
    this._saveLocalNotices(notices);
    return { message: "Public notice broadcasted", notice: newNotice };
  }

  async analyzePrompt(text, category, lat = null, lng = null) {
    const dup = this.checkDuplicateLocal(text, lat, lng);
    return {
      priority: "MEDIUM",
      department: "General Administration",
      intent: "Local Semantic Analysis",
      confidence: 0.70,
      sentiment: "Standard Civic Reporting",
      duplicate_check: {
        is_duplicate: dup.isDuplicate,
        duplicate_of: dup.duplicateOf,
        similarity_score: dup.isDuplicate ? 0.75 : 0.0
      }
    };
  }
}

window.cityBrainAPI = new CityBrainAPI();
