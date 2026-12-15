import {initializeApp} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import {getAuth,onAuthStateChanged,signOut} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
const config={apiKey:"AIzaSyAk0hUEUjtkIoTCGYEcff2X7jqqU2YsaWQ",authDomain:"freshtrack-9b6e9.firebaseapp.com",databaseURL:"https://freshtrack-9b6e9-default-rtdb.asia-southeast1.firebasedatabase.app",projectId:"freshtrack-9b6e9",storageBucket:"freshtrack-9b6e9.firebasestorage.app",messagingSenderId:"531552013926",appId:"1:531552013926:web:b197028b3c3269fb5967a7"};
const auth=getAuth(initializeApp(config));
const esc=v=>String(v??"—").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
document.getElementById("customer-signout").addEventListener("click",async()=>{await signOut(auth);location.replace("/login");});
onAuthStateChanged(auth,async user=>{
 if(!user){location.replace("/login");return;}
 const google=user.providerData.some(p=>p.providerId==="google.com");
 if(!google&&!user.emailVerified){await signOut(auth);location.replace("/login");return;}
 document.getElementById("customer-email").textContent=user.email||"Account";
 try{
  const token=await user.getIdToken(true);
  const response=await fetch("/.netlify/functions/customer-devices",{headers:{Authorization:"Bearer "+token},cache:"no-store"});
  const data=await response.json();if(!response.ok||!data.ok)throw new Error(data.error||"Could not load your devices.");
  const devices=data.devices||[],requests=data.requests||[];
  document.getElementById("active-rows").innerHTML=devices.length?devices.map(d=>`<tr><td>${esc(d.deviceId)}</td><td>${esc(d.containerId)}</td><td>${esc(d.crateId)}</td><td>${esc(d.shipmentId)}</td><td>${esc(d.commodity)}</td><td><span class="state approved">${esc((d.status||"active").toUpperCase())}</span></td><td><a href="/device/${encodeURIComponent(d.deviceId)}">View data</a> · <a href="/register/${encodeURIComponent(d.deviceId)}">Update</a></td></tr>`).join(""):'<tr><td colspan="7">No active crates have been assigned to your account yet.</td></tr>';
  document.getElementById("request-rows").innerHTML=requests.length?requests.map(r=>`<tr><td>${esc(r.deviceId)}</td><td>${esc(r.crateId)}</td><td>${esc(r.commodity)}</td><td>${r.createdAt?new Date(r.createdAt).toLocaleString():"—"}</td><td><span class="state ${r.status==="approved"?"approved":""}">${esc((r.status||"").toUpperCase())}</span></td></tr>`).join(""):'<tr><td colspan="5">No registration requests submitted.</td></tr>';
 }catch(error){document.getElementById("customer-message").textContent=error.message;}
 setInterval(async()=>{
  try{
   const freshToken=await user.getIdToken(true);
   const freshResponse=await fetch("/.netlify/functions/customer-devices",{headers:{Authorization:"Bearer "+freshToken},cache:"no-store"});
   const freshData=await freshResponse.json();
   if(!freshResponse.ok||!freshData.ok)throw new Error(freshData.error||"Could not refresh crates.");
   const freshDevices=freshData.devices||[];
   document.getElementById("active-rows").innerHTML=freshDevices.length?freshDevices.map(d=>`<tr><td>${esc(d.deviceId)}</td><td>${esc(d.containerId)}</td><td>${esc(d.crateId)}</td><td>${esc(d.shipmentId)}</td><td>${esc(d.commodity)}</td><td><span class="state approved">${esc((d.status||"active").toUpperCase())}</span></td><td><a href="/device/${encodeURIComponent(d.deviceId)}">View data</a> · <a href="/register/${encodeURIComponent(d.deviceId)}">Update</a></td></tr>`).join(""):'<tr><td colspan="7">No active crates have been assigned to your account yet.</td></tr>';
  }catch(refreshError){console.error("My Crates auto-refresh failed:",refreshError);}
 },30000);
});