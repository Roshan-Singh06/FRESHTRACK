import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { getAuth,onAuthStateChanged,signOut } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
const firebaseConfig={apiKey:"AIzaSyAk0hUEUjtkIoTCGYEcff2X7jqqU2YsaWQ",authDomain:"freshtrack-9b6e9.firebaseapp.com",databaseURL:"https://freshtrack-9b6e9-default-rtdb.asia-southeast1.firebasedatabase.app",projectId:"freshtrack-9b6e9",storageBucket:"freshtrack-9b6e9.firebasestorage.app",messagingSenderId:"531552013926",appId:"1:531552013926:web:b197028b3c3269fb5967a7"};
const auth=getAuth(initializeApp(firebaseConfig));
onAuthStateChanged(auth,async user=>{
  if(!user){location.replace("/login.html");return;}
  const google=user.providerData.some(p=>p.providerId==="google.com");
  if(!google&&!user.emailVerified){await signOut(auth);location.replace("/login.html");return;}
  document.documentElement.classList.add("authenticated");
  const el=document.getElementById("account-email");if(el)el.textContent=user.email||"Account";
  document.getElementById("sign-out")?.addEventListener("click",async()=>{await signOut(auth);location.replace("/login.html");},{once:true});
});
