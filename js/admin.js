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
const loading = document.getElementById("admin-loading");
const content = document.getElementById("admin-content");
const denied = document.getElementById("admin-denied");

document.getElementById("admin-signout").addEventListener("click", async () => {
  await signOut(auth);
  location.replace("/login");
});

onAuthStateChanged(auth, async user => {
  if (!user) {
    location.replace("/login");
    return;
  }

  const isGoogle = user.providerData.some(provider => provider.providerId === "google.com");
  if (!isGoogle && !user.emailVerified) {
    await signOut(auth);
    location.replace("/login");
    return;
  }

  document.getElementById("admin-email").textContent = user.email || "Account";

  try {
    const token = await user.getIdToken(true);
    const response = await fetch("/.netlify/functions/account", {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store"
    });
    const account = await response.json();
    if (!response.ok || !account.ok) throw new Error(account.error || "Could not verify account");
    if (account.role !== "admin") {
      loading.hidden = true;
      denied.hidden = false;
      return;
    }
    loading.hidden = true;
    content.hidden = false;
  } catch (error) {
    console.error("Admin authorization check failed:", error);
    loading.hidden = true;
    denied.hidden = false;
    document.getElementById("admin-denied-message").textContent =
      "Administrator verification could not be completed. Please try again after the backend is available.";
  }
});
