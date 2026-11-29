
import os
import json
from pathlib import Path
from datetime import timedelta

import pandas as pd
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware


# --------------------------------------------------
# APPLICATION CONFIGURATION
# --------------------------------------------------

app = FastAPI(
    title="SolarIQ Intelligence Engine",
    description="Solar plant performance, data quality and investigation analytics.",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# --------------------------------------------------
# DATASET CONFIGURATION
# --------------------------------------------------

PROJECT_ROOT = Path(__file__).resolve().parents[2]

DEFAULT_DATA_DIR = Path(
    r"C:\Users\Ishaan-PC\Documents\SolarIQ-Synthetic-CSV-Data\sample-data"
)

DATA_DIR = Path(
    os.getenv("SOLARIQ_DATA_DIR", str(DEFAULT_DATA_DIR))
)

if not DATA_DIR.exists():
    alternatives = [
        PROJECT_ROOT / "sample-data",
        PROJECT_ROOT / "frontend" / "public" / "data",
    ]
    DATA_DIR = next(
        (path for path in alternatives if path.exists()),
        DATA_DIR
    )

FILES = {
    "plants": "plants.csv",
    "inverters": "inverters.csv",
    "readings": "inverter_readings.csv",
    "baseline": "baseline_readings.csv",
    "weather": "weather_readings.csv",
    "alarms": "equipment_alarms.csv",
    "maintenance": "maintenance_tickets.csv",
    "cleaning": "cleaning_records.csv",
    "quality": "data_quality_scenarios.csv",
}


# --------------------------------------------------
# DATA LOADING UTILITIES
# --------------------------------------------------

def load_data(name):
    filename = FILES[name]
    filepath = DATA_DIR / filename

    if not filepath.exists():
        raise HTTPException(
            status_code=500,
            detail=f"Dataset not found: {filepath}"
        )

    try:
        return pd.read_csv(filepath)
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Unable to read {filename}: {str(exc)}"
        )


def prepare_timestamps(df, column="timestamp"):
    if column in df.columns:
        df[column] = pd.to_datetime(
            df[column],
            errors="coerce",
            utc=True
        )
    return df


def to_records(df):
    """Convert DataFrame into JSON-safe records."""
    if df.empty:
        return []

    return json.loads(
        df.to_json(
            orient="records",
            date_format="iso"
        )
    )


def filter_dates(df, column, date_from=None, date_to=None):
    if column not in df.columns:
        return df

    df = df.copy()
    df = prepare_timestamps(df, column)

    if date_from:
        start = pd.to_datetime(date_from, utc=True)
        df = df[df[column] >= start]

    if date_to:
        end = pd.to_datetime(date_to, utc=True)
        df = df[df[column] <= end]

    return df


# --------------------------------------------------
# CORE ANALYTICS ENGINE
# --------------------------------------------------

def calculate_performance(date_from=None, date_to=None):

    actual = load_data("readings")
    baseline = load_data("baseline")

    actual = prepare_timestamps(actual)
    baseline = prepare_timestamps(baseline)

    actual["actual_energy_kwh"] = pd.to_numeric(
        actual["actual_energy_kwh"], errors="coerce"
    )

    baseline["expected_energy_kwh"] = pd.to_numeric(
        baseline["expected_energy_kwh"], errors="coerce"
    )

    actual = filter_dates(
        actual, "timestamp", date_from, date_to
    )
    baseline = filter_dates(
        baseline, "timestamp", date_from, date_to
    )

    actual = actual.dropna(
        subset=["timestamp", "plant_id", "actual_energy_kwh"]
    )

    baseline = baseline.dropna(
        subset=["timestamp", "plant_id", "expected_energy_kwh"]
    )

    actual_grouped = (
        actual.groupby(["timestamp", "plant_id"], as_index=False)
        ["actual_energy_kwh"].sum()
    )

    baseline_grouped = (
        baseline.groupby(["timestamp", "plant_id"], as_index=False)
        ["expected_energy_kwh"].sum()
    )

    result = pd.merge(
        baseline_grouped,
        actual_grouped,
        on=["timestamp", "plant_id"],
        how="left"
    )

    # Missing data remains missing; it is never replaced by zero.
    result["actual_energy_kwh"] = result["actual_energy_kwh"].where(
        result["actual_energy_kwh"].notna()
    )

    result["shortfall_kwh"] = (
        result["expected_energy_kwh"]
        - result["actual_energy_kwh"]
    )

    result["performance_pct"] = (
        result["actual_energy_kwh"]
        / result["expected_energy_kwh"].replace(0, pd.NA)
    ) * 100

    result["shortfall_pct"] = (
        result["shortfall_kwh"]
        / result["expected_energy_kwh"].replace(0, pd.NA)
    ) * 100

    return result



def calculate_inverter_performance(date_from=None, date_to=None):
    """Calculate inverter-level performance using capacity-weighted plant baseline.

    The supplied baseline is plant-level, so each inverter receives its share
    according to rated_capacity_kw. This preserves the plant baseline total.
    """
    actual = prepare_timestamps(load_data("readings"))
    baseline = prepare_timestamps(load_data("baseline"))
    inverters = load_data("inverters").copy()

    actual["actual_energy_kwh"] = pd.to_numeric(
        actual["actual_energy_kwh"], errors="coerce"
    )
    baseline["expected_energy_kwh"] = pd.to_numeric(
        baseline["expected_energy_kwh"], errors="coerce"
    )
    inverters["rated_capacity_kw"] = pd.to_numeric(
        inverters["rated_capacity_kw"], errors="coerce"
    )

    actual = filter_dates(actual, "timestamp", date_from, date_to)
    baseline = filter_dates(baseline, "timestamp", date_from, date_to)

    required_actual = ["timestamp", "plant_id", "inverter_id", "actual_energy_kwh"]
    required_base = ["timestamp", "plant_id", "expected_energy_kwh"]
    required_inv = ["plant_id", "inverter_id", "rated_capacity_kw"]
    for label, frame, required in (("readings", actual, required_actual),
                                   ("baseline", baseline, required_base),
                                   ("inverters", inverters, required_inv)):
        missing_columns = [c for c in required if c not in frame.columns]
        if missing_columns:
            raise HTTPException(status_code=500,
                detail=f"{label} dataset is missing columns: {', '.join(missing_columns)}")

    actual = actual.dropna(subset=required_actual)
    baseline = baseline.dropna(subset=required_base)
    inverters = inverters.dropna(subset=required_inv)

    capacity_totals = inverters.groupby("plant_id")["rated_capacity_kw"].transform("sum")
    inverters = inverters.assign(
        capacity_share=inverters["rated_capacity_kw"] / capacity_totals.replace(0, pd.NA)
    )

    expected = baseline.merge(
        inverters[["plant_id", "inverter_id", "rated_capacity_kw", "capacity_share"]],
        on="plant_id", how="inner"
    )
    expected["expected_energy_kwh"] = (
        expected["expected_energy_kwh"] * expected["capacity_share"]
    )

    actual_grouped = actual.groupby(
        ["timestamp", "plant_id", "inverter_id"], as_index=False
    )["actual_energy_kwh"].sum()

    result = expected.merge(
        actual_grouped,
        on=["timestamp", "plant_id", "inverter_id"],
        how="left"
    )
    result["shortfall_kwh"] = (
        result["expected_energy_kwh"] - result["actual_energy_kwh"]
    )
    safe_expected = result["expected_energy_kwh"].where(
        result["expected_energy_kwh"] > 0
    )
    result["performance_pct"] = result["actual_energy_kwh"] / safe_expected * 100
    result["shortfall_pct"] = result["shortfall_kwh"] / safe_expected * 100
    return result


def calculate_inverter_data_quality():
    """Compare every expected plant interval against each registered inverter."""
    baseline = prepare_timestamps(load_data("baseline"))
    readings = prepare_timestamps(load_data("readings"))
    inverters = load_data("inverters")

    expected = baseline[["timestamp", "plant_id"]].drop_duplicates().merge(
        inverters[["plant_id", "inverter_id"]].drop_duplicates(),
        on="plant_id", how="inner"
    )
    received = readings[["timestamp", "plant_id", "inverter_id"]].drop_duplicates()
    comparison = expected.merge(
        received,
        on=["timestamp", "plant_id", "inverter_id"],
        how="left", indicator=True
    )
    missing = comparison[comparison["_merge"] == "left_only"].drop(columns="_merge")

    invalid = readings[
        pd.to_numeric(readings["actual_energy_kwh"], errors="coerce").isna()
        | (pd.to_numeric(readings["actual_energy_kwh"], errors="coerce") < 0)
    ]
    by_inverter = missing.groupby(
        ["plant_id", "inverter_id"], as_index=False
    ).size().rename(columns={"size": "missing_intervals"})
    return missing, invalid, by_inverter


def generate_investigations(performance=None, date_from=None, date_to=None):
    """Build evidence-linked investigation cases at inverter granularity."""
    if performance is None or "inverter_id" not in performance.columns:
        performance = calculate_inverter_performance(date_from, date_to)

    weather = prepare_timestamps(load_data("weather"))
    alarms = prepare_timestamps(load_data("alarms"))
    maintenance = load_data("maintenance").copy()
    if "opened_at" in maintenance.columns:
        maintenance["opened_at"] = pd.to_datetime(
            maintenance["opened_at"], errors="coerce", utc=True
        )

    cases = []
    for _, row in performance.iterrows():
        expected = row.get("expected_energy_kwh")
        actual = row.get("actual_energy_kwh")
        if pd.isna(actual) or pd.isna(expected) or expected <= 0:
            continue
        performance_pct = row.get("performance_pct")
        if pd.isna(performance_pct) or performance_pct >= 90:
            continue

        timestamp = row["timestamp"]
        plant_id = row["plant_id"]
        inverter_id = row["inverter_id"]

        weather_window = weather[
            (weather["plant_id"] == plant_id)
            & ((weather["timestamp"] - timestamp).abs() <= pd.Timedelta(hours=1))
        ]
        alarm_window = alarms[
            (alarms["plant_id"] == plant_id)
            & (alarms["inverter_id"] == inverter_id)
            & ((alarms["timestamp"] - timestamp).abs() <= pd.Timedelta(hours=2))
        ]
        maintenance_window = maintenance[
            (maintenance["plant_id"] == plant_id)
            & (maintenance["inverter_id"] == inverter_id)
        ].copy()
        if not maintenance_window.empty and "opened_at" in maintenance_window.columns:
            maintenance_window = maintenance_window[
                (maintenance_window["opened_at"] - timestamp).abs()
                <= pd.Timedelta(hours=24)
            ]

        weather_context = None
        if not weather_window.empty:
            weather_context = {
                "irradiance_w_m2": round(float(weather_window["irradiance_w_m2"].mean()), 2),
                "temperature_c": round(float(weather_window["temperature_c"].mean()), 2),
                "cloud_cover_pct": round(float(weather_window["cloud_cover_pct"].mean()), 2),
            }

        shortfall = float(row["shortfall_kwh"])
        related_alarm_count = len(alarm_window)
        related_maintenance_count = len(maintenance_window)
        severity = "HIGH" if performance_pct < 70 else "MEDIUM"
        if related_alarm_count:
            likely_cause = "INVERTER_ALARM_CORRELATION"
            recommendation = "Inspect the correlated inverter alarm and verify DC input, connections, and operating status."
        elif related_maintenance_count:
            likely_cause = "MAINTENANCE_CORRELATION"
            recommendation = "Review the inverter maintenance ticket and confirm the corrective action resolved the performance loss."
        elif weather_context and weather_context["irradiance_w_m2"] < 150:
            likely_cause = "LOW_IRRADIANCE_CONTEXT"
            recommendation = "Compare the measured output with irradiance conditions before attributing the loss to equipment."
        else:
            likely_cause = "UNCONFIRMED_PERFORMANCE_LOSS"
            recommendation = "Inspect inverter telemetry, string inputs, and site conditions; no matching alarm or maintenance record was found."

        cases.append({
            "case_id": f"CASE-{plant_id}-{inverter_id}-{timestamp.strftime('%Y%m%d%H%M')}",
            "plant_id": plant_id,
            "inverter_id": inverter_id,
            "timestamp": timestamp.isoformat(),
            "expected_energy_kwh": round(float(expected), 3),
            "actual_energy_kwh": round(float(actual), 3),
            "shortfall_kwh": round(shortfall, 3),
            "performance_pct": round(float(performance_pct), 2),
            "shortfall_pct": round(float(row["shortfall_pct"]), 2),
            "severity": severity,
            "likely_cause": likely_cause,
            "weather_context": weather_context,
            "related_alarms": to_records(alarm_window),
            "related_maintenance": to_records(maintenance_window),
            "investigation_status": "REQUIRES_REVIEW",
            "recommendation": recommendation,
        })
    return cases


# --------------------------------------------------
# API: HEALTH
# --------------------------------------------------

@app.get("/health")
def health():
    return {
        "status": "UP",
        "service": "SolarIQ Intelligence Engine",
        "version": "1.0.0",
        "dataset_directory": str(DATA_DIR),
        "dataset_available": DATA_DIR.exists()
    }


# --------------------------------------------------
# API: DATASET STATUS
# --------------------------------------------------

@app.get("/api/datasets")
def dataset_status():

    results = []

    for name, filename in FILES.items():
        path = DATA_DIR / filename

        results.append({
            "dataset": name,
            "filename": filename,
            "available": path.exists(),
            "size_bytes": path.stat().st_size if path.exists() else 0
        })

    return {
        "data_directory": str(DATA_DIR),
        "datasets": results
    }


# --------------------------------------------------
# API: SOLAR PLANTS
# --------------------------------------------------

@app.get("/api/plants")
def get_plants():

    plants = load_data("plants")
    return {"plants": to_records(plants)}


# --------------------------------------------------
# API: DASHBOARD OVERVIEW
# --------------------------------------------------

@app.get("/api/overview")
def overview(
    date_from: str | None = None,
    date_to: str | None = None
):

    performance = calculate_performance(date_from, date_to)

    valid = performance.dropna(
        subset=["actual_energy_kwh", "expected_energy_kwh"]
    )

    actual_total = valid["actual_energy_kwh"].sum()
    expected_total = valid["expected_energy_kwh"].sum()

    average_performance = (
        actual_total / expected_total * 100
        if expected_total > 0 else 0
    )

    inverter_performance = calculate_inverter_performance(date_from, date_to)
    cases = generate_investigations(inverter_performance)
    missing_records, _, _ = calculate_inverter_data_quality()

    alarms = load_data("alarms")

    return {
        "energy_generated_kwh": round(float(actual_total), 2),
        "expected_energy_kwh": round(float(expected_total), 2),
        "average_performance_pct": round(
            float(average_performance), 2
        ),
        "active_alerts": len(alarms),
        "open_investigations": len(cases),
        "missing_intervals": int(len(missing_records)),
        "total_plants": len(load_data("plants")),
        "total_inverters": len(load_data("inverters")),
    }


# --------------------------------------------------
# API: PERFORMANCE ANALYSIS
# --------------------------------------------------

@app.get("/api/performance")
def performance_analysis(
    plant_id: str | None = None,
    date_from: str | None = None,
    date_to: str | None = None
):

    df = calculate_performance(date_from, date_to)

    if plant_id:
        df = df[df["plant_id"] == plant_id]

    return {
        "records": to_records(df),
        "count": len(df)
    }


# --------------------------------------------------
# API: INVERTER-LEVEL PERFORMANCE
# --------------------------------------------------

@app.get("/api/inverter-performance")
def inverter_performance_analysis(
    plant_id: str | None = None,
    inverter_id: str | None = None,
    date_from: str | None = None,
    date_to: str | None = None
):
    df = calculate_inverter_performance(date_from, date_to)
    if plant_id:
        df = df[df["plant_id"] == plant_id]
    if inverter_id:
        df = df[df["inverter_id"] == inverter_id]
    return {"records": to_records(df), "count": len(df)}


# --------------------------------------------------
# API: INVESTIGATION CASES
# --------------------------------------------------

@app.get("/api/investigations")
def investigations(
    plant_id: str | None = None,
    date_from: str | None = None,
    date_to: str | None = None
):

    performance = calculate_inverter_performance(date_from, date_to)
    cases = generate_investigations(performance)

    if plant_id:
        cases = [
            case for case in cases
            if case["plant_id"] == plant_id
        ]

    return {
        "total_cases": len(cases),
        "cases": cases
    }


# --------------------------------------------------
# API: EQUIPMENT ALARMS
# --------------------------------------------------

@app.get("/api/alarms")
def get_alarms(plant_id: str | None = None):

    df = prepare_timestamps(load_data("alarms"))

    if plant_id:
        df = df[df["plant_id"] == plant_id]

    return {
        "alarms": to_records(df),
        "count": len(df)
    }


# --------------------------------------------------
# API: MAINTENANCE
# --------------------------------------------------

@app.get("/api/maintenance")
def get_maintenance(plant_id: str | None = None):

    df = load_data("maintenance")

    if plant_id:
        df = df[df["plant_id"] == plant_id]

    return {
        "maintenance_records": to_records(df),
        "count": len(df)
    }


# --------------------------------------------------
# API: DATA QUALITY
# --------------------------------------------------

@app.get("/api/data-quality")
def data_quality():
    missing, invalid, by_inverter = calculate_inverter_data_quality()
    scenarios = load_data("quality")
    return {
        "missing_intervals": int(len(missing)),
        "invalid_readings": int(len(invalid)),
        "missing_by_inverter": to_records(by_inverter),
        "documented_scenarios": to_records(scenarios),
        "missing_records_sample": to_records(missing.head(100))
    }


# --------------------------------------------------
# API: REPORT SUMMARY
# --------------------------------------------------

@app.get("/api/reports/summary")
def report_summary():

    performance = calculate_performance()
    inverter_performance = calculate_inverter_performance()
    cases = generate_investigations(inverter_performance)

    return {
        "report_title": "SolarIQ Plant Performance Review",
        "generated_at": pd.Timestamp.now(tz="UTC").isoformat(),
        "total_observations": len(performance),
        "investigation_cases": len(cases),
        "average_performance_pct": round(
            float(performance["performance_pct"].mean()), 2
        ),
        "investigations": cases[:100]
    }
