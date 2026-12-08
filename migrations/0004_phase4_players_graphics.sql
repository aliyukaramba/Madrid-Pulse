-- MadridPulse AI - Phase 4: player photos and graphics.
-- Additive only.

-- A photo may be used only when the administrator attests they hold the rights to it.
ALTER TABLE players ADD COLUMN photo_rights_attested INTEGER NOT NULL DEFAULT 0 CHECK (photo_rights_attested IN (0, 1));
ALTER TABLE players ADD COLUMN photo_content_type TEXT;

-- Graphic renders are tracked per generated_content row; a render job is idempotent on this key.
ALTER TABLE generated_content ADD COLUMN render_attempts INTEGER NOT NULL DEFAULT 0;
ALTER TABLE generated_content ADD COLUMN rendered_at INTEGER;
