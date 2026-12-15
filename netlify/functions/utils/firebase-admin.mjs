import { cert, getApps, initializeApp } from "firebase-admin/app";

const DATABASE_URL = "https://freshtrack-9b6e9-default-rtdb.asia-southeast1.firebasedatabase.app";

export function getFirebaseAdminApp() {
  const existing = getApps()[0];
  if (existing) return existing;

  const rawCredentials = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!rawCredentials) throw new Error("FIREBASE_SERVICE_ACCOUNT is not configured");

  const serviceAccount = JSON.parse(rawCredentials);
  if (!serviceAccount.project_id || !serviceAccount.client_email || !serviceAccount.private_key) {
    throw new Error("Service-account JSON is missing required fields");
  }

  return initializeApp({
    credential: cert({
      projectId: serviceAccount.project_id,
      clientEmail: serviceAccount.client_email,
      privateKey: serviceAccount.private_key.replace(/\\n/g, "\n")
    }),
    databaseURL: DATABASE_URL
  });
}

export function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store"
    }
  });
}

export async function verifyRequestUser(request) {
  const authorization = request.headers.get("authorization") || "";
  const match = authorization.match(/^Bearer\s+(.+)$/i);
  if (!match) return null;

  const { getAuth } = await import("firebase-admin/auth");
  const decoded = await getAuth(getFirebaseAdminApp()).verifyIdToken(match[1], true);
  return decoded;
}
