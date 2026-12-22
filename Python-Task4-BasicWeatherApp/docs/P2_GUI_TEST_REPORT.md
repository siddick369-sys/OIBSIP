# P2 — GUI Test Report (`Python-Task4-BasicWeatherApp`)

**Command:** `python -m unittest discover -s tests -v`  
**Result:** **36 tests ran in 6.624s — OK (36 PASS, 0 FAIL, 0 SKIP)**  

---

## GUI Test Coverage (`tests/test_ui.py` — 8 tests)

1. `test_window_initializes_with_defaults`: Verifies default Light theme, `celsius`, `kmh`, and 5 forecast day cards.
2. `test_loading_state_toggles_controls`: Verifies `Search` button disabled during loading and restored afterward.
3. `test_multiple_search_results_show_disambiguation`: Verifies `Listbox` disambiguation panel displays multiple candidates.
4. `test_stale_response_is_ignored`: Verifies superseded `req_id` does not overwrite `_current_report`.
5. `test_unit_toggles_are_independent_and_update_display`: Verifies `°C`/`°F` and `km/h`/`mph` toggle independently and update UI immediately.
6. `test_theme_toggle_persists`: Verifies Dark theme toggle saves to `ConfigManager` and reloads cleanly.
7. `test_network_error_displays_banner`: Verifies non-crashing error banner display on `NetworkError`.
8. `test_clean_close_cancels_polling_and_closes_service`: Verifies `_on_close()` cancels `after()` polling and closes `WeatherService`.
