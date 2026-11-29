
const DATA_FILES = {
    plants: "plants.csv",
    inverters: "inverters.csv",
    inverterReadings: "inverter_readings.csv",
    baselineReadings: "baseline_readings.csv",
    weatherReadings: "weather_readings.csv",
    equipmentAlarms: "equipment_alarms.csv",
    cleaningRecords: "cleaning_records.csv",
    maintenanceTickets: "maintenance_tickets.csv",
    dataQualityScenarios: "data_quality_scenarios.csv",
};

// CSV parser that supports quoted values, commas inside quotes,
// escaped quotes and Windows line endings.
export function parseCSV(text) {
    const rows = [];
    let row = [];
    let cell = "";
    let insideQuotes = false;

    for (let i = 0; i < text.length; i++) {
        const char = text[i];

        if (char === '"') {
            if (insideQuotes && text[i + 1] === '"') {
                cell += '"';
                i++;
            } else {
                insideQuotes = !insideQuotes;
            }
        } else if (char === "," && !insideQuotes) {
            row.push(cell.trim());
            cell = "";
        } else if (
            (char === "\n" || char === "\r") &&
            !insideQuotes
        ) {
            if (char === "\r" && text[i + 1] === "\n") i++;

            row.push(cell.trim());

            if (row.some(value => value !== "")) {
                rows.push(row);
            }

            row = [];
            cell = "";
        } else {
            cell += char;
        }
    }

    if (cell.length || row.length) {
        row.push(cell.trim());
        rows.push(row);
    }

    if (!rows.length) return [];

    const headers = rows[0].map(header =>
        header.replace(/^\uFEFF/, "").trim()
    );

    return rows.slice(1).map(values => {
        const record = {};

        headers.forEach((header, index) => {
            record[header] = values[index] ?? "";
        });

        return record;
    });
}

async function loadCSV(filename) {
    const response = await fetch(`/data/${filename}`);

    if (!response.ok) {
        throw new Error(
            `Could not load ${filename}: HTTP ${response.status}`
        );
    }

    return parseCSV(await response.text());
}

export async function loadSolarData() {
    const entries = await Promise.all(
        Object.entries(DATA_FILES).map(async ([key, filename]) => {
            const records = await loadCSV(filename);
            return [key, records];
        })
    );

    const data = Object.fromEntries(entries);

    return {
        ...data,
        loadedAt: new Date().toISOString(),
        summary: Object.fromEntries(
            Object.entries(data).map(([key, records]) => [
                key,
                records.length,
            ])
        ),
    };
}

export function toNumber(value) {
    if (value === null || value === undefined || value === "") {
        return null;
    }

    const number = Number(value);
    return Number.isFinite(number) ? number : null;
}

export function formatEnergy(kwh) {
    if (!Number.isFinite(kwh)) return "—";

    if (Math.abs(kwh) >= 1000) {
        return `${(kwh / 1000).toFixed(2)} MWh`;
    }

    return `${kwh.toFixed(2)} kWh`;
}

export function calculatePlantMetrics(data, selectedPlant = "ALL") {
    const belongsToPlant = record =>
        selectedPlant === "ALL" ||
        record.plant_id === selectedPlant;

    const actual = data.inverterReadings.filter(belongsToPlant);
    const baseline = data.baselineReadings.filter(belongsToPlant);

    const actualEnergy = actual.reduce(
        (sum, record) =>
            sum + (toNumber(record.actual_energy_kwh) ?? 0),
        0
    );

    const expectedEnergy = baseline.reduce(
        (sum, record) =>
            sum + (toNumber(record.expected_energy_kwh) ?? 0),
        0
    );

    const performance =
        expectedEnergy > 0
            ? (actualEnergy / expectedEnergy) * 100
            : null;

    const alarms = data.equipmentAlarms.filter(belongsToPlant);
    const maintenance = data.maintenanceTickets.filter(belongsToPlant);

    const uniqueActualTimestamps = new Set(
        actual.map(record =>
            `${record.plant_id}|${record.timestamp}`
        )
    );

    const uniqueExpectedTimestamps = new Set(
        baseline.map(record =>
            `${record.plant_id}|${record.timestamp}`
        )
    );

    const missingIntervals = [...uniqueExpectedTimestamps]
        .filter(timestamp => !uniqueActualTimestamps.has(timestamp))
        .length;

    return {
        actualEnergy,
        expectedEnergy,
        performance,
        alarmCount: alarms.length,
        maintenanceCount: maintenance.length,
        missingIntervals,
        actualReadingCount: actual.length,
        baselineReadingCount: baseline.length,
    };
}

const API_BASE_URL = "http://127.0.0.1:8000";

export async function loadSolarOverview() {
    const response = await fetch(
        "http://localhost:8080/api/analytics/overview"
    );

    if (!response.ok) {
        throw new Error(
            `Analytics API failed: ${response.status}`
        );
    }

    return await response.json();
}

export async function loadSolarPerformance() {
    const response = await fetch(
        `${API_BASE_URL}/api/performance`
    );

    if (!response.ok) {
        throw new Error(
            `Performance API failed: ${response.status}`
        );
    }

    return await response.json();
}
