# Initial API plan

## Spring Boot API

- `GET /api/health` — service health
- `GET /api/plants` — list plants (planned)
- `POST /api/plants` — create plant (planned)
- `POST /api/uploads` — upload source data (planned)
- `GET /api/investigations` — list investigation cases (planned)
- `GET /api/reports/{id}` — retrieve report (planned)

## Python analytics service

- `GET /health` — service health
- `POST /analyze` — analyze uploaded time-series data (planned)

The planned endpoints are not implemented yet; we will build and test them in sequence.
