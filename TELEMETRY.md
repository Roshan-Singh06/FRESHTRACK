# FRESHTRACK cloud telemetry contract

The device monitoring page and main dashboard read registered device records from Firebase Realtime Database through Netlify Functions.

## Required reading path

Write sensor readings to:

`telemetry/{DEVICE_ID}/readings/{pushId}`

Each reading must contain:

```json
{
  "timestamp": 1797350400000,
  "temperature": 5.4,
  "humidity": 72
}
```

- `timestamp`: Unix epoch in **milliseconds**.
- `temperature`: temperature in degrees Celsius.
- `humidity`: relative humidity in percent.
- `DEVICE_ID`: exact registered ID, e.g. `CRATEX011`.

The dashboard uses the latest reading for the fleet table. The device page uses the readings for the current-hour temperature/humidity charts and completed-hour average/minimum/maximum summaries.

Do not enable public Realtime Database writes. Send readings through a trusted server endpoint or a narrowly authenticated device-write mechanism. The service-account key must remain only in Netlify's secret environment variable and must never be placed in ESP32 firmware or browser code.

New customer registrations are activated under the signed-in account. Their initial crate password is `CRT001`. Customers can update their own crate assignment details after signing in. A password change is stored as a hash and takes effect only after administrator approval.
