-- Owner request: remove the member notes and emergency contact fields.
ALTER TABLE members DROP COLUMN emergency_contact;
ALTER TABLE members DROP COLUMN notes;
