import { createHash, randomBytes } from "node:crypto";
import { getDatabase } from "firebase-admin/database";
import { getFirebaseAdminApp, jsonResponse, verifyRequestUser } from "./utils/firebase-admin.mjs";

const ADMIN = "roshandei06@gmail.com";
const db = () => getDatabase(getFirebaseAdminApp());
const hash = value => createHash("sha256").update(value).digest("hex");
const clean = (v, n=80) => typeof v === "string" ? v.trim().slice(0,n) : "";
const isAdmin = user => user?.email?.toLowerCase() === ADMIN && user.email_verified === true;

export default async request => {
  if (!["GET","POST"].includes(request.method)) return jsonResponse({ok:false,error:"Method not allowed"},405);
  try {
    const user = await verifyRequestUser(request);
    if (!user || !user.email || user.email_verified !== true) return jsonResponse({ok:false,error:"Sign-in with a verified account is required."},401);
    const database = db();

    if (request.method === "GET") {
      if (!isAdmin(user)) return jsonResponse({ok:false,error:"Administrator access required."},403);
      const snap = await database.ref("registrationPasskeys").get();
      const keys = snap.exists() ? Object.values(snap.val()).map(k => ({
        label:k.label, status:k.status, createdAt:k.createdAt, createdByEmail:k.createdByEmail,
        usedAt:k.usedAt || null, usedByEmail:k.usedByEmail || null, deviceId:k.deviceId || null
      })) : [];
      keys.sort((a,b)=>(b.createdAt||0)-(a.createdAt||0));
      return jsonResponse({ok:true,passkeys:keys});
    }

    const body = await request.json();
    if (body.action === "createPasskey") {
      if (!isAdmin(user)) return jsonResponse({ok:false,error:"Administrator access required."},403);
      const label = clean(body.label,60);
      const raw = randomBytes(18).toString("base64url").toUpperCase();
      const token = "FT-" + raw;
      const keyId = hash(token);
      const record = {label,status:"unused",createdAt:Date.now(),createdBy:user.uid,createdByEmail:user.email};
      await database.ref("registrationPasskeys/"+keyId).set(record);
      await database.ref("auditLog").push({action:"PASSKEY_CREATED",actorUid:user.uid,actorEmail:user.email,timestamp:Date.now(),label});
      return jsonResponse({ok:true,passkey:token,label},201);
    }

    if (body.action === "registerDevice") {
      const deviceId = clean(body.deviceId,32).toUpperCase();
      if (!/^[A-Z0-9_-]{3,32}$/.test(deviceId)) return jsonResponse({ok:false,error:"Enter a valid Device ID (3–32 letters, numbers, _ or -)."},400);
      const passkey = clean(body.passkey,80).toUpperCase();
      if (!passkey) return jsonResponse({ok:false,error:"Enter the administrator-issued passkey."},400);
      const ref = database.ref("deviceRegistry/"+deviceId);
      const exists = await ref.get();
      if (exists.exists()) return jsonResponse({ok:false,error:"This Device ID is already registered. Contact FRESHTRACK support."},409);
      const keyRef = database.ref("registrationPasskeys/"+hash(passkey));
      let used = false;
      const result = await keyRef.transaction(current => {
        if (!current || current.status !== "unused") return;
        used = true;
        return {...current,status:"used",usedAt:Date.now(),usedBy:user.uid,usedByEmail:user.email,deviceId};
      });
      if (!result.committed || !used) return jsonResponse({ok:false,error:"Passkey is invalid, expired, revoked or already used."},403);
      const record = {
        deviceId,type:"real",status:"active",
        containerId:clean(body.containerId,50),crateId:clean(body.crateId,50),
        shipmentId:clean(body.shipmentId,50),commodity:clean(body.commodity,60),
        ownerUid:user.uid,ownerEmail:user.email,registrationSource:"customer-passkey",
        registeredAt:Date.now(),createdAt:Date.now(),updatedAt:Date.now()
      };
      await ref.set(record);
      await database.ref("auditLog").push({action:"DEVICE_ACTIVATED_BY_CUSTOMER",targetId:deviceId,actorUid:user.uid,actorEmail:user.email,timestamp:Date.now(),after:record});
      return jsonResponse({ok:true,device:record},201);
    }

    return jsonResponse({ok:false,error:"Unknown action."},400);
  } catch(error) {
    if (error instanceof SyntaxError) return jsonResponse({ok:false,error:"Invalid JSON request."},400);
    console.error("FRESHTRACK registration operation failed:",error?.message||"unknown error");
    return jsonResponse({ok:false,error:"Registration service failed. Please try again later."},500);
  }
};
