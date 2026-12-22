# Oasis Infobyte Internship Program — OIBSIP

**Python Programming | Project Portfolio**

This repository contains projects developed as part of the Oasis Infobyte internship program (`OIBSIP`), with a focus on Python desktop engineering, software architecture, local data security, automated testing, and Windows packaging.

---

## Navigation

- [Project Overview](#project-overview)
- [Task 2 — BMI Calculator 2.0](#featured-project--bmi-calculator-20-python-programming-task-2)
- [Task 3 — Random Password Generator 2.0](#featured-project--random-password-generator-20-python-programming-task-3)
- [Task 4 — Basic Weather App 2.0](#featured-project--basic-weather-app-20-python-programming-task-4)
- [Global Audit Report](docs/FINAL_REPOSITORY_AUDIT_REPORT.md)

---

## Project Overview

| Task | Project | Level | Technologies | Status | Documentation |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Task 2 | [BMI Calculator 2.0](Python-Task2-BMICalculator/) | Advanced | Python 3.11, Tkinter, SQLite, Matplotlib | Complete | [README](Python-Task2-BMICalculator/README.md) |
| Task 3 | [Random Password Generator 2.0](Python-Task3-RandomPasswordGenerator/) | Advanced | Python 3.11, Tkinter, `cryptography` | Complete (GUI UAT partial) | [README](Python-Task3-RandomPasswordGenerator/README.md) |
| Task 4 | [Basic Weather App 2.0](Python-Task4-BasicWeatherApp/) | Advanced | Python 3.11, Tkinter, Open-Meteo, PyInstaller, Inno Setup | Complete | [README](Python-Task4-BasicWeatherApp/README.md) |

---

## Featured Project — BMI Calculator 2.0 (`Python Programming, Task 2`)

A desktop Python application built with Tkinter, SQLite, and Matplotlib for personal Body Mass Index (BMI) tracking, analytics, and reporting.

### Key Features

- **Tkinter Desktop Interface**: Responsive GUI with no CLI dependency during normal use.
- **BMI Calculation & Classification**: Standard adult categories (`Underweight`, `Normal`, `Overweight`, `Obese`) with two-decimal precision and color-coded feedback.
- **International Units**: Supports `kg` / `lb` and `m` / `cm` / `in` with canonical metric storage in SQLite.
- **Multi-User Profiles & Isolated History**: Separate named local profiles with strict per-profile data isolation.
- **Analytics & Trend Charts**: Current, average, min/max, 7-day and 30-day trends, and embedded Matplotlib evolution charts.
- **CSV & PDF Export**: UTF-8 BOM CSV exports and printable multi-page PDF health reports.
- **Offline Backup & Restore**: Portable `.sqlite` backup files with integrity verification and safety backups before restore (no cloud sync).
- **Light & Dark Themes**: Immediate theme switching persisted locally.
- **Bilingual Interface**: Full French (`fr`) and English (`en`) localization.

### Links & Quick Start

- **Project Folder:** [Python-Task2-BMICalculator/](Python-Task2-BMICalculator/)
- **Full Documentation:** [Python-Task2-BMICalculator/README.md](Python-Task2-BMICalculator/README.md)

```powershell
cd Python-Task2-BMICalculator
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe main.py
```

---

## Featured Project — Random Password Generator 2.0 (`Python Programming, Task 3`)

A Python desktop application dedicated to cryptographically secure password generation, featuring local master-password authentication, encrypted local security storage, and a customizable interface.

### Key Features

- **Cryptographic Generation**: Uses Python's `secrets` module for unbiased character selection and shuffling.
- **Configurable Policy**: Adjustable password length (`4`–`128`) and character categories (`a–z`, `A–Z`, `0–9`, special characters), plus ambiguous character exclusion.
- **Password Strength Feedback**: Documented entropy-based strength evaluation.
- **Temporary In-Memory History**: Bounded to the last **5** generated passwords, masked by default, and cleared on exit.
- **Master Password Authentication**: Local lock screen with manual and automatic locking (`scrypt` + `HKDF-SHA256` + `AES-256-GCM`).
- **Light & Dark Themes & Bilingual UI**: Live theme and French (`fr`) / English (`en`) switching.

### Security & Validation Notice

- **Scope:** This application is a secure password generator with local lock protection, **not** a full password manager.
- **Testing Status:** Automated unit and security tests pass (`61` tests); interactive Windows GUI UAT scenarios remain `NOT TESTED` in the final acceptance report.

### Links & Quick Start

- **Project Folder:** [Python-Task3-RandomPasswordGenerator/](Python-Task3-RandomPasswordGenerator/)
- **Full Documentation:** [Python-Task3-RandomPasswordGenerator/README.md](Python-Task3-RandomPasswordGenerator/README.md)

```powershell
cd Python-Task3-RandomPasswordGenerator
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe main.py
```

---

## Featured Project — Basic Weather App 2.0 (`Python Programming, Task 4`)

A modern, keyless, bilingual (EN/FR) Windows desktop weather application powered by **Open-Meteo**, featuring current conditions, a 5-day forecast, Windows Toast alerts for unusual weather, a daily 11:00 local weather bulletin, and a Windows Inno Setup installer.

### Key Features

- **City Search & Disambiguation**: Geocoding via Open-Meteo (`count=5`) with explicit `City — Region — Country` selection.
- **Current Weather & 5-Day Forecast**: Dominant temperature, feels-like, humidity, wind speed, WMO weather conditions, local city time/timezone, and 5 daily forecast cards.
- **Independent Units, Themes & Language**: Toggle `°C / °F`, `km/h / mph`, `Light / Dark`, and `EN / FR` independently.
- **Windows Notifications & Task Scheduler**: Indicative unusual weather alerts, daily 11:00 local bulletin, anti-spam deduplication, and headless `--background-check` execution when closed.
- **Windows Packaging**: Reproducible PyInstaller `.spec` and Inno Setup 6 `.iss` installer.

### Links & Quick Start

- **Project Folder:** [Python-Task4-BasicWeatherApp/](Python-Task4-BasicWeatherApp/)
- **Full Documentation:** [Python-Task4-BasicWeatherApp/README.md](Python-Task4-BasicWeatherApp/README.md)
- **Attribution:** Weather data by Open-Meteo.com (CC-BY 4.0)

```powershell
cd Python-Task4-BasicWeatherApp
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe app.py
```
