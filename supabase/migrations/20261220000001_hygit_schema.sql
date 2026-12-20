-- =============================================================================
-- HYGIT — Autonomous Self-Healing Development Platform
-- Supabase PostgreSQL Schema Migration
-- =============================================================================
-- Security model:
--   - Backend-mediated database access only (Elixir/Ecto or Node API via DATABASE_URL).
--   - Row Level Security (RLS) is enabled on every table with no anonymous/public policies.
--   - Never expose service_role or DATABASE_URL credentials to frontend code.
-- =============================================================================

create extension if not exists pgcrypto;

-- Helper trigger to keep updated_at current
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 1. projects
create table if not exists public.projects (
  id                  uuid primary key default gen_random_uuid(),
  slug                text not null unique,
  name                text not null,
  repo_url            text,
  local_path          text,
  language            text not null default 'TypeScript',
  framework           text,
  build_command       text,
  test_command        text,
  health              text not null default 'UNKNOWN'
                        check (health in ('HEALTHY', 'DEGRADED', 'CRITICAL', 'UNKNOWN')),
  monitoring_enabled  boolean not null default false,
  last_scan_at        timestamptz,
  metadata            jsonb not null default '{}'::jsonb,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create trigger trg_projects_updated_at
  before update on public.projects
  for each row execute function public.set_updated_at();

create index if not exists idx_projects_health on public.projects (health);
create index if not exists idx_projects_monitoring on public.projects (monitoring_enabled);

-- 2. workspace_scans
create table if not exists public.workspace_scans (
  id               uuid primary key default gen_random_uuid(),
  project_id       uuid not null references public.projects(id) on delete cascade,
  status           text not null default 'PENDING'
                     check (status in ('PENDING', 'RUNNING', 'COMPLETED', 'FAILED')),
  started_at       timestamptz not null default now(),
  completed_at     timestamptz,
  errors_found     integer not null default 0 check (errors_found >= 0),
  summary          text,
  diagnostics      jsonb not null default '{}'::jsonb,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create trigger trg_workspace_scans_updated_at
  before update on public.workspace_scans
  for each row execute function public.set_updated_at();

create index if not exists idx_workspace_scans_project_id on public.workspace_scans (project_id);
create index if not exists idx_workspace_scans_status on public.workspace_scans (status);
create index if not exists idx_workspace_scans_started_at on public.workspace_scans (started_at desc);

-- 3. incidents
create table if not exists public.incidents (
  id                     uuid primary key default gen_random_uuid(),
  project_id             uuid not null references public.projects(id) on delete cascade,
  incident_key           text unique,
  error_category         text not null
                           check (error_category in (
                             'javascript', 'typescript', 'build_failure', 'compilation',
                             'api_failure', 'http_error', 'database_failure',
                             'runtime_exception', 'dependency_error', 'test_failure'
                           )),
  severity               text not null
                           check (severity in ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'INFO')),
  status                 text not null default 'DETECTED'
                           check (status in (
                             'DETECTED', 'DIAGNOSING', 'REPAIR_REQUESTED',
                             'REPAIR_PROPOSED', 'AWAITING_VERIFICATION',
                             'VERIFIED', 'REJECTED', 'ROLLED_BACK',
                             'HUMAN_REVIEW_REQUIRED'
                           )),
  summary                text not null,
  root_cause_hypothesis  text,
  affected_files         jsonb not null default '[]'::jsonb,
  evidence               jsonb not null default '[]'::jsonb,
  timeline               jsonb not null default '[]'::jsonb,
  detected_at            timestamptz not null default now(),
  resolved_at            timestamptz,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);

create trigger trg_incidents_updated_at
  before update on public.incidents
  for each row execute function public.set_updated_at();

create index if not exists idx_incidents_project_id on public.incidents (project_id);
create index if not exists idx_incidents_status on public.incidents (status);
create index if not exists idx_incidents_severity on public.incidents (severity);
create index if not exists idx_incidents_detected_at on public.incidents (detected_at desc);

-- 4. detected_errors
create table if not exists public.detected_errors (
  id                uuid primary key default gen_random_uuid(),
  project_id        uuid not null references public.projects(id) on delete cascade,
  incident_id       uuid references public.incidents(id) on delete set null,
  scan_id           uuid references public.workspace_scans(id) on delete set null,
  error_type        text not null
                      check (error_type in (
                        'javascript', 'typescript', 'build_failure', 'compilation',
                        'api_failure', 'http_error', 'database_failure',
                        'runtime_exception', 'dependency_error', 'test_failure'
                      )),
  severity          text not null
                      check (severity in ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'INFO')),
  message           text not null,
  file_path         text,
  line_number       integer check (line_number is null or line_number > 0),
  column_number     integer check (column_number is null or column_number > 0),
  stack_trace       text,
  occurrence_count  integer not null default 1 check (occurrence_count > 0),
  fingerprint       text,
  diagnostics       jsonb not null default '{}'::jsonb,
  first_detected_at timestamptz not null default now(),
  last_detected_at  timestamptz not null default now(),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create trigger trg_detected_errors_updated_at
  before update on public.detected_errors
  for each row execute function public.set_updated_at();

create index if not exists idx_detected_errors_project_id on public.detected_errors (project_id);
create index if not exists idx_detected_errors_incident_id on public.detected_errors (incident_id);
create index if not exists idx_detected_errors_fingerprint on public.detected_errors (fingerprint);
create index if not exists idx_detected_errors_last_detected on public.detected_errors (last_detected_at desc);

-- 5. agent_sessions
create table if not exists public.agent_sessions (
  id                    uuid primary key default gen_random_uuid(),
  agent_name            text not null default 'antigravity',
  integration_mode      text not null
                          check (integration_mode in ('LOCAL_BRIDGE', 'HUMAN_HANDOFF', 'NONE')),
  connection_status     text not null
                          check (connection_status in ('CONNECTED', 'DISCONNECTED', 'INTEGRATION_NOT_AVAILABLE', 'CONNECTING')),
  availability          text not null default 'UNAVAILABLE'
                          check (availability in ('AVAILABLE', 'BUSY', 'UNAVAILABLE')),
  bridge_endpoint       text,
  started_at            timestamptz not null default now(),
  last_communication_at timestamptz,
  ended_at              timestamptz,
  metadata              jsonb not null default '{}'::jsonb,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

create trigger trg_agent_sessions_updated_at
  before update on public.agent_sessions
  for each row execute function public.set_updated_at();

create index if not exists idx_agent_sessions_status on public.agent_sessions (connection_status);

-- 6. repair_jobs
create table if not exists public.repair_jobs (
  id               uuid primary key default gen_random_uuid(),
  incident_id      uuid not null references public.incidents(id) on delete cascade,
  project_id       uuid not null references public.projects(id) on delete cascade,
  agent_session_id uuid references public.agent_sessions(id) on delete set null,
  description      text not null,
  priority         text not null default 'NORMAL'
                     check (priority in ('CRITICAL', 'HIGH', 'NORMAL', 'LOW')),
  state            text not null default 'CREATED'
                     check (state in (
                       'CREATED', 'QUEUED', 'DISPATCHING', 'ASSIGNED',
                       'INVESTIGATING', 'PATCH_PROPOSED', 'AWAITING_VERIFICATION',
                       'VERIFIED', 'REJECTED', 'FAILED', 'CANCELLED'
                     )),
  assigned_agent   text,
  worktree_path    text,
  repair_branch    text,
  attempts         integer not null default 0 check (attempts >= 0),
  error_message    text,
  payload          jsonb not null default '{}'::jsonb,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create trigger trg_repair_jobs_updated_at
  before update on public.repair_jobs
  for each row execute function public.set_updated_at();

create index if not exists idx_repair_jobs_incident_id on public.repair_jobs (incident_id);
create index if not exists idx_repair_jobs_project_id on public.repair_jobs (project_id);
create index if not exists idx_repair_jobs_state on public.repair_jobs (state);
create index if not exists idx_repair_jobs_priority on public.repair_jobs (priority);

-- 7. repair_changes (stores diffs & summaries, not unnecessary full source files)
create table if not exists public.repair_changes (
  id             uuid primary key default gen_random_uuid(),
  repair_job_id  uuid not null references public.repair_jobs(id) on delete cascade,
  file_path      text not null,
  diff           text not null,
  added_lines    integer not null default 0 check (added_lines >= 0),
  removed_lines  integer not null default 0 check (removed_lines >= 0),
  explanation    text,
  status         text not null default 'PENDING_REVIEW'
                   check (status in ('PENDING_REVIEW', 'ACCEPTED', 'REJECTED', 'REVISION_REQUESTED')),
  metadata       jsonb not null default '{}'::jsonb,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create trigger trg_repair_changes_updated_at
  before update on public.repair_changes
  for each row execute function public.set_updated_at();

create index if not exists idx_repair_changes_job_id on public.repair_changes (repair_job_id);
create index if not exists idx_repair_changes_status on public.repair_changes (status);

-- 8. verification_runs (only HYGIT verification engine may mark a job VERIFIED)
create table if not exists public.verification_runs (
  id                uuid primary key default gen_random_uuid(),
  repair_job_id     uuid not null references public.repair_jobs(id) on delete cascade,
  overall_result    text not null default 'NOT_RUN'
                      check (overall_result in ('PASSED', 'FAILED', 'RUNNING', 'NOT_RUN')),
  verified_by_hygit boolean not null default true,
  checks            jsonb not null default '[]'::jsonb,
  started_at        timestamptz not null default now(),
  completed_at      timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create trigger trg_verification_runs_updated_at
  before update on public.verification_runs
  for each row execute function public.set_updated_at();

create index if not exists idx_verification_runs_job_id on public.verification_runs (repair_job_id);
create index if not exists idx_verification_runs_result on public.verification_runs (overall_result);

-- 9. approvals
create table if not exists public.approvals (
  id             uuid primary key default gen_random_uuid(),
  repair_job_id  uuid not null references public.repair_jobs(id) on delete cascade,
  decision       text not null check (decision in ('APPROVED', 'REJECTED', 'REVISION_REQUESTED')),
  decided_by     text not null,
  note           text,
  decided_at     timestamptz not null default now(),
  created_at     timestamptz not null default now()
);

create index if not exists idx_approvals_job_id on public.approvals (repair_job_id);
create index if not exists idx_approvals_decision on public.approvals (decision);

-- 10. activity_logs
create table if not exists public.activity_logs (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid references public.projects(id) on delete set null,
  actor       text not null,
  event_type  text not null
                check (event_type in (
                  'ERROR_DETECTED', 'INCIDENT_CREATED', 'AGENT_CONNECTION',
                  'REPAIR_SUBMITTED', 'AGENT_RESPONSE', 'FILE_MODIFIED',
                  'VERIFICATION_EXECUTED', 'PATCH_APPROVED', 'PATCH_REJECTED',
                  'ROLLBACK', 'DEPLOYMENT', 'PROJECT_UPDATED', 'SYSTEM'
                )),
  severity    text not null default 'INFO'
                check (severity in ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'INFO')),
  details     text not null,
  metadata    jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);

create index if not exists idx_activity_logs_project_id on public.activity_logs (project_id);
create index if not exists idx_activity_logs_event_type on public.activity_logs (event_type);
create index if not exists idx_activity_logs_created_at on public.activity_logs (created_at desc);

-- =============================================================================
-- Row Level Security (Backend-only by default — zero public browser access)
-- =============================================================================
alter table public.projects           enable row level security;
alter table public.workspace_scans    enable row level security;
alter table public.incidents          enable row level security;
alter table public.detected_errors    enable row level security;
alter table public.agent_sessions     enable row level security;
alter table public.repair_jobs        enable row level security;
alter table public.repair_changes     enable row level security;
alter table public.verification_runs  enable row level security;
alter table public.approvals          enable row level security;
alter table public.activity_logs      enable row level security;

-- Seed initial project (no fabricated repo URL or local path)
insert into public.projects (slug, name, language, framework, monitoring_enabled)
values ('hyna-studio-website', 'Hyna Studio Website', 'TypeScript', 'Web Application (Configure in Settings)', false)
on conflict (slug) do nothing;
