CREATE TABLE IF NOT EXISTS members (
  id SERIAL PRIMARY KEY,
  demo_uan VARCHAR(12) UNIQUE NOT NULL,
  password_hash TEXT, email TEXT UNIQUE, name TEXT NOT NULL, hindi_name TEXT NOT NULL, masked_phone TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE members ALTER COLUMN demo_uan TYPE TEXT;
ALTER TABLE members ADD COLUMN IF NOT EXISTS password_hash TEXT;
ALTER TABLE members ADD COLUMN IF NOT EXISTS email TEXT UNIQUE;
ALTER TABLE members DROP COLUMN IF EXISTS demo_password;
CREATE TABLE IF NOT EXISTS employment_records (
  id SERIAL PRIMARY KEY, member_id INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('previous', 'current')), employer TEXT NOT NULL, member_id_label TEXT NOT NULL,
  joined_label TEXT, exited_label TEXT, balance INTEGER, UNIQUE(member_id, role)
);
CREATE TABLE IF NOT EXISTS readiness_checks (
  id SERIAL PRIMARY KEY, member_id INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  check_key TEXT NOT NULL, title TEXT NOT NULL, hindi_title TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('done', 'action')), detail TEXT NOT NULL, position SMALLINT NOT NULL,
  UNIQUE(member_id, check_key)
);
CREATE TABLE IF NOT EXISTS transfer_requests (
  id SERIAL PRIMARY KEY, member_id INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  claim_code TEXT UNIQUE NOT NULL, status TEXT NOT NULL, next_step TEXT NOT NULL, submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS one_open_transfer_per_member ON transfer_requests(member_id) WHERE status IN ('Submitted', 'Employer review', 'Field office processing');
CREATE TABLE IF NOT EXISTS login_events (
  id BIGSERIAL PRIMARY KEY, member_id INTEGER REFERENCES members(id) ON DELETE SET NULL,
  outcome TEXT NOT NULL CHECK (outcome IN ('success', 'rejected')), created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO members (demo_uan, email, name, hindi_name, masked_phone) VALUES
  ('100200300400', 'asha@example.test', 'Asha Verma', 'आशा वर्मा', '98••• ••214'),
  ('100200300401', 'rahul@example.test', 'Rahul Kumar', 'राहुल कुमार', '97••• ••018')
ON CONFLICT (demo_uan) DO NOTHING;

INSERT INTO employment_records (member_id, role, employer, member_id_label, joined_label, exited_label, balance)
SELECT id, 'previous', 'Sahyog Retail Services', 'MH/PN/314709/000/4837', NULL, '28 Mar 2025', 48620 FROM members WHERE demo_uan = '100200300400'
ON CONFLICT (member_id, role) DO NOTHING;
INSERT INTO employment_records (member_id, role, employer, member_id_label, joined_label, exited_label, balance)
SELECT id, 'current', 'Nayi Disha Technologies Pvt Ltd', 'MH/PN/447201/000/1182', '12 Apr 2025', NULL, NULL FROM members WHERE demo_uan = '100200300400'
ON CONFLICT (member_id, role) DO NOTHING;
INSERT INTO employment_records (member_id, role, employer, member_id_label, joined_label, exited_label, balance)
SELECT id, 'previous', 'Metro Fleet Solutions', 'DL/CP/445190/000/8211', NULL, 'Not recorded', 22140 FROM members WHERE demo_uan = '100200300401'
ON CONFLICT (member_id, role) DO NOTHING;
INSERT INTO employment_records (member_id, role, employer, member_id_label, joined_label, exited_label, balance)
SELECT id, 'current', 'Udaan Logistics India', 'DL/CP/812007/000/0924', '03 Jun 2025', NULL, NULL FROM members WHERE demo_uan = '100200300401'
ON CONFLICT (member_id, role) DO NOTHING;

INSERT INTO readiness_checks (member_id, check_key, title, hindi_title, status, detail, position)
SELECT id, v.key, v.title, v.hi, v.status, v.detail, v.position
FROM members m CROSS JOIN (VALUES
  ('uan', 'One active UAN', 'एक सक्रिय UAN', 'done', 'Your old and new member IDs are linked to one UAN.', 1),
  ('kyc', 'KYC approved', 'KYC स्वीकृत', 'done', 'Identity and bank checks are shown as approved in this demo.', 2),
  ('exit', 'Previous exit date', 'पिछली नौकरी की exit date', 'done', 'Your employer-recorded exit date is available.', 3),
  ('profile', 'Profile details match', 'प्रोफ़ाइल जानकारी मेल खाती है', 'done', 'Name and date of birth match across the two records.', 4)
) AS v(key, title, hi, status, detail, position) WHERE m.demo_uan = '100200300400'
ON CONFLICT (member_id, check_key) DO NOTHING;
INSERT INTO readiness_checks (member_id, check_key, title, hindi_title, status, detail, position)
SELECT id, v.key, v.title, v.hi, v.status, v.detail, v.position
FROM members m CROSS JOIN (VALUES
  ('uan', 'One active UAN', 'एक सक्रिय UAN', 'done', 'Your member IDs are linked to one UAN.', 1),
  ('kyc', 'KYC approved', 'KYC स्वीकृत', 'done', 'Identity and bank checks are shown as approved in this demo.', 2),
  ('exit', 'Previous exit date', 'पिछली नौकरी की exit date', 'action', 'The previous employer has not recorded your exit date yet.', 3),
  ('profile', 'Profile details match', 'प्रोफ़ाइल जानकारी मेल खाती है', 'done', 'Name and date of birth match across the two records.', 4)
) AS v(key, title, hi, status, detail, position) WHERE m.demo_uan = '100200300401'
ON CONFLICT (member_id, check_key) DO NOTHING;
