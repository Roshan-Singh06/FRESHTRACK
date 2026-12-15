import { createHash, timingSafeEqual } from "node:crypto";
import { getDatabase } from "firebase-admin/database";
import { getFirebaseAdminApp, jsonResponse } from "./utils/firebase-admin.mjs";

const DEFAULT_PASSWORD = "CRT001";
const hash = value => createHash("sha256").update(value).digest();
const same = (a,b) => a.length === b.length && timingSafeEqual(a,b);

export default async request => {
  if (request.method !== "POST") return jsonResponse({ok:false,error:"Method not allowed"},405);
  try {
    const body = await request.json();
    const deviceId = String(body.deviceId || "").trim().toUpperCase();
    const password = String(body.password || "");
    if (!/^[A-Z0-9_-]{3,32}$/.test(deviceId) || !password || password.length > 100) {
      return jsonResponse({ok:false,error:"Enter the device ID and crate password."},400);
    }
    const db = getDatabase(getFirebaseAdminApp());
    const deviceSnap = await db.ref("deviceRegistry/"+deviceId).get();
    if (!deviceSnap.exists()) {
      const match = deviceId.match(/^CRATEX(\\d{3})$/);
      const demoNumber = Number(match?.[1] || 0);
      if (demoNumber >= 2 && demoNumber <= 10 && password === DEFAULT_PASSWORD) {
        const now = Date.now();
        const readings = [];
        for (let i=59; i>=0; i--) {
          const timestamp = now - i*60000;
          const wave = Math.sin((new Date(timestamp).getMinutes()+demoNumber*7)/8);
          readings.push({timestamp,temperature:Number((5.2+wave*1.1+((demoNumber%5)-2)*.18).toFixed(1)),humidity:Math.round(70+wave*5+((demoNumber%4)-1)*1.5)});
        }
        return jsonResponse({ok:true,device:{deviceId,type:"simulated",status:"active",containerId:"DEMO-CONTAINER",crateId:"CRATE-"+String(demoNumber).padStart(3,"0"),shipmentId:"DEMO-SHIPMENT",commodity:"Demo shipment"},readings});
      }
      return jsonResponse({ok:false,error:"This device is not registered."},404);
    }
    const device = deviceSnap.val();
    if (device.status === "inactive") return jsonResponse({ok:false,error:"This device is inactive."},403);
    const storedHash = device.passwordHash ? Buffer.from(device.passwordHash,"hex") : hash(DEFAULT_PASSWORD);
    if (!same(hash(password),storedHash)) return jsonResponse({ok:false,error:"Incorrect crate password."},403);
    const telemetrySnap = await db.ref("telemetry/"+deviceId+"/readings").get();
    const raw = telemetrySnap.exists() ? telemetrySnap.val() : {};
    const readings = (Array.isArray(raw) ? raw : Object.values(raw)).filter(x => x && typeof x === "object").map(x => ({
      timestamp:Number(x.timestamp || x.time || x.ts || 0),
      temperature:Number(x.temperature ?? x.temp),
      humidity:Number(x.humidity ?? x.hum)
    })).filter(x => Number.isFinite(x.timestamp) && Number.isFinite(x.temperature) && Number.isFinite(x.humidity)).sort((a,b)=>a.timestamp-b.timestamp).slice(-1500);
    return jsonResponse({ok:true,device:{
      deviceId, type:device.type || "real", status:device.status || "active",
      containerId:device.containerId || "", crateId:device.crateId || "",
      shipmentId:device.shipmentId || "", commodity:device.commodity || ""
    },readings});
  } catch(error) {
    if (error instanceof SyntaxError) return jsonResponse({ok:false,error:"Invalid request."},400);
    console.error("Device access failed:",error?.stack || error?.message || error);
    return jsonResponse({ok:false,error:"Device data could not be loaded."},500);
  }
};
