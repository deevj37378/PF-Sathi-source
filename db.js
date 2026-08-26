const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { Pool } = require('pg');

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL must be set. See docker-compose.yml.');
const isNeon = process.env.DATABASE_URL.includes('neon.tech') || process.env.DATABASE_URL.includes('neon.com');
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_SSL === 'true' || isNeon ? { rejectUnauthorized: false } : false,
  max: 5,
  connectionTimeoutMillis: 10000,
  idleTimeoutMillis: 10000
});

async function initialiseDatabase() {
  await pool.query(fs.readFileSync(path.join(__dirname, 'db', 'init.sql'), 'utf8'));
  await ensureSeedAccounts();
}
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}
function passwordMatches(password, storedHash) {
  if (!storedHash || !password) return false;
  const [salt, savedHash] = storedHash.split(':');
  if (!salt || !savedHash) return false;
  const candidate = crypto.scryptSync(password, salt, 64).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(candidate, 'hex'), Buffer.from(savedHash, 'hex'));
}
async function ensureSeedAccounts() {
  for (const account of [
    { uan: '100200300400', email: 'asha@example.test' },
    { uan: '100200300401', email: 'rahul@example.test' }
  ]) {
    const { rows } = await pool.query('SELECT id, password_hash FROM members WHERE demo_uan = $1', [account.uan]);
    if (rows[0] && !rows[0].password_hash) await pool.query('UPDATE members SET password_hash = $1, email = COALESCE(email, $2) WHERE id = $3', [hashPassword('PFSathi2026'), account.email, rows[0].id]);
  }
}
async function findMemberForLogin(uan, password) {
  const { rows } = await pool.query('SELECT id, password_hash FROM members WHERE demo_uan = $1', [uan]);
  return rows[0] && passwordMatches(password, rows[0].password_hash) ? rows[0] : null;
}
async function getMemberProfile(memberId) {
  const member = (await pool.query('SELECT id, name, hindi_name, masked_phone, email FROM members WHERE id = $1', [memberId])).rows[0];
  if (!member) return null;
  const jobs = (await pool.query('SELECT employer, member_id_label AS "memberId", joined_label AS joined, exited_label AS exited, balance, role FROM employment_records WHERE member_id = $1 ORDER BY role', [memberId])).rows;
  const checks = (await pool.query('SELECT check_key AS id, title, hindi_title AS hi, status, detail FROM readiness_checks WHERE member_id = $1 ORDER BY position', [memberId])).rows;
  const claim = (await pool.query("SELECT claim_code AS id, status, to_char(submitted_at AT TIME ZONE 'Asia/Kolkata', 'DD Mon YYYY') AS \"submittedAt\", next_step AS next FROM transfer_requests WHERE member_id = $1 ORDER BY submitted_at DESC LIMIT 1", [memberId])).rows[0] || null;
  return { name: member.name, hindiName: member.hindi_name, phone: member.masked_phone, email: member.email, previous: jobs.find(job => job.role === 'previous'), current: jobs.find(job => job.role === 'current'), checks, claim };
}
async function createDemoMember({ uan, password, name, email }) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const member = (await client.query('INSERT INTO members (demo_uan, password_hash, name, hindi_name, masked_phone, email) VALUES ($1, $2, $3, $3, $4, $5) RETURNING id', [uan, hashPassword(password), name, '99••• ••000', email])).rows[0];
    await client.query("INSERT INTO employment_records (member_id, role, employer, member_id_label, joined_label, exited_label, balance) VALUES ($1, 'previous', 'Demo Previous Employer', $2, NULL, '15 Mar 2026', 32400), ($1, 'current', 'Demo Current Employer', $3, '01 Apr 2026', NULL, NULL)", [member.id, `DEMO/PREV/${uan.slice(-4)}`, `DEMO/CURR/${uan.slice(-4)}`]);
    const checks = [
      ['uan', 'One active demo UAN', 'एक सक्रिय डेमो UAN', 'done', 'Your fictional account records are connected.', 1],
      ['kyc', 'Demo verification complete', 'डेमो सत्यापन पूरा', 'done', 'No real identity or bank check is performed.', 2],
      ['exit', 'Previous exit date', 'पिछली नौकरी की exit date', 'done', 'A fictional exit date is available for this demo.', 3],
      ['profile', 'Profile details match', 'प्रोफ़ाइल जानकारी मेल खाती है', 'done', 'The fictional records match.', 4]
    ];
    for (const check of checks) await client.query('INSERT INTO readiness_checks (member_id, check_key, title, hindi_title, status, detail, position) VALUES ($1, $2, $3, $4, $5, $6, $7)', [member.id, ...check]);
    await client.query('COMMIT');
    return getMemberProfile(member.id);
  } catch (error) {
    await client.query('ROLLBACK');
    if (error.code === '23505') { const duplicate = new Error('A demo account with that UAN or email already exists.'); duplicate.status = 409; throw duplicate; }
    throw error;
  } finally { client.release(); }
}
async function createTransferRequest(memberId) {
  const claimCode = `TRF-${new Date().getFullYear()}-${Math.floor(100000 + Math.random() * 900000)}`;
  const { rows } = await pool.query("INSERT INTO transfer_requests (member_id, claim_code, status, next_step) VALUES ($1, $2, 'Submitted', 'Your selected employer will review this mock request.') RETURNING claim_code AS id, status, to_char(submitted_at AT TIME ZONE 'Asia/Kolkata', 'DD Mon YYYY') AS \"submittedAt\", next_step AS next", [memberId, claimCode]);
  return rows[0];
}
async function recordLoginAttempt(memberId, outcome) {
  await pool.query('INSERT INTO login_events (member_id, outcome) VALUES ($1, $2)', [memberId, outcome]);
}

module.exports = { initialiseDatabase, findMemberForLogin, getMemberProfile, createDemoMember, createTransferRequest, recordLoginAttempt };
