# HYGIT Backend API Contract

This document defines the HTTP and Server-Sent Events (SSE) contract used by the HYGIT React/TypeScript dashboard and local API backend. Run `npm start` from the project root to start the backend, local agent bridge, and frontend.

Base URL (configurable via `VITE_HYGIT_API_URL`): `http://localhost:4000/api/v1`

## Health & Telemetry
- `GET /health` → `{ "status": "ok", "environment": "local" }`
- `GET /system/health` → `SystemHealthSnapshot`
- `GET /metrics/error-trend` → `Array<{ date: string; detected: number; resolved: number }>`

## Projects
- `GET /projects` → `Project[]`
- `POST /projects` → `Project`
- `PATCH /projects/:id` → `Project`
- `DELETE /projects/:id` → `204 No Content`
- `POST /projects/:id/scan` → `{ "accepted": true }`

## Errors & Incidents
- `GET /errors` → `DetectedError[]`
- `GET /incidents` → `Incident[]`

## Local Antigravity Agent Bridge
- `GET /agent/status` → `AgentStatus`
- `POST /agent/connect` → `AgentStatus`
- `POST /agent/disconnect` → `AgentStatus`

## Repair Queue
- `GET /repairs/queue` → `RepairJob[]`
- `POST /repairs/queue` → `RepairJob`
- `POST /repairs/queue/:id/cancel` → `RepairJob`

## Code Changes (Patches)
- `GET /patches` → `CodeChangePatch[]`
- `POST /patches/:id/accept` → `CodeChangePatch`
- `POST /patches/:id/reject` → `CodeChangePatch`
- `POST /patches/:id/revise` → `CodeChangePatch`

## Verification & Git
- `GET /verifications` → `VerificationRun[]`
- `GET /git/repositories` → `GitRepositoryState[]`

## Audit Logs & Settings
- `GET /logs` → `ActivityLogEntry[]`
- `GET /settings` → `HygitSettings`
- `PUT /settings` → `HygitSettings`

## Real-Time Events (SSE)
- `GET /events` → `text/event-stream` emitting JSON frames `{ "type": string, "payload": unknown }`
