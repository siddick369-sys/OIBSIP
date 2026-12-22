# P4.1 — Final Audit & Certification Report

**Global Verdict:** `P4_1_RELEASE_CERTIFIED_WITH_LIMITATIONS`

## Mandatory Certification Matrix
| Domain | Verdict |
| :--- | :--- |
| Source Python | **CERTIFIED** |
| Automated Tests | **PASS** (50/50 offline) |
| PyInstaller Executable | **CERTIFIED** (`SHA-256: 33C9BCA4D2A2AE5D0A70F125620AE0B2F184BF1D697940C150208501EF202AC2`) |
| Inno Setup Installer | **BLOCKED** (`iscc.exe` not installed on this machine) |
| Windows Toast Notifications | **CERTIFIED** (`TOAST_RESULT: True` on Windows 11; click deep-link not supported) |
| Daily 11:00 Bulletin | **CERTIFIED** (rules, local TZ, catch-up & anti-duplicate tested offline) |
| Unusual Weather Alerts | **CERTIFIED** (all 8 rules + deduplication tested offline) |
| Task Scheduler | **CERTIFIED** (real `schtasks.exe` create/query/delete verified on Windows 11) |
| Clean Installation | **NOT TESTED** (Inno Setup `.exe` not compiled) |
| Clean Uninstallation | **CERTIFIED** (user-level `uninstall_user.ps1` + `schtasks /Delete` verified) |
