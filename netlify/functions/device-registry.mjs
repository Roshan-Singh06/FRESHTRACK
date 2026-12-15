import { getDatabase } from "firebase-admin/database";
import { getFirebaseAdminApp, jsonResponse, verifyRequestUser } from "./utils/firebase-admin.mjs";

const ADMIN_EMAIL = "roshandei06@gmail.com";
const ROOT = "deviceRegistry";
const ID_RE = /^[A-Z0-9_-]{3,32}$/;

async function requireAdmin(request) {
  const user = await verifyRequestUser(request);
  if (!user || !user.email || user.email.toLowerCase() !== ADMIN_EMAIL || user.email_verified !== true) {
    return null;
  }
  return user;
}

function clean(value, max = 80) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function validPayload(body, creating) {
  const deviceId = clean(body.deviceId, 32).toUpperCase();
  const type = clean(body.type, 12).toLowerCase();
  const status = clean(body.status || "active", 12).toLowerCase();
  if (!ID_RE.test(deviceId)) throw new Error("Device ID must contain 3–32 letters, numbers, hyphens or underscores.");
  if (creating && !["real", "simulated"].includes(type)) throw new Error("Choose REAL or SIMULATED for a new device.");
  if (!["active", "inactive"].includes(status)) throw new Error("Invalid device status.");
  return {
    deviceId,
    type: creating ? type : undefined,
    containerId: clean(body.containerId, 50),
    crateId: clean(body.crateId, 50),
    shipmentId: clean(body.shipmentId, 50),
    commodity: clean(body.commodity, 60),
    status,
    updatedAt: Date.now()
  };
}

export default async request => {
  if (!["GET", "POST", "PATCH"].includes(request.method)) {
    return jsonResponse({ ok: false, error: "Method not allowed" }, 405);
  }

  try {
    const actor = await requireAdmin(request);
    if (!actor) return jsonResponse({ ok: false, error: "Administrator access required" }, 403);

    const db = getDatabase(getFirebaseAdminApp());
    const registry = db.ref(ROOT);

    if (request.method === "GET") {
      const snap = await registry.get();
      const devices = snap.exists() ? Object.values(snap.val()) : [];
      devices.sort((a, b) => String(a.deviceId).localeCompare(String(b.deviceId)));
      return jsonResponse({ ok: true, devices });
    }

    const body = await request.json();
    const data = validPayload(body, request.method === "POST");
    const ref = registry.child(data.deviceId);

    if (request.method === "POST") {
      const existing = await ref.get();
      if (existing.exists()) return jsonResponse({ ok: false, error: "That Device ID is already registered." }, 409);
      const record = {
        ...data,
        type: data.type,
        createdAt: Date.now(),
        createdBy: actor.uid,
        updatedBy: actor.uid
      };
      await ref.set(record);
      await db.ref("auditLog").push({
        action: "DEVICE_CREATED", targetId: data.deviceId, actorUid: actor.uid,
        actorEmail: actor.email, timestamp: Date.now(), after: record
      });
      return jsonResponse({ ok: true, device: record }, 201);
    }

    const existing = await ref.get();
    if (!existing.exists()) return jsonResponse({ ok: false, error: "Device ID not found." }, 404);
    const old = existing.val();
    const updates = { ...data, type: old.type, createdAt: old.createdAt, createdBy: old.createdBy, updatedBy: actor.uid };
    await ref.update(updates);
    const updated = { ...old, ...updates };
    await db.ref("auditLog").push({
      action: old.status === "active" && updates.status === "inactive" ? "DEVICE_DEACTIVATED" : "DEVICE_UPDATED",
      targetId: data.deviceId, actorUid: actor.uid, actorEmail: actor.email,
      timestamp: Date.now(), before: old, after: updated
    });
    return jsonResponse({ ok: true, device: updated });
  } catch (error) {
    if (error instanceof SyntaxError) return jsonResponse({ ok: false, error: "Invalid JSON request." }, 400);
    if (error.message?.startsWith("Device ID") || error.message?.startsWith("Choose") || error.message?.startsWith("Invalid")) {
      return jsonResponse({ ok: false, error: error.message }, 400);
    }
    console.error("FRESHTRACK device registry failed:", error?.message || "unknown error");
    return jsonResponse({ ok: false, error: "Device registry operation failed. Check Netlify function logs." }, 500);
  }
};
