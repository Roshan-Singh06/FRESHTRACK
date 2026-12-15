const params=new URLSearchParams(location.search);
const id=(params.get("id")||"").toUpperCase();
const valid=/^[A-Z0-9_-]{3,32}$/.test(id);
const heading=document.getElementById("device-heading"),description=document.getElementById("device-description");
const view=document.getElementById("view-link"),register=document.getElementById("register-link");
if(!valid){heading.textContent="Invalid device QR";description.textContent="This QR code does not contain a valid FRESHTRACK Device ID.";view.hidden=true;register.hidden=true;}
else{heading.textContent="Device "+id;description.textContent="View this crate's monitoring graphs with its crate password, or sign in to update its registration details.";view.href="/view/"+encodeURIComponent(id);register.href="/register/"+encodeURIComponent(id);}