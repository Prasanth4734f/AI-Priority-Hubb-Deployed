/**
 * CityBrain Application Logic (v2.1)
 * Full Two-Role System: People (Citizens) & Admin (Municipal Officials)
 */

document.addEventListener("DOMContentLoaded", async () => {
  const api = window.cityBrainAPI;

  let currentRole = api.isAdminAuthenticated() ? "admin" : "user";
  let attachedImages = [];
  let attachedVideos = [];
  let currentLat = null;
  let currentLng = null;

  const connectionIndicator = document.getElementById("connectionStatus");
  const connectionText = document.getElementById("connectionText");

  async function updateConnectionStatus() {
    const online = await api.checkBackend();
    if (online) {
      connectionIndicator.style.background = "#ecfdf5";
      connectionIndicator.style.borderColor = "#a7f3d0";
      connectionIndicator.style.color = "#065f46";
      connectionText.textContent = "FastAPI Backend Connected";
    } else {
      connectionIndicator.style.background = "#eff6ff";
      connectionIndicator.style.borderColor = "#bfdbfe";
      connectionIndicator.style.color = "#1e40af";
      connectionText.textContent = "Web Mode (Local Sync)";
    }
  }

  await updateConnectionStatus();
  setInterval(updateConnectionStatus, 10000);

  const adminModeBanner = document.getElementById("adminModeBanner");
  const adminBannerExitBtn = document.getElementById("adminBannerExitBtn");
  const roleCurrentPill = document.getElementById("roleCurrentPill");
  const roleToggleBtn = document.getElementById("roleToggleBtn");
  const roleIcon = document.getElementById("roleIcon");
  const roleLabel = document.getElementById("roleLabel");
  const roleBtnIcon = document.getElementById("roleBtnIcon");
  const roleBtnText = document.getElementById("roleBtnText");
  const adminAuthModal = document.getElementById("adminAuthModal");
  const adminAuthForm = document.getElementById("adminAuthForm");
  const adminAuthUsername = document.getElementById("adminAuthUsername");
  const adminAuthPassword = document.getElementById("adminAuthPassword");
  const adminAuthError = document.getElementById("adminAuthError");
  const adminAuthCancelBtn = document.getElementById("adminAuthCancelBtn");
  const adminQuickLoginBtn = document.getElementById("adminQuickLoginBtn");
  const navTabsContainer = document.getElementById("navTabsContainer");

  let pendingAdminTargetTab = null;

  function openAdminLoginModal(targetTab = null) {
    pendingAdminTargetTab = targetTab;
    if (adminAuthModal) {
      if (adminAuthPassword) adminAuthPassword.value = "";
      if (adminAuthError) adminAuthError.style.display = "none";
      adminAuthModal.classList.add("active");
      setTimeout(() => adminAuthPassword?.focus(), 120);
    }
  }

  function closeAdminLoginModal() {
    pendingAdminTargetTab = null;
    if (adminAuthModal) {
      adminAuthModal.classList.remove("active");
      if (adminAuthPassword) adminAuthPassword.value = "";
      if (adminAuthError) adminAuthError.style.display = "none";
    }
  }

  function setRole(role, silent = false) {
    currentRole = role;
    if (role === "user") {
      api.logoutAdmin();
      if (adminModeBanner) adminModeBanner.style.display = "none";
      if (roleCurrentPill) roleCurrentPill.className = "role-current-pill role-pill-user";
      if (roleIcon) roleIcon.textContent = "👤";
      if (roleLabel) roleLabel.textContent = "Citizen Portal";
      if (roleBtnIcon) roleBtnIcon.textContent = "🔐";
      if (roleBtnText) roleBtnText.textContent = "Admin Login";
      if (roleToggleBtn) roleToggleBtn.className = "role-action-btn role-btn-login";

      navTabsContainer.innerHTML = `
        <button class="nav-tab active" data-tab="lodge">📝 File Complaint</button>
        <button class="nav-tab" data-tab="track">🔍 Track Grievance</button>
        <button class="nav-tab" data-tab="map">🗺️ Public GIS Map</button>
        <button class="nav-tab" data-tab="notices">📢 Public Notices</button>
      `;
      switchTab("lodge");
      if (!silent) showToast("Switched to Citizen Portal");
    } else {
      if (adminModeBanner) adminModeBanner.style.display = "block";
      if (roleCurrentPill) roleCurrentPill.className = "role-current-pill role-pill-admin";
      if (roleIcon) roleIcon.textContent = "🛡️";
      if (roleLabel) roleLabel.textContent = "Admin Command Mode";
      if (roleBtnIcon) roleBtnIcon.textContent = "🚪";
      if (roleBtnText) roleBtnText.textContent = "Exit Admin";
      if (roleToggleBtn) roleToggleBtn.className = "role-action-btn role-btn-logout";

      navTabsContainer.innerHTML = `
        <button class="nav-tab active" data-tab="admin">📊 Triage Command Center</button>
        <button class="nav-tab" data-tab="dispatch">👷 Field Rapid Dispatch</button>
        <button class="nav-tab" data-tab="map">🗺️ GIS Incident Command</button>
        <button class="nav-tab" data-tab="broadcast">📢 Broadcast Notice</button>
        <button class="nav-tab" data-tab="track">🔍 Audit & Dossier</button>
        <button class="nav-tab" data-tab="lodge">📝 File Incident</button>
      `;
      switchTab(pendingAdminTargetTab || "admin");
      pendingAdminTargetTab = null;
      if (!silent) showToast("🛡️ Admin Command access granted");
    }
    bindTabEvents();
  }

  if (roleToggleBtn) {
    roleToggleBtn.addEventListener("click", () => {
      if (currentRole === "user") openAdminLoginModal();
      else setRole("user");
    });
  }

  if (adminBannerExitBtn) adminBannerExitBtn.addEventListener("click", () => setRole("user"));
  if (adminQuickLoginBtn) {
    adminQuickLoginBtn.addEventListener("click", () => {
      if (adminAuthUsername) adminAuthUsername.value = "admin";
      if (adminAuthPassword) adminAuthPassword.value = "password";
      if (adminAuthError) adminAuthError.style.display = "none";
    });
  }

  if (adminAuthForm) {
    adminAuthForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const u = (adminAuthUsername ? adminAuthUsername.value : "admin").trim();
      const p = (adminAuthPassword ? adminAuthPassword.value : "").trim();
      try {
        await api.loginAdmin(u, p);
        closeAdminLoginModal();
        setRole("admin");
      } catch (err) {
        if (adminAuthError) {
          adminAuthError.textContent = `❌ ${err.message || 'Incorrect credentials. Access denied.'}`;
          adminAuthError.style.display = "block";
        }
      }
    });
  }

  if (adminAuthCancelBtn) adminAuthCancelBtn.addEventListener("click", closeAdminLoginModal);
  if (adminAuthModal) adminAuthModal.addEventListener("click", (e) => { if (e.target === adminAuthModal) closeAdminLoginModal(); });

  const views = {
    lodge: document.getElementById("view-lodge"),
    track: document.getElementById("view-track"),
    notices: document.getElementById("view-notices"),
    admin: document.getElementById("view-admin"),
    broadcast: document.getElementById("view-broadcast"),
    map: document.getElementById("view-map"),
    dispatch: document.getElementById("view-dispatch")
  };

  const ADMIN_ONLY_TABS = ["admin", "dispatch", "broadcast"];

  window.switchTab = function(targetTab) {
    if (ADMIN_ONLY_TABS.includes(targetTab) && currentRole !== "admin") {
      showToast("⚠️ Restricted: Municipal Admin authentication required.");
      openAdminLoginModal(targetTab);
      return;
    }

    document.querySelectorAll(".nav-tab").forEach(t => t.classList.toggle("active", t.dataset.tab === targetTab));
    Object.keys(views).forEach(k => {
      if (views[k]) {
        if (k === targetTab) {
          views[k].style.display = "block";
          views[k].classList.remove("tab-view-active");
          void views[k].offsetWidth;
          views[k].classList.add("tab-view-active");
        } else {
          views[k].style.display = "none";
          views[k].classList.remove("tab-view-active");
        }
      }
    });

    if (targetTab === "admin") loadAdminDashboard();
    if (targetTab === "notices") loadPublicNotices();
    if (targetTab === "map") initIncidentMap();
    if (targetTab === "dispatch") loadDispatchWorkOrders();
  };

  function bindTabEvents() {
    document.querySelectorAll(".nav-tab").forEach(btn => {
      btn.addEventListener("click", () => switchTab(btn.dataset.tab));
    });
  }

  bindTabEvents();
  setRole(currentRole, true);

  function showToast(msg) {
    const toast = document.getElementById("toast");
    document.getElementById("toastMsg").textContent = msg;
    toast.classList.add("active");
    setTimeout(() => toast.classList.remove("active"), 3200);
  }

  // Complaint Form & Triage
  const complaintInput = document.getElementById("complaintText");
  const complaintCategorySelect = document.getElementById("complaintCategory");
  const previewPriority = document.getElementById("previewPriority");
  const previewDept = document.getElementById("previewDept");
  const addressInput = document.getElementById("addressInput");
  const complaintForm = document.getElementById("complaintForm");
  const successModal = document.getElementById("successModal");

  let analyzeTimer = null;
  complaintInput.addEventListener("input", () => {
    const text = complaintInput.value.trim();
    if (!text) {
      previewPriority.className = "triage-badge badge-status";
      previewPriority.textContent = "Awaiting input";
      previewDept.textContent = "Intelligent Auto-Route";
      return;
    }
    const local = api.analyzeComplaintSemantics(text, complaintCategorySelect.value, addressInput.value);
    previewPriority.className = `triage-badge badge-${local.priority.toLowerCase()}`;
    previewPriority.textContent = `${local.priority} (${local.score}/100)`;
    previewDept.textContent = local.department;

    clearTimeout(analyzeTimer);
    analyzeTimer = setTimeout(async () => {
      if (!api.isBackendOnline) return;
      try {
        const res = await fetch(`${API_BASE}/api/analyze`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ complaint: text, category: complaintCategorySelect.value, address: addressInput.value })
        });
        if (res.ok) {
          const data = await res.json();
          previewPriority.className = `triage-badge badge-${data.priority.toLowerCase()}`;
          previewPriority.textContent = `${data.priority} (${data.score}/100)`;
          previewDept.textContent = data.department;
        }
      } catch {}
    }, 250);
  });

  complaintForm.addEventListener("submit", async e => {
    e.preventDefault();
    const desc = complaintInput.value.trim();
    const loc = addressInput.value.trim();
    if (desc.length < 8) {
      alert("Please provide at least 8 characters describing the issue.");
      return;
    }
    if (loc.length < 3) {
      alert("Incident Location is mandatory.");
      return;
    }
    const res = await api.createComplaint({
      name: document.getElementById("citizenName").value.trim(),
      phone: document.getElementById("citizenPhone").value.trim(),
      email: document.getElementById("citizenEmail").value.trim(),
      category: complaintCategorySelect.value,
      complaint: desc,
      lat: currentLat || 13.0827,
      lng: currentLng || 80.2707,
      address: loc,
      images: attachedImages,
      videos: attachedVideos,
      force_submit: true
    });
    document.getElementById("modalUid").textContent = res.uid;
    document.getElementById("modalPriority").textContent = res.priority;
    document.getElementById("modalDept").textContent = res.department;
    successModal.classList.add("active");
    complaintForm.reset();
    showToast(`Grievance ${res.uid} registered!`);
  });

  document.getElementById("modalCloseBtn").onclick = () => successModal.classList.remove("active");
  document.getElementById("modalTrackBtn").onclick = () => {
    const uid = document.getElementById("modalUid").textContent;
    successModal.classList.remove("active");
    switchTab("track");
    document.getElementById("trackInput").value = uid;
    trackComplaintByUid(uid);
  };

  // Tracker
  const trackBtn = document.getElementById("trackBtn");
  const trackInput = document.getElementById("trackInput");
  const trackerResult = document.getElementById("trackerResult");

  async function trackComplaintByUid(uid) {
    if (!uid) return;
    trackerResult.style.display = "block";
    const complaint = await api.getComplaint(uid);
    if (!complaint) {
      trackerResult.innerHTML = `<div style="padding:1.5rem;background:#fef2f2;border-radius:10px;color:#ef4444;text-align:center;"><strong>Complaint UID not found:</strong> "${uid}"</div>`;
      return;
    }
    trackerResult.innerHTML = `
      <div style="background:#f8fafc;padding:1.25rem;border-radius:12px;border:1px solid #e2e8f0;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:1rem;">
          <h3 style="font-family:monospace;font-size:1.4rem;">${complaint.uid}</h3>
          <span class="triage-badge badge-${(complaint.priority || 'medium').toLowerCase()}">${complaint.priority}</span>
        </div>
        <p><strong>Department:</strong> ${complaint.department}</p>
        <p><strong>Status:</strong> ${complaint.status}</p>
        <p><strong>Location:</strong> ${complaint.address}</p>
        <p style="margin-top:0.5rem;"><strong>Description:</strong> ${complaint.complaint}</p>
      </div>
    `;
  }
  trackBtn.addEventListener("click", () => trackComplaintByUid(trackInput.value.trim()));

  // Notices
  async function loadPublicNotices() {
    const container = document.getElementById("noticesContainer");
    const list = await api.getNotices();
    container.innerHTML = list.map(n => `
      <div class="notice-card notice-${(n.urgency || 'info').toLowerCase()}">
        <div>
          <span class="triage-badge badge-${n.urgency === 'Emergency' ? 'critical' : (n.urgency === 'Alert' ? 'high' : 'medium')}">${n.urgency}</span>
          <h3 style="margin:0.5rem 0;">${n.title}</h3>
          <p style="font-size:0.875rem;color:var(--text-muted);">${n.content}</p>
        </div>
        <div style="margin-top:1rem;font-size:0.75rem;font-weight:700;color:var(--primary);">🏛️ ${n.department}</div>
      </div>
    `).join("");
  }

  // Alerts Drawer
  const alertsDrawerBtn = document.getElementById("alertsDrawerBtn");
  const alertsDrawer = document.querySelector(".alerts-drawer");
  const alertsDrawerBody = document.getElementById("alertsDrawerBody");
  const closeAlertsBtn = alertsDrawer?.querySelector(".close-drawer, button");
  if (alertsDrawerBtn && alertsDrawer) {
    alertsDrawerBtn.addEventListener("click", async () => {
      const isOpen = alertsDrawer.style.right === "0px" || alertsDrawer.classList.contains("open");
      alertsDrawer.style.right = isOpen ? "-420px" : "0px";
      alertsDrawer.classList.toggle("open", !isOpen);
      if (!isOpen && alertsDrawerBody) {
        try {
          const res = await fetch(`${API_BASE}/api/alerts`);
          const alerts = res.ok ? await res.json() : [];
          alertsDrawerBody.innerHTML = alerts.length
            ? alerts.map(a => `<div style="padding:10px;border-bottom:1px solid #e2e8f0;"><strong>${a.uid || "SYSTEM"}</strong><div style="font-size:0.85rem;color:#334155;">${a.message}</div><div style="font-size:0.75rem;color:#94a3b8;">${a.channel}</div></div>`).join("")
            : `<div style="padding:16px;color:#64748b;">No live alerts yet.</div>`;
        } catch {
          alertsDrawerBody.innerHTML = `<div style="padding:16px;color:#64748b;">Live alerts synced locally.</div>`;
        }
      }
    });
    closeAlertsBtn?.addEventListener("click", () => {
      alertsDrawer.style.right = "-420px";
      alertsDrawer.classList.remove("open");
    });
  }

  // Admin Dashboard
  async function loadAdminDashboard() {
    const list = await api.getComplaints();
    document.getElementById("statTotal").textContent = list.length;
    document.getElementById("statCritical").textContent = list.filter(c => c.priority === "CRITICAL").length;
    document.getElementById("statProgress").textContent = list.filter(c => (c.status || "").toLowerCase().includes("progress") || (c.status || "").toLowerCase().includes("assign")).length;
    document.getElementById("statResolved").textContent = list.filter(c => (c.status || "").toLowerCase().includes("resolve")).length;
    document.getElementById("complaintsTableBody").innerHTML = list.map(c => `
      <tr>
        <td><span class="ticket-uid-badge">#${c.uid}</span></td>
        <td><strong>${c.name}</strong><div style="font-size:0.8rem;color:#64748b;">${c.complaint}</div></td>
        <td>${c.department}</td>
        <td><span class="triage-badge badge-${(c.priority || 'medium').toLowerCase()}">${c.priority}</span></td>
        <td>${c.status}</td>
        <td style="text-align:center; white-space:nowrap;">
          <button class="btn-admin-action btn-admin-approve" onclick="window.adminApprove('${c.uid}')">⚡ Approve</button>
          <button class="btn-admin-action" style="background:#10b981;color:#fff;margin-left:4px;" onclick="window.adminResolve('${c.uid}')">✅ Resolve</button>
        </td>
      </tr>
    `).join("");
  }

  window.adminApprove = async function(uid) {
    await api.approveAndAssignComplaint(uid);
    showToast(`Complaint ${uid} Approved!`);
    loadAdminDashboard();
  };

  window.adminResolve = async function(uid) {
    await api.resolveComplaint(uid);
    showToast(`Complaint ${uid} marked as Resolved!`);
    loadAdminDashboard();
  };

  // GIS Map
  let incidentLeafletMap = null;
  window.initIncidentMap = async function() {
    const mapContainer = document.getElementById("incidentMap");
    if (!mapContainer || typeof L === "undefined") return;
    if (!incidentLeafletMap) {
      incidentLeafletMap = L.map("incidentMap", { center: [13.0827, 80.2707], zoom: 12 });
      L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}", {
        maxZoom: 19,
        attribution: "Tiles © Esri"
      }).addTo(incidentLeafletMap);
    }
    const complaints = await api.getAllComplaints();
    complaints.forEach((c, idx) => {
      const lat = c.lat ? Number(c.lat) : 13.0827 + (((idx % 5) - 2) * 0.008);
      const lng = c.lng ? Number(c.lng) : 80.2707 + (((Math.floor(idx / 5) % 5) - 2) * 0.008);
      L.marker([lat, lng]).addTo(incidentLeafletMap)
        .bindPopup(`<strong>${c.uid}</strong> (${c.priority})<br>${c.department}<br>Status: ${c.status}`);
    });

    // Wire GIS Map toolbar buttons
    if (!mapContainer.dataset.wired) {
      mapContainer.dataset.wired = "1";
      const tileUrls = {
        streets: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
        satellite: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
        dark: "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png",
        google: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      };
      document.querySelectorAll("[data-basemap], .basemap-btn").forEach(btn => {
        btn.addEventListener("click", () => {
          const key = (btn.dataset.basemap || btn.textContent || "streets").toLowerCase();
          const url = key.includes("sat") ? tileUrls.satellite : key.includes("dark") ? tileUrls.dark : key.includes("google") ? tileUrls.google : tileUrls.streets;
          L.tileLayer(url, { maxZoom: 19 }).addTo(incidentLeafletMap);
        });
      });
      document.querySelectorAll("button").forEach(btn => {
        const t = (btn.textContent || "").trim();
        if (t.includes("Locate Me")) {
          btn.addEventListener("click", () => navigator.geolocation?.getCurrentPosition(p => incidentLeafletMap.setView([p.coords.latitude, p.coords.longitude], 15)));
        } else if (t.includes("Refresh")) {
          btn.addEventListener("click", () => window.initIncidentMap());
        } else if (t.includes("Fullscreen")) {
          btn.addEventListener("click", () => mapContainer.requestFullscreen?.());
        }
      });
    }
    setTimeout(() => incidentLeafletMap.invalidateSize(), 200);
  };

  window.loadDispatchWorkOrders = async function() {
    const container = document.getElementById("dispatchWorkOrdersContainer");
    if (!container) return;
    const list = await api.getAllComplaints();
    container.innerHTML = list.map(c => `
      <div class="dispatch-card">
        <div><strong>#${c.uid}</strong> - ${c.department}</div>
        <p style="font-size:0.85rem;margin:0.5rem 0;">${c.complaint}</p>
        <div style="font-size:0.75rem;color:var(--text-muted);">📍 ${c.address}</div>
      </div>
    `).join("");
  };
});
