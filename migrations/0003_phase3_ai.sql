-- MadridPulse AI - Phase 3: AI classification.
-- Additive only.

-- Structured facts extracted by the model and verified by guardrails (players, formation, transfer status).
ALTER TABLE news ADD COLUMN extracted_json TEXT;

-- Model identifier that produced the classification (audit trail).
ALTER TABLE news ADD COLUMN ai_model TEXT;
