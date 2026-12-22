# P4.3 — Installer Warning Fix Report (`BasicWeatherApp.iss`)

- **Warning:** `There are [UninstallRun] section entries without a RunOnceId parameter.`
- **Fix Applied:** Added distinct, stable `RunOnceId` values to `[UninstallRun]` in `installer/BasicWeatherApp.iss`:
  - `RunOnceId: "DeleteAlertsTask"` for `schtasks.exe /Delete /F /TN BasicWeatherApp_Alerts`
  - `RunOnceId: "DeleteDailyBulletinTask"` for `schtasks.exe /Delete /F /TN BasicWeatherApp_DailyBulletin`
- **Recompilation (`ISCC.exe` 6.7.4):** `ISCC_EXIT=0` (`18,547 sec`), **zero warnings**.
- **Previous Setup SHA-256:** `455472E801673BDFE8BB2834AB7956C445748A6AA9B47E28FE12423943C8B2A6` (`11,166,343` bytes)
- **New Setup SHA-256:** `E95E1E2766EE60EA73FA5496426CE54C8B7C0709032DB23B3B7B2E20B3823C3D` (`11,166,352` bytes)
