import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
const config={apiKey:"AIzaSyAk0hUEUjtkIoTCGYEcff2X7jqqU2YsaWQ",authDomain:"freshtrack-9b6e9.firebaseapp.com",databaseURL:"https://freshtrack-9b6e9-default-rtdb.asia-southeast1.firebasedatabase.app",projectId:"freshtrack-9b6e9",storageBucket:"freshtrack-9b6e9.firebasestorage.app",messagingSenderId:"531552013926",appId:"1:531552013926:web:b197028b3c3269fb5967a7"};
const auth=getAuth(initializeApp(config));
const rows=document.getElementById("device-rows");
const esc=v=>String(v??"—").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const DEMO_DEVICES=Array.from({length:9},(_,i)=>({deviceId:'CRATEX'+String(i+2).padStart(3,'0'),type:'simulated',status:'active',crateId:'CRATE-'+String(i+2).padStart(3,'0'),containerId:'DEMO-CONTAINER',commodity:'Demo shipment',temperature:+(4.1+(i%5)*.45).toFixed(1),humidity:68+(i%7),source:'SIMULATED DEMO'}));
let fleet=[];
function statusOf(d){if(d.temperature==null||d.humidity==null)return {label:"Awaiting data",cls:"warning"};if(d.temperature<2||d.temperature>8||d.humidity<60||d.humidity>90)return {label:"Check conditions",cls:"warning"};return {label:"Normal",cls:"normal"};}
function render(){
 const q=(document.getElementById("device-search")?.value||"").toLowerCase();
 const list=fleet.filter(d=>d.deviceId.toLowerCase().includes(q)||(d.crateId||"").toLowerCase().includes(q)||(d.commodity||"").toLowerCase().includes(q));
 rows.innerHTML=list.map(d=>{const s=statusOf(d);return `<tr><td><a class="device-id" href="/device/${encodeURIComponent(d.deviceId)}">${esc(d.deviceId)}</a></td><td>${esc(d.crateId||"Not assigned")}</td><td><span class="reading">${d.temperature==null?"—":esc(d.temperature)}</span><span class="unit">${d.temperature==null?"":"°C"}</span></td><td><span class="reading">${d.humidity==null?"—":esc(d.humidity)}</span><span class="unit">${d.humidity==null?"":"%"}</span></td><td><span class="status ${s.cls}">${s.label}</span></td><td class="source">${esc(d.source)}</td><td><a class="view-link" href="/device/${encodeURIComponent(d.deviceId)}">View data →</a></td></tr>`;}).join("")||'<tr><td colspan="7">No registered devices found.</td></tr>';
 document.getElementById("total-count").textContent=fleet.length;
 document.getElementById("normal-count").textContent=fleet.filter(d=>statusOf(d).cls==="normal").length;
 document.getElementById("attention-count").textContent=fleet.filter(d=>statusOf(d).cls==="warning").length;
 document.getElementById("offline-count").textContent=fleet.filter(d=>d.type!=="simulated"&&!d.lastSeen).length;
 document.getElementById("last-updated").textContent=new Date().toLocaleTimeString();
}
async function refresh(user){
 try{const token=await user.getIdToken();const response=await fetch("/.netlify/functions/fleet",{headers:{Authorization:"Bearer "+token},cache:"no-store"});const result=await response.json();if(!response.ok||!result.ok)throw new Error(result.error||"Fleet unavailable");fleet=[...(result.devices||[])];const known=new Set(fleet.map(d=>d.deviceId));fleet.push(...DEMO_DEVICES.filter(d=>!known.has(d.deviceId)));render();}
 catch(e){console.error(e);rows.innerHTML='<tr><td colspan="7">Unable to load registered devices. Please refresh after checking the connection.</td></tr>';}
}
document.getElementById("device-search")?.addEventListener("input",render);
onAuthStateChanged(auth,user=>{if(!user){location.replace("/login");return;}refresh(user);setInterval(()=>refresh(user),30000);});
