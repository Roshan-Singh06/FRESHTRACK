import { jsonResponse, verifyRequestUser } from "./utils/firebase-admin.mjs";

const ADMIN_EMAIL = "roshandei06@gmail.com";

export default async (request) => {
  if (request.method !== "GET") {
    return jsonResponse({ ok: false, error: "Method not allowed" }, 405);
  }

  try {
    const user = await verifyRequestUser(request);
    if (!user) return jsonResponse({ ok: false, error: "Sign-in required" }, 401);

    if (!user.email || user.email_verified !== true) {
      return jsonResponse({ ok: false, error: "A verified account is required" }, 403);
    }

    const isAdmin = user.email.toLowerCase() === ADMIN_EMAIL;

    return jsonResponse({
      ok: true,
      uid: user.uid,
      email: user.email,
      role: isAdmin ? "admin" : "user"
    });
  } catch (error) {
    console.error("FRESHTRACK account verification failed:", error?.message || "unknown error");
    return jsonResponse({ ok: false, error: "Account verification failed" }, 401);
  }
};
