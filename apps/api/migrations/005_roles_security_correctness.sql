-- Roles (owner / manager), session versioning, login lockout, idempotent plan sales,
-- data-integrity constraints and the indexes the per-day queries need.

-- ---- owners: roles, token version, lockout ----
UPDATE owners SET role = 'owner' WHERE role NOT IN ('owner', 'manager');
ALTER TABLE owners ADD CONSTRAINT owners_role_check CHECK (role IN ('owner', 'manager'));
ALTER TABLE owners ADD COLUMN token_version int NOT NULL DEFAULT 0;
ALTER TABLE owners ADD COLUMN failed_login_count int NOT NULL DEFAULT 0;
ALTER TABLE owners ADD COLUMN locked_until timestamptz;
-- phones are stored as digits only; emails lowercase and unique case-insensitively
UPDATE owners SET phone = regexp_replace(phone, '\D', '', 'g');
UPDATE owners SET email = lower(email) WHERE email IS NOT NULL;
CREATE UNIQUE INDEX owners_email_lower_uq ON owners (lower(email));

-- Never disable or demote the last active owner (belt and braces; the API checks first).
CREATE FUNCTION owners_keep_last_owner() RETURNS trigger AS $$
BEGIN
  IF OLD.role = 'owner' AND OLD.is_active AND (NEW.role <> 'owner' OR NOT NEW.is_active) THEN
    IF NOT EXISTS (SELECT 1 FROM owners WHERE role = 'owner' AND is_active AND id <> OLD.id) THEN
      RAISE EXCEPTION 'last_active_owner' USING ERRCODE = 'P0001';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER owners_keep_last_owner BEFORE UPDATE ON owners
  FOR EACH ROW EXECUTE FUNCTION owners_keep_last_owner();

-- ---- idempotent plan sales ----
ALTER TABLE subscriptions ADD COLUMN client_id uuid UNIQUE;

-- ---- constraints ----
ALTER TABLE subscriptions ADD CONSTRAINT subscriptions_dates_check CHECK (end_date >= start_date);
ALTER TABLE subscriptions ADD CONSTRAINT subscriptions_money_check
  CHECK (price_mwk >= 0 AND discount_mwk >= 0 AND amount_due_mwk = price_mwk - discount_mwk AND amount_due_mwk >= 0);
ALTER TABLE payments ADD CONSTRAINT payments_amount_max CHECK (amount_mwk <= 100000000);
ALTER TABLE members ADD CONSTRAINT members_gender_check CHECK (gender IS NULL OR gender IN ('male', 'female'));

-- ---- indexes ----
CREATE INDEX payments_member_live ON payments (member_id) WHERE voided_at IS NULL;
CREATE INDEX check_ins_member_open ON check_ins (member_id) WHERE checked_out_at IS NULL;
CREATE INDEX check_ins_open_at ON check_ins (checked_in_at) WHERE checked_out_at IS NULL;
CREATE INDEX members_status_name ON members (status, full_name);
