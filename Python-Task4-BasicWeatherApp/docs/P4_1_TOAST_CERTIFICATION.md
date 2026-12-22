# P4.1 — Windows Toast Certification

- **Environment:** `Microsoft Windows NT 10.0.26200.0` (Windows 11, `AMD64`).
- **Real Toast Execution:** `send_windows_toast('Basic Weather App', 'P4.1 Certification Test')` returned **`True`**.
- **Click Behavior:** Standard WinRT `ToastText02` notification; clicking dismisses/focuses Action Center (deep-linking to a specific city on click is **NOT SUPPORTED** and documented as a limitation).
- **Verdict:** **CERTIFIED WITH LIMITATIONS** (delivery verified; click deep-link not supported).
