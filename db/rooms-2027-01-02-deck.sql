-- Decks (2027-01-02): a room with no client, for presenting work and saving it as a PDF. Run once.
ALTER TABLE rooms ADD COLUMN deck INTEGER NOT NULL DEFAULT 0;
