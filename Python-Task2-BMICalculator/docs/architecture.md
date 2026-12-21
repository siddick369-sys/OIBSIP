# Architecture — BMI Calculator (Advanced Edition)

## 1. Overview

The application follows a clean, layered desktop architecture separating presentation (Tkinter), application services, domain logic, and SQLite persistence.

```text
main.py
  └── app/gui.py (Tkinter UI & Matplotlib canvas host)
        ├── app/bmi_calculator.py   (Pure domain logic: validation, BMI formula, categories)
        ├── app/user_service.py     (Profile creation, normalization, selection)
        ├── app/history_service.py  (Recording measurements, querying user history & chart series)
        └── app/chart_service.py    (Matplotlib Figure builder for BMI trend)
              └── app/database.py   (SQLite connection, schema, parameterized queries, error types)
```

## 2. Module Responsibilities

| Module | Responsibility |
| :--- | :--- |
| `main.py` | Application entry point, Windows DPI awareness initialization, logging configuration, database initialization, and GUI launch. |
| `app/bmi_calculator.py` | Pure, UI-independent BMI validation, calculation (`weight / height²`), rounding (2 decimals), and category classification (`Underweight`, `Normal`, `Overweight`, `Obese`) with color/description metadata. |
| `app/units.py` | International unit conversions (`kg`/`lb`, `m`/`cm`/`in`) to and from canonical metric (`kg`, `m`) using exact constants (`1 lb = 0.45359237 kg`, `1 in = 0.0254 m`). |
| `app/analytics_service.py` | Deterministic profile-level BMI analytics (current, average, min/max, count) and UTC 7-day / 30-day comparison windows with explicit insufficient-data states. |
| `app/export_service.py` | Profile-isolated CSV (`utf-8-sig`) and multi-page PDF (`matplotlib.backends.backend_pdf.PdfPages`) report generation independent of Tkinter. |
| `app/backup_service.py` | Portable SQLite backup (`Connection.backup()`), `PRAGMA integrity_check` / `foreign_key_check` / `user_version` validation (`0` and `1` compatible; `>1` rejected; unexpected extra tables tolerated if required schema is intact), automatic pre-restore safety backup, and atomic `os.replace()` restore with explicit rollback failure reporting. |
| `app/theme_manager.py` | Centralized Light & Dark `ThemePalette` tokens, `ttk` styling, and atomic JSON preference persistence (`config/settings.json`) with safe fallback to `light` on missing/corrupt config. |
| `app/database.py` | SQLite connection factory (`PRAGMA foreign_keys = ON`, timeout handling), schema creation (`users`, `bmi_records`, indexes), and structured `DatabaseError` exception hierarchy. |
| `app/user_service.py` | Multi-user profile management: name trimming, Unicode-safe normalization (`casefold`), duplicate prevention, listing, and lookup by ID or name. |
| `app/history_service.py` | Recording validated BMI measurements for a specific `user_id`, retrieving chronological history and chart-ready time series isolated per user. |
| `app/chart_service.py` | Builds a Matplotlib `Figure` showing chronological BMI evolution with category threshold bands/lines, handling unselected-profile, 0, 1, same-day, and multi-point histories gracefully. |
| `app/gui.py` | Responsive Tkinter interface with header, Info & Privacy disclosure dialog, user profile selector/creator (resetting calculator state on profile switch), BMI calculator form, color-coded result card with dynamic text wrapping, Treeview history table, embedded Matplotlib chart with explicit figure disposal, and safe `WM_DELETE_WINDOW` shutdown. |

## 3. Database Schema (SQLite)

### `users`
- `id`: `INTEGER PRIMARY KEY AUTOINCREMENT`
- `name`: `TEXT NOT NULL`
- `normalized_name`: `TEXT NOT NULL UNIQUE`
- `created_at`: `TEXT NOT NULL` (UTC ISO-8601)

### `bmi_records`
- `id`: `INTEGER PRIMARY KEY AUTOINCREMENT`
- `user_id`: `INTEGER NOT NULL` (`FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE`)
- `weight_kg`: `REAL NOT NULL`
- `height_m`: `REAL NOT NULL`
- `bmi`: `REAL NOT NULL`
- `category`: `TEXT NOT NULL`
- `recorded_at`: `TEXT NOT NULL` (UTC ISO-8601)

Indexes:
- `idx_users_normalized_name` (via `UNIQUE` constraint on `users.normalized_name`)
- `idx_bmi_records_user_recorded_at` on `bmi_records(user_id, recorded_at)`

## 4. Duplicate & Validation Rules

- **Usernames**: Leading/trailing whitespace is stripped and internal whitespace collapsed. Empty names are rejected. Uniqueness is enforced on `normalized_name` (`" ".join(name.split()).casefold()`), so `"Alice"` and `" alice "` map to the same normalized profile and duplicates are rejected with a clear message. Unicode names are preserved in `name` and normalized with `casefold()`.
- **Inputs**: Weight (kg) and height (m) must be finite numbers strictly greater than 0, within sane upper bounds (`weight_kg <= 1000.0`, `height_m <= 3.0`) to prevent unrealistic overflow/garbage values while supporting all realistic human measurements.
