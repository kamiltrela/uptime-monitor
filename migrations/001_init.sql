CREATE TABLE monitors (
  id                SERIAL PRIMARY KEY,
  slug              TEXT NOT NULL UNIQUE,
  name              TEXT NOT NULL,
  url               TEXT NOT NULL,
  method            TEXT NOT NULL DEFAULT 'GET',
  expected_status   INT  NOT NULL DEFAULT 200,
  interval_seconds  INT  NOT NULL DEFAULT 60 CHECK (interval_seconds >= 10),
  timeout_ms        INT  NOT NULL DEFAULT 10000,
  failure_threshold INT  NOT NULL DEFAULT 3 CHECK (failure_threshold >= 1),
  enabled           BOOLEAN NOT NULL DEFAULT TRUE,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE checks (
  id          BIGSERIAL PRIMARY KEY,
  monitor_id  INT NOT NULL REFERENCES monitors(id) ON DELETE CASCADE,
  checked_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  ok          BOOLEAN NOT NULL,
  status_code INT,
  latency_ms  INT,
  error       TEXT
);
CREATE INDEX checks_monitor_time ON checks (monitor_id, checked_at DESC);

CREATE TABLE incidents (
  id          SERIAL PRIMARY KEY,
  monitor_id  INT NOT NULL REFERENCES monitors(id) ON DELETE CASCADE,
  started_at  TIMESTAMPTZ NOT NULL,
  resolved_at TIMESTAMPTZ,
  cause       TEXT NOT NULL
);
-- At most one open incident per monitor.
CREATE UNIQUE INDEX incidents_one_open ON incidents (monitor_id) WHERE resolved_at IS NULL;
CREATE INDEX incidents_started ON incidents (started_at DESC);
