# P4 — Technical Limitations (`Python-Task4-BasicWeatherApp`)

1. **Inno Setup Compiler Unavailable:** `iscc.exe` is not installed in the current environment; `installer/BasicWeatherApp.iss` is provided ready-to-compile, alongside `installer/install_user.ps1` / `uninstall_user.ps1`.
2. **Open-Meteo Free Tier:** Non-commercial use only (CC-BY 4.0), rate-limited (600/min, 5,000/h, 10,000/day), no uptime SLA.
3. **Indicative Alerts Only:** Unusual weather alerts are local threshold detections, not official meteorological authority warnings.
4. **Live Windows Toast & Task Scheduler:** Tested via unit tests (`unittest.mock`) and `.exe --background-check` exit code `0`; interactive Windows reboot / live Toast screenshot capture was not automated.
