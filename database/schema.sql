-- SolarIQ initial PostgreSQL schema.
-- Execute after creating a dedicated database for the application.

CREATE TABLE IF NOT EXISTS plants (
    id BIGSERIAL PRIMARY KEY,
    plant_code VARCHAR(40) NOT NULL UNIQUE,
    plant_name VARCHAR(160) NOT NULL,
    location VARCHAR(200),
    installed_capacity_kw NUMERIC(12, 3) NOT NULL CHECK (installed_capacity_kw > 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS inverters (
    id BIGSERIAL PRIMARY KEY,
    plant_id BIGINT NOT NULL REFERENCES plants(id) ON DELETE CASCADE,
    inverter_code VARCHAR(60) NOT NULL,
    rated_capacity_kw NUMERIC(12, 3),
    UNIQUE (plant_id, inverter_code)
);

CREATE TABLE IF NOT EXISTS generation_readings (
    id BIGSERIAL PRIMARY KEY,
    inverter_id BIGINT NOT NULL REFERENCES inverters(id) ON DELETE CASCADE,
    recorded_at TIMESTAMPTZ NOT NULL,
    actual_energy_kwh NUMERIC(14, 4),
    UNIQUE (inverter_id, recorded_at)
);

CREATE TABLE IF NOT EXISTS baseline_readings (
    id BIGSERIAL PRIMARY KEY,
    plant_id BIGINT NOT NULL REFERENCES plants(id) ON DELETE CASCADE,
    recorded_at TIMESTAMPTZ NOT NULL,
    expected_energy_kwh NUMERIC(14, 4) NOT NULL,
    baseline_method VARCHAR(80) NOT NULL,
    UNIQUE (plant_id, recorded_at)
);

CREATE TABLE IF NOT EXISTS weather_readings (
    id BIGSERIAL PRIMARY KEY,
    plant_id BIGINT NOT NULL REFERENCES plants(id) ON DELETE CASCADE,
    recorded_at TIMESTAMPTZ NOT NULL,
    irradiance_w_m2 NUMERIC(10, 3),
    temperature_c NUMERIC(7, 3),
    rainfall_mm NUMERIC(8, 3),
    cloud_cover_pct NUMERIC(5, 2)
);

CREATE TABLE IF NOT EXISTS equipment_alarms (
    id BIGSERIAL PRIMARY KEY,
    inverter_id BIGINT REFERENCES inverters(id) ON DELETE SET NULL,
    occurred_at TIMESTAMPTZ NOT NULL,
    alarm_code VARCHAR(80),
    description TEXT,
    severity VARCHAR(30)
);

CREATE TABLE IF NOT EXISTS maintenance_tickets (
    id BIGSERIAL PRIMARY KEY,
    plant_id BIGINT NOT NULL REFERENCES plants(id) ON DELETE CASCADE,
    opened_at TIMESTAMPTZ NOT NULL,
    closed_at TIMESTAMPTZ,
    issue_description TEXT NOT NULL,
    status VARCHAR(30) NOT NULL
);

CREATE TABLE IF NOT EXISTS cleaning_records (
    id BIGSERIAL PRIMARY KEY,
    plant_id BIGINT NOT NULL REFERENCES plants(id) ON DELETE CASCADE,
    cleaned_at TIMESTAMPTZ NOT NULL,
    notes TEXT
);

CREATE TABLE IF NOT EXISTS investigations (
    id BIGSERIAL PRIMARY KEY,
    plant_id BIGINT NOT NULL REFERENCES plants(id) ON DELETE CASCADE,
    started_at TIMESTAMPTZ NOT NULL,
    ended_at TIMESTAMPTZ,
    shortfall_pct NUMERIC(7, 3),
    status VARCHAR(30) NOT NULL DEFAULT 'OPEN',
    findings JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
