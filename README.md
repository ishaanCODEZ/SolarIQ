# SolarIQ

SolarIQ is a starter full-stack project for investigating solar-plant underperformance using uploaded operational data.

## Project structure

- `frontend/` — React + Vite user interface
- `backend/` — Java 21 + Spring Boot REST API
- `analytics/` — Python + FastAPI data-analysis service
- `database/` — PostgreSQL schema
- `sample-data/` — synthetic CSV datasets (to be generated in the next implementation step)
- `documentation/` — architecture and project notes

## Prerequisites

- Node.js 22+ and npm
- Java JDK 21
- Apache Maven 3.9+
- Python 3.11+
- PostgreSQL 15+ (or a hosted PostgreSQL database)

## Open in Antigravity

1. Extract the ZIP file to a folder you can easily find, for example `Documents/SolarIQ`.
2. In Antigravity, choose **File → Open Folder** and select the extracted `SolarIQ` folder.
3. Open the integrated terminal. Make sure the terminal is at the root `SolarIQ` folder.

## Run the frontend

```powershell
cd frontend
npm install
npm run dev
```

Open the local URL printed by Vite (usually `http://localhost:5173`).

## Run the Java backend

Open a second terminal at the project root:

```powershell
cd backend
mvn spring-boot:run
```

The API health endpoint will be available at `http://localhost:8080/api/health`.

## Run the Python analytics service

Open a third terminal at the project root:

```powershell
cd analytics
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

The health endpoint will be available at `http://localhost:8000/health`.

If PowerShell blocks virtual-environment activation, run this for the current terminal only:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\.venv\Scripts\Activate.ps1
```

## Important

- The frontend currently uses illustrative demo values. They are not real plant measurements.
- Database connection, authentication, CSV ingestion, synthetic data generation, baseline calculations, event correlation, and report generation will be implemented step by step.
- Do not put database passwords, API keys, or other secrets in source files. Use environment variables.
