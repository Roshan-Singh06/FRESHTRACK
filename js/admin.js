import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { getAuth, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";

const firebaseConfig = {
  apiKey: "AIzaSyAk0hUEUjtkIoTCGYEcff2X7jqqU2YsaWQ",
  authDomain: "freshtrack-9b6e9.firebaseapp.com",
  databaseURL: "https://freshtrack-9b6e9-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "freshtrack-9b6e9",
  storageBucket: "freshtrack-9b6e9.firebasestorage.app",
  messagingSenderId: "531552013926",
  appId: "1:531552013926:web:b197028b3c3269fb5967a7"
};
const auth = getAuth(initializeApp(firebaseConfig));
const loading = document.getElementById("admin-loading");
const content = document.getElementById("admin-content");
const denied = document.getElementById("admin-denied");
let currentUser = null;
let devices = [];

document.getElementById("admin-signout").addEventListener("click", async () => {
  await signOut(auth);
  location.replace("/login");
});

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  })[char]);
}
function message(text, error = false) {
  const el = document.getElementById("registry-message");
  el.textContent = text;
  el.classList.toggle("error", error);
}
async function api(method = "GET", payload) {
  const token = await currentUser.getIdToken();
  const response = await fetch("/.netlify/functions/device-registry", {
    method,
    headers: { Authorization: `Bearer ${token}`, ...(payload ? {"Content-Type":"application/json"} : {}) },
    body: payload ? JSON.stringify(payload) : undefined,
    cache: "no-store"
  });
  const result = await response.json();
  if (!response.ok || !result.ok) throw new Error(result.error || "Registry request failed");
  return result;
}
async function registrationApi(method = "GET", payload) {
  const token = await currentUser.getIdToken();
  const response = await fetch("/.netlify/functions/registration", {
    method,
    headers: { Authorization: `Bearer ${token}`, ...(payload ? {"Content-Type":"application/json"} : {}) },
    body: payload ? JSON.stringify(payload) : undefined,
    cache: "no-store"
  });
  const result = await response.json();
  if (!response.ok || !result.ok) throw new Error(result.error || "Passkey operation failed");
  return result;
}
async function loadPasskeys() {
  const body = document.getElementById("passkey-rows");
  try {
    const result = await registrationApi("GET");
    const rows = result.passkeys || [];
    const active = rows.filter(k => k.status === "unused").length;
    const count = document.querySelector(".admin-grid .admin-stat:nth-child(4) strong");
    if (count) count.textContent = String(active);
    const passkeyStat = document.getElementById("admin-passkey-count");
    if (passkeyStat) passkeyStat.textContent = String(active);
    body.innerHTML = rows.length ? rows.map(k => `<tr>
      <td>${escapeHtml(k.label || "—")}</td><td>${escapeHtml((k.status || "").toUpperCase())}</td>
      <td>${k.createdAt ? new Date(k.createdAt).toLocaleString() : "—"}</td>
      <td>${escapeHtml(k.usedByEmail || "—")}</td><td>${escapeHtml(k.deviceId || "—")}</td>
    </tr>`).join("") : '<tr><td colspan="5">No passkeys generated yet.</td></tr>';
  } catch (error) {
    body.innerHTML = '<tr><td colspan="5">Could not load passkey records.</td></tr>';
  }
}
document.getElementById("passkey-form").addEventListener("submit", async event => {
  event.preventDefault();
  const status = document.getElementById("passkey-message");
  const output = document.getElementById("new-passkey");
  status.textContent = "Generating…";
  output.hidden = true;
  try {
    const result = await registrationApi("POST", {
      action: "createPasskey",
      label: document.getElementById("passkey-label").value.trim()
    });
    output.textContent = "NEW PASSKEY (copy it now; it will not be shown again): " + result.passkey;
    output.hidden = false;
    status.textContent = "Passkey generated.";
    document.getElementById("passkey-label").value = "";
    await loadPasskeys();
    await loadCustomerRequests();
    setInterval(async () => { await loadDevices(); await loadCustomerRequests(); await loadPasskeys(); }, 30000);
  } catch (error) { status.textContent = error.message; }
});
function renderRows() {
  const tbody = document.getElementById("registry-rows");
  if (!devices.length) {
    tbody.innerHTML = '<tr><td colspan="10">No registered devices yet. Add CRATEX001 to begin.</td></tr>';
  } else {
    tbody.innerHTML = devices.map(d => `<tr>
      <td><strong class="device-id">${escapeHtml(d.deviceId)}</strong></td>
      <td>${escapeHtml((d.type || "").toUpperCase())}</td>
      <td>${escapeHtml(d.containerId || "—")}</td><td>${escapeHtml(d.crateId || "—")}</td>
      <td>${escapeHtml(d.shipmentId || "—")}</td><td>${escapeHtml(d.commodity || "—")}</td>
      <td>${escapeHtml(d.ownerEmail || (d.createdBy ? "Administrator-created" : "—"))}</td><td>${d.registeredAt || d.createdAt ? new Date(d.registeredAt || d.createdAt).toLocaleDateString() : "—"}</td>
      <td><span class="registry-state ${d.status === "inactive" ? "inactive" : ""}">${escapeHtml((d.status || "active").toUpperCase())}</span></td>
      <td><button class="registry-edit" data-edit="${escapeHtml(d.deviceId)}">Edit</button>${d.status === "active" ? `<button class="registry-deactivate" data-deactivate="${escapeHtml(d.deviceId)}">Deactivate</button>` : ""}</td>
    </tr>`).join("");
  }
  const registered = document.querySelector(".admin-grid .admin-stat:nth-child(2) strong");
  if (registered) registered.textContent = String(devices.length);
  const deviceStat = document.getElementById("admin-device-count");
  if (deviceStat) deviceStat.textContent = String(devices.filter(d => d.status !== "inactive").length);
}

async function customerRequestsApi(method = "GET", payload) {
  const token = await currentUser.getIdToken();
  const response = await fetch("/.netlify/functions/customer-devices", {
    method, headers: { Authorization: `Bearer ${token}`, ...(payload ? {"Content-Type":"application/json"} : {}) },
    body: payload ? JSON.stringify(payload) : undefined, cache: "no-store"
  });
  const result = await response.json();
  if (!response.ok || !result.ok) throw new Error(result.error || "Customer request operation failed");
  return result;
}
async function loadCustomerRequests() {
  const body = document.getElementById("customer-request-rows");
  try {
    const result = await customerRequestsApi("GET");
    const rows = result.requests || [];
    if(body) body.innerHTML = rows.length ? rows.map(r => `<tr>
      <td>${escapeHtml(r.deviceId)}</td><td>${escapeHtml(r.ownerEmail)}</td>
      <td>${escapeHtml(r.containerId || "—")}</td><td>${escapeHtml(r.crateId || "—")}</td>
      <td>${escapeHtml(r.shipmentId || "—")}</td><td>${escapeHtml(r.commodity || "—")}</td>
      <td>${r.createdAt ? new Date(r.createdAt).toLocaleString() : "—"}</td>
      <td>${escapeHtml((r.status || "").toUpperCase())}${r.status === "pending" ? ` <button class="registry-edit" data-approve="${escapeHtml(r.requestId)}">Approve</button><button class="registry-deactivate" data-reject="${escapeHtml(r.requestId)}">Reject</button>` : ""}</td>
    </tr>`).join("") : '<tr><td colspan="8">No customer registration requests.</td></tr>';
    const passwordBody=document.getElementById("password-request-rows");
    const passwordRows=result.passwordRequests||[];
    const pendingStat=document.getElementById("admin-pending-count");
    if(pendingStat) pendingStat.textContent=String(passwordRows.filter(r=>r.status==="pending").length);
    if(passwordBody) passwordBody.innerHTML=passwordRows.length?passwordRows.map(r=>`<tr><td>${escapeHtml(r.deviceId)}</td><td>${escapeHtml(r.ownerEmail)}</td><td>${r.createdAt?new Date(r.createdAt).toLocaleString():"—"}</td><td>${escapeHtml((r.status||"").toUpperCase())}${r.status==="pending"?` <button class="registry-edit" data-password-approve="${escapeHtml(r.requestId)}">Approve</button><button class="registry-deactivate" data-password-reject="${escapeHtml(r.requestId)}">Reject</button>`:""}</td></tr>`).join(""):'<tr><td colspan="4">No password-change requests.</td></tr>';
  } catch (error) { if(body) body.innerHTML = `<tr><td colspan="8">${escapeHtml(error.message)}</td></tr>`; }
}
document.getElementById("customer-request-rows")?.addEventListener("click", async event => {
  const requestId = event.target.dataset.approve || event.target.dataset.reject;
  if (!requestId) return;
  const action = event.target.dataset.approve ? "approve" : "reject";
  if (!confirm(`${action === "approve" ? "Approve and activate" : "Reject"} this customer registration request?`)) return;
  try { await customerRequestsApi("PATCH", { requestId, action }); await loadCustomerRequests(); await loadDevices(); }
  catch (error) { alert(error.message); }
});
document.getElementById("password-request-rows")?.addEventListener("click",async event=>{
 const requestId=event.target.dataset.passwordApprove||event.target.dataset.passwordReject;
 if(!requestId)return;
 const action=event.target.dataset.passwordApprove?"approvePasswordChange":"rejectPasswordChange";
 if(!confirm(action==="approvePasswordChange"?"Approve this crate password change?":"Reject this crate password change?"))return;
 try{await customerRequestsApi("PATCH",{requestId,action});await loadCustomerRequests();alert("Password request "+(action==="approvePasswordChange"?"approved.":"rejected."));}
 catch(error){alert(error.message);}
});

async function loadDevices() {
  try {
    const result = await api("GET");
    devices = result.devices || [];
    renderRows();
  } catch (error) {
    document.getElementById("registry-rows").innerHTML =
      '<tr><td colspan="10">Could not load device registry. Refresh and try again.</td></tr>';
    message(error.message, true);
  }
}
function resetForm() {
  const form = document.getElementById("device-form");
  form.reset();
  document.getElementById("registry-mode").value = "create";
  document.getElementById("device-id").readOnly = false;
  document.getElementById("device-type").disabled = false;
  document.getElementById("save-device").textContent = "Register device";
  document.getElementById("cancel-edit").hidden = true;
  message("");
}
document.getElementById("device-form").addEventListener("submit", async event => {
  event.preventDefault();
  const creating = document.getElementById("registry-mode").value === "create";
  const payload = {
    deviceId: document.getElementById("device-id").value.trim().toUpperCase(),
    type: document.getElementById("device-type").value,
    containerId: document.getElementById("container-id").value,
    crateId: document.getElementById("crate-id").value,
    shipmentId: document.getElementById("shipment-id").value,
    commodity: document.getElementById("commodity").value,
    status: document.getElementById("device-status").value
  };
  try {
    await api(creating ? "POST" : "PATCH", payload);
    message(creating ? "Device registered successfully." : "Device assignment updated successfully.");
    resetForm();
    await loadDevices();
    await loadPasskeys();
    await loadCustomerRequests();
  } catch (error) { message(error.message, true); }
});
document.getElementById("cancel-edit").addEventListener("click", resetForm);
document.getElementById("registry-rows").addEventListener("click", async event => {
  const editId = event.target.dataset.edit;
  const deactivateId = event.target.dataset.deactivate;
  if (editId) {
    const d = devices.find(item => item.deviceId === editId);
    if (!d) return;
    document.getElementById("registry-mode").value = "edit";
    document.getElementById("device-id").value = d.deviceId;
    document.getElementById("device-id").readOnly = true;
    document.getElementById("device-type").value = d.type;
    document.getElementById("device-type").disabled = true;
    document.getElementById("container-id").value = d.containerId || "";
    document.getElementById("crate-id").value = d.crateId || "";
    document.getElementById("shipment-id").value = d.shipmentId || "";
    document.getElementById("commodity").value = d.commodity || "";
    document.getElementById("device-status").value = d.status || "active";
    document.getElementById("save-device").textContent = "Save changes";
    document.getElementById("cancel-edit").hidden = false;
    message(`Editing ${d.deviceId}. The permanent Device ID and device type cannot be changed.`);
    document.getElementById("registry").scrollIntoView({behavior:"smooth"});
  }
  if (deactivateId) {
    if (!confirm(`Deactivate ${deactivateId}? Its record and history will be retained.`)) return;
    const d = devices.find(item => item.deviceId === deactivateId);
    try {
      await api("PATCH", {...d, status:"inactive"});
      message(`${deactivateId} deactivated. Its history has been retained.`);
      await loadDevices();
    } catch (error) { message(error.message, true); }
  }
});

onAuthStateChanged(auth, async user => {
  if (!user) { location.replace("/login"); return; }
  const google = user.providerData.some(provider => provider.providerId === "google.com");
  if (!google && !user.emailVerified) { await signOut(auth); location.replace("/login"); return; }
  currentUser = user;
  document.getElementById("admin-email").textContent = user.email || "Account";
  try {
    const token = await user.getIdToken(true);
    const response = await fetch("/.netlify/functions/account", {
      headers: { Authorization: `Bearer ${token}` }, cache: "no-store"
    });
    const account = await response.json();
    if (!response.ok || !account.ok) throw new Error(account.error || "Could not verify account");
    if (account.role !== "admin") { loading.hidden = true; denied.hidden = false; return; }
    loading.hidden = true;
    content.hidden = false;
    await loadDevices();
    await loadPasskeys();
    await loadCustomerRequests();
  } catch (error) {
    console.error("Admin authorization check failed:", error);
    loading.hidden = true; denied.hidden = false;
    document.getElementById("admin-denied-message").textContent =
      "Administrator verification could not be completed. Please try again after the backend is available.";
  }
});
