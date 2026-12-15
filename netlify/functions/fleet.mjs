import { getDatabase } from "firebase-admin/database";
import { getFirebaseAdminApp, jsonResponse, verifyRequestUser } from "./utils/firebase-admin.mjs";

export default async request => {
  if (request.method !== "GET") return jsonResponse({ok:false,error:"Method not allowed"},405);
  try {
    const user = await verifyRequestUser(request);
    if (!user || !user.email || user.email_verified !== true) return jsonResponse({ok:false,error:"Verified sign-in required."},401);
    const db = getDatabase(getFirebaseAdminApp());
    const [registrySnap, telemetrySnap] = await Promise.all([
      db.ref("deviceRegistry").get(),
      db.ref("telemetry").get()
    ]);
    const registry = registrySnap.exists() ? registrySnap.val() : {};
    const telemetry = telemetrySnap.exists() ? telemetrySnap.val() : {};
    const devices = Object.entries(registry).map(([deviceId, d]) => {
      const node = telemetry[deviceId];
      const readingsNode = node?.readings || node || {};
      const readings = Array.isArray(readingsNode) ? readingsNode : Object.values(readingsNode).filter(x => x && typeof x === "object");
      const latest = readings.sort((a,b) => Number(a.timestamp || a.time || 0)-Number(b.timestamp || b.time || 0)).at(-1) || null;
      return {
        deviceId, type:d.type || "real", status:d.status || "active",
        containerId:d.containerId || "", crateId:d.crateId || "",
        shipmentId:d.shipmentId || "", commodity:d.commodity || "",
        temperature:latest ? Number(latest.temperature ?? latest.temp) : null,
        humidity:latest ? Number(latest.humidity ?? latest.hum) : null,
        lastSeen:latest ? Number(latest.timestamp || latest.time || 0) : null,
        source:latest ? "ESP32 / CLOUD" : (d.type === "simulated" ? "SIMULATED" : "AWAITING SENSOR")
      };
    }).filter(d => d.status !== "inactive");
    devices.sort((a,b)=>a.deviceId.localeCompare(b.deviceId));
    return jsonResponse({ok:true,devices});
  } catch(error) {
    console.error("Fleet endpoint failed:",error?.stack || error?.message || error);
    return jsonResponse({ok:false,error:"Could not load the FRESHTRACK device fleet."},500);
  }
};
