# Oasis Infobyte Internship Program — OIBSIP

**Python Programming | Project Portfolio**

This repository contains projects developed as part of the Oasis Infobyte internship program, with a focus on Python programming, software architecture, local data security, automated testing, and code quality.

---

## Project Overview

| Task | Project | Level | Technologies | Status |
| :--- | :--- | :--- | :--- | :--- |
| Task 2 | [BMI Calculator 2.0](Python-Task2-BMICalculator/) | Advanced | Python, Tkinter, SQLite, Matplotlib | Completed |
| Task 3 | [Random Password Generator 2.0](Python-Task3-RandomPasswordGenerator/) | Advanced | Python, Tkinter, Cryptography | Completed |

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

### Technologies

- Python 3.11
- Tkinter (`tkinter` / `ttk`)
- SQLite (`sqlite3`)
- Matplotlib

### Links & Quick Start

- **Project Folder:** [Python-Task2-BMICalculator/](Python-Task2-BMICalculator/)
- **Full Documentation:** [Python-Task2-BMICalculator/README.md](Python-Task2-BMICalculator/README.md)
- **Windows Releases:** [GitHub Releases](https://github.com/siddick369-sys/OIBSIP/releases)

```powershell
cd Python-Task2-BMICalculator
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe main.py
```

---

## Featured Project — Random Password Generator 2.0 (`Python Programming, Task 3`)

A Python desktop application dedicated to cryptographically secure password generation, featuring local master-password authentication, encrypted security data storage, and a customizable interface.

### Key Features

- **Cryptographic Generation**: Uses Python's `secrets` module for unbiased character selection and shuffling.
- **Configurable Policy**: Adjustable password length and character categories (`a–z`, `A–Z`, `0–9`, special characters).
- **Ambiguous Character Exclusion**: Optional filtering of visually similar characters (`0`, `O`, `1`, `l`, `I`, etc.).
- **Password Strength Feedback**: Documented entropy-based strength evaluation.
- **Clipboard Copy**: One-click copy to the system clipboard.
- **Temporary In-Memory History**: Bounded to the last **5** generated passwords, masked by default, and cleared on exit.
- **Master Password Authentication**: Local lock screen with manual and automatic locking.
- **Authenticated Encryption & Key Derivation**: `scrypt` and `HKDF-SHA256` key derivation with `AES-256-GCM` authenticated encryption.
- **Light & Dark Themes**: Live theme switching across the interface.
- **Bilingual Interface**: French (`fr`) and English (`en`) support with persistent user preferences.

### Technologies

- Python 3.11
- Tkinter (`tkinter` / `ttk`)
- `cryptography`
- PyInstaller
- `unittest`

### Security & Validation Notice

- **Scope:** This application is a secure password generator with local lock protection, **not** a full password manager.
- **Threat Model:** Protection is strictly local and does **not** defend against an administrator or attacker who already has access to the user's active Windows session.
- **Testing Status:** Automated unit and security tests pass; interactive Windows GUI UAT scenarios remain `NOT TESTED` in the final acceptance report.

### Links & Quick Start

- **Project Folder:** [Python-Task3-RandomPasswordGenerator/](Python-Task3-RandomPasswordGenerator/)
- **Full Documentation:** [Python-Task3-RandomPasswordGenerator/README.md](Python-Task3-RandomPasswordGenerator/README.md)

```powershell
cd Python-Task3-RandomPasswordGenerator
pip install -r requirements.txt
python main.py
```
