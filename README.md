# FRESHTRACK

FRESHTRACK is a prototype cold-chain monitoring dashboard for crate-level temperature and humidity visibility.

## Current prototype
- Responsive dashboard with 10 device slots.
- CRATEX001 is reserved for the future physical ESP32 + DHT11 device.
- CRATEX002–CRATEX010 show clearly labelled simulated readings.
- Each device has a URL such as `/device/CRATEX001` (Netlify rewrite) or `device.html?id=CRATEX001`.
- Device identity is separate from crate and shipment identity so a monitor can be reassigned later.

## Run locally
Open `index.html` in a browser, or serve the folder with any static web server. Netlify deployment publishes the repository root.

## Important limitations
This is a front-end prototype. Readings are not coming from hardware, and registration, authentication, cloud database, persistent history and SMS alerts are not implemented yet. Do not use demo values for real cold-chain decisions.

## Planned next stages
1. Review dashboard and device-page experience.
2. Add Firebase Realtime Database and secure device write credentials/rules.
3. Add crate/shipment registration and commodity-specific threshold profiles.
4. Connect ESP32 + DHT11 telemetry to CRATEX001.
5. Add history, offline detection and alert delivery through a secure backend.

## Deployment
Netlify: set the publish directory to the repository root. The included `netlify.toml` handles device URL rewrites.
