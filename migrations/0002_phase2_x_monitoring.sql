-- MadridPulse AI - Phase 2: X monitoring.
-- Additive only, so it can be applied to a database created by 0001.

-- Last processed post ID for the official-account timeline (tracked as a string; X IDs exceed 2^53).
ALTER TABLE scheduled_tasks ADD COLUMN cursor TEXT;

-- Owner account (posting, Phase 5) and the monitored official account (reading, this phase).
ALTER TABLE api_connections ADD COLUMN monitored_account_id TEXT;
ALTER TABLE api_connections ADD COLUMN monitored_display_name TEXT;

-- Set when X returns HTTP 429; monitoring skips X calls until this time.
ALTER TABLE api_connections ADD COLUMN rate_limited_until INTEGER;
