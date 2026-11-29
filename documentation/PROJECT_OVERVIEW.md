# SolarIQ — Project overview

## Problem

Solar operators may receive inverter output, weather/irradiance observations, equipment alarms, cleaning records, and maintenance tickets in separate files with inconsistent time intervals. SolarIQ will align the records, flag missing readings, compare actual output with a documented baseline, correlate related events, and produce evidence-based review reports.

## Core principles

1. A low-output alert is an investigation signal, not proof of a fault.
2. Every comparison must identify the baseline method and time interval.
3. Missing data must be visible and must not silently be treated as zero.
4. Correlations must be presented as evidence or possible contributing factors, not confirmed root causes.
5. All demo data must be labelled as synthetic.

## Planned modules

- Plant portfolio
- Data upload and validation
- Time-series alignment
- Baseline comparison
- Weather and irradiance context
- Alarm and maintenance correlation
- Investigation case management
- PDF report generation
