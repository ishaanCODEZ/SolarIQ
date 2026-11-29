# ☀️ SolarIQ — Solar Plant Intelligence Platform

**Monitor. Investigate. Predict. Optimize.**

[![Live Demo](https://img.shields.io/badge/Live-Demo-brightgreen?style=for-the-badge)](https://solar-iq-ashen.vercel.app)
[![GitHub](https://img.shields.io/badge/GitHub-Repository-black?style=for-the-badge&logo=github)](https://github.com/ishaanCODEZ/SolarIQ)

SolarIQ is a solar plant intelligence and investigation platform designed to help operators understand plant performance, identify underperformance, monitor inverter health, investigate operational issues, and explore predictive insights through a unified dashboard.

**Live application:** https://solar-iq-ashen.vercel.app

## ✨ Key Features

- **Operations Overview:** Fleet-level KPIs, energy generation and performance monitoring.
- **Solar Atlas:** Interactive schematic plant-location experience with plant selection.
- **Command Center:** Visual inverter monitoring and operational attention indicators.
- **Inverter Health:** Inverter-level performance and health analysis.
- **Predictive Intelligence:** Historical trend-based generation forecasts and anomaly indicators.
- **Performance Analysis:** Compare actual generation against baseline performance.
- **Weather & Irradiance:** Explore weather and irradiance data alongside plant performance.
- **Equipment Alarms:** Review operational alarms and equipment events.
- **Maintenance:** Explore maintenance records and inspection priorities.
- **Investigations:** Drill down into potential contributors to underperformance.
- **Reports:** Executive summaries and downloadable report data.

## 🛠️ Technology Stack

| Layer | Technology |
|---|---|
| Frontend | React, Vite, JavaScript, CSS |
| Backend | Java 21, Spring Boot |
| Analytics | Python, FastAPI, Pandas |
| Database | PostgreSQL |
| Visualization | Chart.js |
| Version Control | Git, GitHub |
| Frontend Hosting | Vercel |

## 🏗️ Project Architecture

```text
SolarIQ/
│
├── frontend/          # React + Vite dashboard
│   ├── public/data/   # CSV datasets
│   └── src/           # UI, charts and application logic
│
├── backend/           # Java Spring Boot API
│
├── analytics/         # Python FastAPI analytics service
│
├── database/          # PostgreSQL schema
│
├── documentation/     # Project documentation
│
└── sample-data/       # Sample operational datasets
```

## 📊 Analytics Capabilities

- Actual versus baseline generation comparison
- Inverter performance monitoring
- Historical anomaly identification
- Generation trend forecasting
- Equipment alarm analysis
- Maintenance prioritization
- Plant-level performance investigation

## 🚀 Run Locally

### Prerequisites

- Node.js and npm
- Java JDK 21
- Apache Maven
- Python 3.11+
- PostgreSQL

### 1. Clone the repository

```bash
git clone https://github.com/ishaanCODEZ/SolarIQ.git
cd SolarIQ
```

### 2. Start the frontend

```bash
cd frontend
npm install
npm run dev
```

Open the local Vite URL, usually `http://localhost:5173`.

### 3. Start the Python analytics service

Open another terminal:

```bash
cd analytics
python -m venv .venv
```

Windows PowerShell:

```powershell
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

### 4. Start the Java backend

Open another terminal:

```bash
cd backend
mvn spring-boot:run
```

The Java health endpoint is available at:

`http://localhost:8080/api/health`

Configure PostgreSQL connection details using environment variables before starting the backend. Never commit credentials.

## 🧪 Dataset & Demo Notes

SolarIQ includes synthetic operational datasets for demonstration and analysis.

- The included CSV data is historical synthetic data, not live plant telemetry.
- Predictive forecasts are based on historical trends and are not guaranteed future generation.
- Anomaly indicators and maintenance priorities are heuristic investigation aids.
- The Command Center includes explicitly labelled illustrative demo fault scenarios.
- Solar Atlas markers are approximate schematic positions, not GPS-accurate locations.

These insights should support investigation rather than be treated as confirmed equipment diagnoses.

## 🌱 Project Vision

SolarIQ aims to make solar plant operations more transparent, data-driven, and easier to investigate by bringing performance analytics, equipment monitoring, and operational insights into one platform.

## 👨‍💻 Developer

**Ishaan Mantri**

GitHub: [@ishaanCODEZ](https://github.com/ishaanCODEZ)

---

⭐ If you find this project interesting, consider starring the repository!
