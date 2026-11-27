-- Owner request: no date of birth; record when a member leaves the gym.
ALTER TABLE members DROP COLUMN date_of_birth;
ALTER TABLE check_ins ADD COLUMN checked_out_at timestamptz;
ALTER TABLE check_ins ADD CONSTRAINT check_ins_out_after_in CHECK (checked_out_at IS NULL OR checked_out_at > checked_in_at);
