CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE owners (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name text NOT NULL,
  phone text NOT NULL UNIQUE,
  email text UNIQUE,
  password_hash text NOT NULL,
  role text NOT NULL DEFAULT 'owner',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  duration_days int NOT NULL CHECK (duration_days > 0),
  price_mwk int NOT NULL CHECK (price_mwk >= 0),
  visit_limit int,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE SEQUENCE member_code_seq START 1;
CREATE SEQUENCE receipt_seq START 1;

CREATE TABLE members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_code text NOT NULL UNIQUE,
  full_name text NOT NULL,
  phone text NOT NULL,
  gender text,
  date_of_birth date,
  photo_url text,
  emergency_contact text,
  notes text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','frozen','archived')),
  joined_on date NOT NULL,
  created_by uuid REFERENCES owners(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX members_name_trgm ON members USING gin (full_name gin_trgm_ops);
CREATE INDEX members_phone_idx ON members (phone);

CREATE TABLE subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id uuid NOT NULL REFERENCES members(id),
  plan_id uuid NOT NULL REFERENCES plans(id),
  start_date date NOT NULL,
  end_date date NOT NULL,
  price_mwk int NOT NULL,
  discount_mwk int NOT NULL DEFAULT 0,
  amount_due_mwk int NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','expired','cancelled','frozen')),
  created_by uuid REFERENCES owners(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX subscriptions_member_end ON subscriptions (member_id, end_date);

CREATE TABLE payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id uuid NOT NULL REFERENCES members(id),
  subscription_id uuid REFERENCES subscriptions(id),
  amount_mwk int NOT NULL CHECK (amount_mwk > 0),
  method text NOT NULL CHECK (method IN ('cash','airtel_money','tnm_mpamba','bank','card')),
  reference text,
  paid_at timestamptz NOT NULL DEFAULT now(),
  receipt_no text NOT NULL UNIQUE,
  recorded_by uuid REFERENCES owners(id),
  voided_at timestamptz,
  void_reason text,
  client_id uuid UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX payments_paid_at ON payments (paid_at);

CREATE TABLE check_ins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id uuid NOT NULL REFERENCES members(id),
  subscription_id uuid REFERENCES subscriptions(id),
  checked_in_at timestamptz NOT NULL DEFAULT now(),
  method text NOT NULL DEFAULT 'search' CHECK (method IN ('search','qr')),
  allowed boolean NOT NULL DEFAULT true,
  recorded_by uuid REFERENCES owners(id),
  client_id uuid UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX check_ins_at ON check_ins (checked_in_at);
CREATE INDEX check_ins_member_at ON check_ins (member_id, checked_in_at);

CREATE TABLE audit_log (
  id bigserial PRIMARY KEY,
  owner_id uuid REFERENCES owners(id),
  action text NOT NULL,
  entity text NOT NULL,
  entity_id uuid,
  details jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
