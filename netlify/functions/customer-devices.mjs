import { getDatabase } from "firebase-admin/database";
import { getFirebaseAdminApp, jsonResponse, verifyRequestUser } from "./utils/firebase-admin.mjs";

const ADMIN_EMAIL = "roshandei06@gmail.com";
const clean = (v, n = 80) => typeof v === "string" ? v.trim().slice(0, n) : "";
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
        const snap = await requestsRef.get();
        const requests = snap.exists() ? Object.entries(snap.val()).map(([requestId, value]) => ({requestId,...value})) : [];
        requests.sort((a,b)=>(b.createdAt||0)-(a.createdAt||0));
        return jsonResponse({ok:true,requests});
      }
      const [reqSnap, deviceSnap] = await Promise.all([
        requestsRef.orderByChild("ownerUid").equalTo(user.uid).get(),
        db.ref("deviceRegistry").orderByChild("ownerUid").equalTo(user.uid).get()
      ]);
      const requests = reqSnap.exists() ? Object.entries(reqSnap.val()).map(([requestId,value])=>({requestId,...value})) : [];
      const devices = deviceSnap.exists() ? Object.values(deviceSnap.val()) : [];
      return jsonResponse({ok:true,requests,devices});
    }

    const body = await request.json();
    if (request.method === "POST") {
      if (body.action !== "requestRegistration") return jsonResponse({ok:false,error:"Unknown action."},400);
      const deviceId = clean(body.deviceId,32).toUpperCase();
      if (!/^[A-Z0-9_-]{3,32}$/.test(deviceId)) return jsonResponse({ok:false,error:"Enter a valid Device ID (3–32 letters, numbers, _ or -)."},400);
      stage = "check_device_id";
      const existing = await db.ref("deviceRegistry/"+deviceId).get();
      if (existing.exists()) return jsonResponse({ok:false,error:"This Device ID is already registered. Contact FRESHTRACK support."},409);
      stage = "check_pending_request";
      // Read the request collection and filter in code. This avoids requiring a
      // Realtime Database .indexOn rule for deviceId while database rules remain locked.
      const allRequests = await requestsRef.get();
      if (allRequests.exists()) {
        const existingPending = Object.entries(allRequests.val()).find(([, r]) =>
          r.deviceId === deviceId && r.status === "pending"
        );
        if (existingPending) {
          const [requestId, existingRequest] = existingPending;
          if (existingRequest.ownerUid === user.uid) {
            return jsonResponse({ok:true,alreadySubmitted:true,request:{requestId,...existingRequest}},200);
          }
          return jsonResponse({ok:false,error:"A registration request for this Device ID is already pending."},409);
        }
      }
      const record = {
        deviceId, containerId:clean(body.containerId,50), crateId:clean(body.crateId,50),
        shipmentId:clean(body.shipmentId,50), commodity:clean(body.commodity,60),
        ownerUid:user.uid, ownerEmail:user.email, status:"pending", createdAt:Date.now()
      };
      stage = "save_registration_request";
      const created = await requestsRef.push(record);
      try {
        stage = "write_audit_log";
        await db.ref("auditLog").push({action:"CUSTOMER_DEVICE_REGISTRATION_REQUESTED",targetId:deviceId,actorUid:user.uid,actorEmail:user.email,timestamp:Date.now(),after:record});
      } catch (auditError) {
        console.error("Registration audit log write failed:",auditError?.message||"unknown error");
      }
      return jsonResponse({ok:true,request:{requestId:created.key,...record}},201);
    }

    if (!isAdmin(user)) return jsonResponse({ok:false,error:"Administrator access required."},403);
    const requestId = clean(body.requestId,120);
    const action = clean(body.action,20);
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