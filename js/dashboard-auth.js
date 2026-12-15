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
const roleBadge = document.getElementById("account-role");
const adminControlLink = document.getElementById("admin-control-link");

onAuthStateChanged(auth, async user => {
  if (!user) {
    location.replace("/login.html");
    return;
  }

  const google = user.providerData.some(p => p.providerId === "google.com");
  if (!google && !user.emailVerified) {
    await signOut(auth);
    location.replace("/login.html");
    return;
  }

  document.documentElement.classList.add("authenticated");
  const isAdminEmail = (user.email || "").toLowerCase() === "roshandei06@gmail.com";
  if (adminControlLink && isAdminEmail) adminControlLink.hidden = false;
  const email = document.getElementById("account-email");
  if (email) email.textContent = user.email || "Account";

  document.getElementById("sign-out")?.addEventListener("click", async () => {
    await signOut(auth);
    location.replace("/login.html");
  }, { once: true });

  try {
    const idToken = await user.getIdToken(true);
    const response = await fetch("/.netlify/functions/account", {
      method: "GET",
      headers: { Authorization: `Bearer ${idToken}` },
      cache: "no-store"
    });
    const result = await response.json();

    if (!response.ok || !result.ok) {
      throw new Error(result.error || "Account verification failed");
    }

    roleBadge.textContent = result.role === "admin" ? "ADMIN" : "REGISTERED USER";
    roleBadge.dataset.role = result.role;
    if (adminControlLink) adminControlLink.hidden = !isAdminEmail || result.role !== "admin";
    roleBadge.title = result.role === "admin"
      ? "Administrator access verified by FRESHTRACK backend"
      : "Account identity verified by FRESHTRACK backend";
  } catch (error) {
    console.error("FRESHTRACK backend account check failed:", error);
    roleBadge.textContent = "ROLE UNVERIFIED";
    roleBadge.dataset.role = "unknown";
    if (adminControlLink) adminControlLink.hidden = !isAdminEmail;
    roleBadge.title = "Backend role verification is unavailable. Management actions remain disabled.";
  }
});
