import { initializeApp, cert, getApps } from "firebase-admin/app";
import { getDatabase } from "firebase-admin/database";

const headers = {
  "Content-Type": "application/json",
  "Cache-Control": "no-store"
};

export default async (request) => {
  if (request.method !== "GET") {
    return new Response(JSON.stringify({ ok: false, error: "Method not allowed" }), {
      status: 405,
      headers: { ...headers, Allow: "GET" }
    });
  }

  try {
    const rawCredentials = process.env.FIREBASE_SERVICE_ACCOUNT;
    if (!rawCredentials) {
      throw new Error("FIREBASE_SERVICE_ACCOUNT is not configured");
    }

    const serviceAccount = JSON.parse(rawCredentials);
    if (!serviceAccount.project_id || !serviceAccount.client_email || !serviceAccount.private_key) {
      throw new Error("Service-account JSON is missing required fields");
    }

    const app = getApps().length
      ? getApps()[0]
      : initializeApp({
          credential: cert({
            projectId: serviceAccount.project_id,
            clientEmail: serviceAccount.client_email,
            privateKey: serviceAccount.private_key
          }),
          databaseURL: "https://freshtrack-9b6e9-default-rtdb.asia-southeast1.firebasedatabase.app"
        });

    // Admin SDK access is server-side and bypasses client database rules.
    // This endpoint returns only a health result, never database contents or credentials.
    await getDatabase(app).ref("/").get();

    return new Response(JSON.stringify({
      ok: true,
      firebaseAdmin: "initialized",
      realtimeDatabase: "connected"
    }), { status: 200, headers });
  } catch (error) {
    // Do not expose credential values, private keys, or raw SDK error details.
    console.error("FRESHTRACK Firebase health check failed:", error?.message || "unknown error");
    return new Response(JSON.stringify({
      ok: false,
      error: "Firebase backend connection failed. Check Netlify function logs."
    }), { status: 500, headers });
  }
};
