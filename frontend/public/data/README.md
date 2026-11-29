# SolarIQ synthetic sample datasets

All data is synthetic, fictional demonstration data, not real plant telemetry or Kaggle data.

## Coverage
- 2 fictional solar plants in Maharashtra; 4 inverters
- 30 days: 2026-10-01 through 2026-10-30
- 15-minute inverter, baseline and weather intervals
- Equipment alarms, cleaning records and maintenance tickets
- Deliberately missing inverter intervals for data-quality testing
- Designed underperformance incident: SP-002 / INV-002-B on 2026-10-18 and 2026-10-19 during daylight hours

## Files
- `plants.csv`: plant metadata and installed capacity
- `inverters.csv`: inverter-to-plant mapping and rated capacity
- `inverter_readings.csv`: actual average power and interval energy
- `baseline_readings.csv`: plant-level expected interval energy
- `weather_readings.csv`: irradiance, temperature, rainfall, cloud cover
- `equipment_alarms.csv`: alarm events
- `cleaning_records.csv`: cleaning event history
- `maintenance_tickets.csv`: maintenance work history
- `data_quality_scenarios.csv`: test scenarios

## Interpretation
- Timestamps are ISO-8601 with India offset `+05:30`.
- `actual_energy_kwh` is energy for a 15-minute interval; `actual_power_kw = energy / 0.25`.
- Baseline = installed capacity × irradiance / 1000 × 0.25 hours × assumed PR 0.80.
- Sum inverter energy by plant and timestamp before comparing against plant-level baseline.
- Missing intervals must be flagged, not silently filled with zero.
- Alarms and maintenance overlap the incident period; these are correlated observations, not proof of root cause.
- Synthetic data is for software demonstration/coursework only, not engineering or financial decisions.
