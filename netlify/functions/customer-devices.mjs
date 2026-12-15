import { getDatabase } from "firebase-admin/database";
import { createHash } from "node:crypto";
import { getFirebaseAdminApp, jsonResponse, verifyRequestUser } from "./utils/firebase-admin.mjs";

const ADMIN_EMAIL = "roshandei06@gmail.com";
const clean = (v, n = 80) => typeof v === "string" ? v.trim().slice(0, n) : "";
const passwordHash = value => createHash("sha256").update(value).digest("hex");
const isAdmin = u => u?.email?.toLowerCase() === ADMIN_EMAIL && u.email_verified === true;

export default async request => {
  if (!["GET", "POST", "PATCH"].includes(request.method)) return jsonResponse({ok:false,error:"Method not allowed"},405);
  let stage = "request_start";
  try {
    stage = "verify_user";
    const user = await verifyRequestUser(request);
    if (!user || !user.email || user.email_verified !== true) return jsonResponse({ok:false,error:"A verified signed-in account is required."},401);
    stage = "initialize_admin_app";
    const adminApp = getFirebaseAdminApp();
    stage = "get_database_instance";
    const db = getDatabase(adminApp);
    stage = "create_database_reference";
    const requestsRef = db.ref("deviceRegistrationRequests");

    if (request.method === "GET") {
      if (isAdmin(user)) {
        const [snap, passwordSnap] = await Promise.all([requestsRef.get(), db.ref("passwordChangeRequests").get()]);
        const requests = snap.exists() ? Object.entries(snap.val()).map(([requestId, value]) => ({requestId,...value})) : [];
        const passwordRequests = passwordSnap.exists() ? Object.entries(passwordSnap.val()).map(([requestId,value])=>({requestId,deviceId:value.deviceId,ownerEmail:value.ownerEmail,status:value.status,createdAt:value.createdAt,reviewedAt:value.reviewedAt})) : [];
        requests.sort((a,b)=>(b.createdAt||0)-(a.createdAt||0));
        passwordRequests.sort((a,b)=>(b.createdAt||0)-(a.createdAt||0));
        return jsonResponse({ok:true,requests,passwordRequests});
      }
      const [reqSnap, deviceSnap] = await Promise.all([requestsRef.get(), db.ref("deviceRegistry").get()]);
      const requests = reqSnap.exists() ? Object.entries(reqSnap.val()).filter(([,v])=>v.ownerUid===user.uid).map(([requestId,value])=>({requestId,...value})) : [];
      const devices = deviceSnap.exists() ? Object.entries(deviceSnap.val()).filter(([,v])=>v.ownerUid===user.uid).map(([deviceId,value])=>({deviceId,...value})) : [];
      return jsonResponse({ok:true,requests,devices});
    }

    const body = await request.json();
    if (request.method === "POST") {
      if (body.action !== "requestRegistration") return jsonResponse({ok:false,error:"Unknown action."},400);
      const deviceId = clean(body.deviceId,32).toUpperCase();
      if (!/^[A-Z0-9_-]{3,32}$/.test(deviceId)) return jsonResponse({ok:false,error:"Enter a valid Device ID (3–32 letters, numbers, _ or -)."},400);
      stage = "check_device_id";
      const deviceRef = db.ref("deviceRegistry/"+deviceId);
      const existing = await deviceRef.get();
      if (existing.exists()) {
        if (existing.val().ownerUid === user.uid) return jsonResponse({ok:false,error:"This crate is already assigned to your account. Use Update crate details instead."},409);
        return jsonResponse({ok:false,error:"This Device ID is already registered. Contact FRESHTRACK support."},409);
      }
      const allRequests = await requestsRef.get();
      if (allRequests.exists()) {
        const pending = Object.entries(allRequests.val()).find(([,r])=>r.deviceId===deviceId && r.status==="pending");
        if (pending && pending[1].ownerUid !== user.uid) return jsonResponse({ok:false,error:"This Device ID already has a pending registration."},409);
      }
      const now=Date.now();
      const record={
        deviceId,type:"real",status:"active",
        containerId:clean(body.containerId,50),crateId:clean(body.crateId,50),
        shipmentId:clean(body.shipmentId,50),commodity:clean(body.commodity,60),
        ownerUid:user.uid,ownerEmail:user.email,registrationSource:"customer-self-service",
        registeredAt:now,createdAt:now,updatedAt:now
      };
      stage="activate_customer_device";
      const result=await deviceRef.transaction(current=>current?undefined:record);
      if(!result.committed) return jsonResponse({ok:false,error:"This Device ID was registered by another account. Contact FRESHTRACK support."},409);
      try {
        await db.ref("auditLog").push({action:"CUSTOMER_DEVICE_SELF_REGISTERED",targetId:deviceId,actorUid:user.uid,actorEmail:user.email,timestamp:now,after:record});
      } catch(auditError) {
        console.error("Self-registration audit write failed:",auditError?.message||"unknown error");
      }
      return jsonResponse({ok:true,device:record,message:"Crate registered and activated. The initial crate password is CRT001."},201);
    }

    if (!isAdmin(user)) {
      const action = clean(body.action,40);
      const deviceId = clean(body.deviceId,32).toUpperCase();
      if (action === "updateDetails") {
        const ref = db.ref("deviceRegistry/"+deviceId);
        const snap = await ref.get();
        if (!snap.exists() || snap.val().ownerUid !== user.uid) return jsonResponse({ok:false,error:"This crate is not assigned to your account."},403);
        const before = snap.val();
        const updates = {containerId:clean(body.containerId,50),crateId:clean(body.crateId,50),shipmentId:clean(body.shipmentId,50),commodity:clean(body.commodity,60),updatedAt:Date.now(),updatedBy:user.uid};
        await ref.update(updates);
        try { await db.ref("auditLog").push({action:"CUSTOMER_UPDATED_CRATE_DETAILS",targetId:deviceId,actorUid:user.uid,actorEmail:user.email,timestamp:Date.now(),before,after:{...before,...updates}}); }
        catch(auditError) { console.error("Customer detail audit write failed:",auditError?.message||"unknown error"); }
        return jsonResponse({ok:true,device:{deviceId,...before,...updates}});
      }
      if (action === "requestPasswordChange") {
        const newPassword = clean(body.newPassword,100);
        if (newPassword.length < 6) return jsonResponse({ok:false,error:"Choose a password with at least 6 characters."},400);
        const ref = db.ref("deviceRegistry/"+deviceId);
        const snap = await ref.get();
        if (!snap.exists() || snap.val().ownerUid !== user.uid) return jsonResponse({ok:false,error:"This crate is not assigned to your account."},403);
        const queue = db.ref("passwordChangeRequests");
        const all = await queue.get();
        const duplicate = all.exists() && Object.values(all.val()).some(x=>x.deviceId===deviceId && x.ownerUid===user.uid && x.status==="pending");
        if (duplicate) return jsonResponse({ok:false,error:"A password-change request for this crate is already pending."},409);
        const record={deviceId,ownerUid:user.uid,ownerEmail:user.email,newPasswordHash:passwordHash(newPassword),status:"pending",createdAt:Date.now()};
        const created=await queue.push(record);
        try { await db.ref("auditLog").push({action:"CUSTOMER_REQUESTED_CRATE_PASSWORD_CHANGE",targetId:deviceId,actorUid:user.uid,actorEmail:user.email,timestamp:Date.now()}); }
        catch(auditError) { console.error("Password request audit write failed:",auditError?.message||"unknown error"); }
        return jsonResponse({ok:true,requestId:created.key,status:"pending"},201);
      }
      return jsonResponse({ok:false,error:"Administrator access required for this action."},403);
    }
    const requestId = clean(body.requestId,120);
    const action = clean(body.action,40);
    if (action === "approvePasswordChange" || action === "rejectPasswordChange") {
      const ref=db.ref("passwordChangeRequests/"+requestId);
      const snap=await ref.get();
      if(!snap.exists() || snap.val().status!=="pending") return jsonResponse({ok:false,error:"Pending password-change request not found."},404);
      const record=snap.val();
      if(action==="approvePasswordChange") await db.ref("deviceRegistry/"+record.deviceId).update({passwordHash:record.newPasswordHash,passwordUpdatedAt:Date.now(),passwordUpdatedBy:user.email});
      await ref.update({status:action==="approvePasswordChange"?"approved":"rejected",reviewedAt:Date.now(),reviewedBy:user.email,newPasswordHash:null});
      try { await db.ref("auditLog").push({action:action==="approvePasswordChange"?"CRATE_PASSWORD_CHANGE_APPROVED":"CRATE_PASSWORD_CHANGE_REJECTED",targetId:record.deviceId,actorUid:user.uid,actorEmail:user.email,timestamp:Date.now(),requestId}); }
      catch(auditError) { console.error("Password review audit write failed:",auditError?.message||"unknown error"); }
      return jsonResponse({ok:true,status:action==="approvePasswordChange"?"approved":"rejected"});
    }
    if (!requestId || !["approve","reject"].includes(action)) return jsonResponse({ok:false,error:"Invalid approval request."},400);
    const ref = requestsRef.child(requestId);
    const snap = await ref.get();
    if (!snap.exists()) return jsonResponse({ok:false,error:"Registration request not found."},404);
    const record = snap.val();
    if (record.status !== "pending") return jsonResponse({ok:false,error:"This request has already been processed."},409);
    if (action === "reject") {
      await ref.update({status:"rejected",reviewedAt:Date.now(),reviewedBy:user.email});
    } else {
      const deviceRef = db.ref("deviceRegistry/"+record.deviceId);
      const result = await deviceRef.transaction(current => {
        if (current) return;
        return {
          deviceId:record.deviceId,type:"real",status:"active",
          containerId:record.containerId||"",crateId:record.crateId||"",
          shipmentId:record.shipmentId||"",commodity:record.commodity||"",
          ownerUid:record.ownerUid,ownerEmail:record.ownerEmail,
          registrationSource:"customer-approved",registeredAt:Date.now(),
          createdAt:Date.now(),updatedAt:Date.now(),approvedBy:user.email
        };
      });
      if (!result.committed) return jsonResponse({ok:false,error:"Device ID is already in the registry. Review the existing record."},409);
      await ref.update({status:"approved",reviewedAt:Date.now(),reviewedBy:user.email});
    }
    await db.ref("auditLog").push({action:action==="approve"?"CUSTOMER_DEVICE_REQUEST_APPROVED":"CUSTOMER_DEVICE_REQUEST_REJECTED",targetId:record.deviceId,actorUid:user.uid,actorEmail:user.email,timestamp:Date.now(),requestId});
    return jsonResponse({ok:true,status:action==="approve"?"approved":"rejected"});
  } catch(error) {
    if (error instanceof SyntaxError) return jsonResponse({ok:false,error:"Invalid JSON request."},400);
    console.error("Customer device workflow failed at",stage, error?.stack || error?.message || "unknown error");
    return jsonResponse({ok:false,error:"Customer device service failed during "+stage+". Please share this exact stage with the project administrator."},500);
  }
};