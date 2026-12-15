const params = new URLSearchParams(location.search);
const id = (params.get("id") || "").toUpperCase();
const valid = /^CRATEX\d{3}$/.test(id);
const heading = document.getElementById("device-heading");
const description = document.getElementById("device-description");
const view = document.getElementById("view-link");
const register = document.getElementById("register-link");

if (!valid) {
  heading.textContent = "Invalid device QR";
  description.textContent = "This link does not contain a valid FRESHTRACK Device ID. Check the QR code or return to the homepage.";
  view.hidden = true;
  register.hidden = true;
} else {
  heading.textContent = "Device " + id;
  description.textContent = "Choose how you want to continue. Viewing data is public; registration requires a valid administrator-issued passkey.";
  view.href = "/view/" + id;
  register.href = "/register/" + id;
}
