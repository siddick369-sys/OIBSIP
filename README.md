# Oasis Infobyte Internship Program — OIBSIP

This repository contains projects developed for the **Oasis Infobyte (OIBSIP)** internship program.

## Track: Python Programming

| Task | Project | Level | Status | Link |
| :--- | :--- | :--- | :--- | :--- |
| Task 2 | **BMI Calculator 2.0** | Advanced | Completed | [Python-Task2-BMICalculator](Python-Task2-BMICalculator/README.md) |

---

## Featured Project: BMI Calculator 2.0 — Python Programming, Task 2

A desktop Python (Tkinter + SQLite + Matplotlib) BMI tracking application with:

- **Bilingual UI (Français / English)** with live switching and persistent preference
- **Light & Dark Themes** applied across all widgets and Matplotlib charts
- **BMI Calculation & Classification** (`kg/lb` and `m/cm/in` conversions, canonical metric storage)
- **Multi-User Profiles & Isolated History** in local SQLite
- **Analytics Dashboard & Trend Charts** (7-day / 30-day trends, threshold lines)
- **CSV & PDF Reports** (UTF-8 BOM CSV, printable multi-page PDF)
- **Offline SQLite Backup & Restore** (exportable `.sqlite` backup files with integrity verification; no cloud sync)
- **Standalone Windows Executable** (`BMI-Calculator.exe`)

### Download Windows Executable

Download the latest standalone Windows 10/11 (64-bit) executable (`BMI-Calculator.exe`) from **[GitHub Releases](https://github.com/siddick369-sys/OIBSIP/releases)**.

### Run from Source

```powershell
cd Python-Task2-BMICalculator
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe main.py
```

For full documentation, screenshots, build instructions, and test reports, see [Python-Task2-BMICalculator/README.md](Python-Task2-BMICalculator/README.md).
