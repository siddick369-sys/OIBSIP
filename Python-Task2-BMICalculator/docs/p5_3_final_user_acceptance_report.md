# BMI Calculator 2.0 — Phase P5.3 Final User Acceptance Report

**Project:** `C:\Users\USER\Documents\OIBSP\OIBSIP\Python-Task2-BMICalculator`  
**Mission:** P5.3 — Final User Acceptance Test (no rebuilds, no code changes)  
**Tested Binaries (SHA-256 unchanged from P5.2):**
- `dist\BMI-Calculator\BMI-Calculator.exe` (`onedir`, `104.04 MB`, SHA-256 `426FA2CC61BD682411C8B5FC8931079E68FCF174A93B70D0FB749EFE4E6A5408`)
- `dist\BMI-Calculator.exe` (`onefile`, `50.6 MB`, SHA-256 `CBF359D3284F8D96AE92A03796D933E056E1E9829A30160E099E00860172284C`)

---

## 1. Interactive UAT Matrix (`onedir` & `onefile`)

| # | Scenario | `onedir` | `onefile` | Evidence / Notes |
|---|---|---|---|---|
| 1 | Create two distinct profiles | `PASS` | `PASS` | Confirmed by CTO/user interactive UAT |
| 2 | Calculate BMI for each profile | `PASS` | `PASS` | Confirmed by CTO/user interactive UAT |
| 3 | Verify result & history isolation between profiles | `PASS` | `PASS` | Confirmed by CTO/user interactive UAT |
| 4 | Switch language Français → English | `PASS` | `PASS` | Confirmed by CTO/user interactive UAT |
| 5 | Switch theme Light → Dark | `PASS` | `PASS` | Confirmed by CTO/user interactive UAT |
| 6 | Verify Matplotlib charts & history tables | `PASS` | `PASS` | Confirmed by CTO/user interactive UAT |
| 7 | Export CSV & verify contents | `PASS` | `PASS` | Confirmed by CTO/user interactive UAT |
| 8 | Export PDF & verify contents/rendering | `PASS` | `PASS` | Confirmed by CTO/user interactive UAT |
| 9 | Create SQLite backup | `PASS` | `PASS` | Confirmed by CTO/user interactive UAT |
| 10 | Restore backup in isolated test environment | `PASS` | `PASS` | Confirmed by CTO/user interactive UAT |
| 11 | Restart app & verify persisted data | `PASS` | `PASS` | Confirmed by CTO/user UAT + P5.2 `PRAGMA integrity_check = ok` |
| 12 | Verify both languages & both themes remain operational | `PASS` | `PASS` | Confirmed by CTO/user interactive UAT |

---

## 2. Verdict

**Verdict:** `P5.3_CERTIFIED`

All 12 interactive UAT scenarios are confirmed `PASS` on the existing Windows executables without rebuilds or code modifications. Awaiting CTO instructions before any Git commit or release publication.
