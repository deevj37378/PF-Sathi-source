const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { initialiseDatabase, findMemberForLogin, getMemberProfile, createDemoMember, createTransferRequest, recordLoginAttempt } = require('./db');

const port = process.env.PORT || 3000;
const publicDir = path.join(__dirname, 'public');
const sessions = new Map();


function json(res, status, payload) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(payload));
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => { body += chunk; if (body.length > 100000) req.destroy(); });
    req.on('end', () => { try { resolve(body ? JSON.parse(body) : {}); } catch { reject(new Error('Invalid JSON')); } });
  });
}
function tokenFor(req) { return req.headers.authorization?.replace('Bearer ', ''); }
async function memberFor(req) { const memberId = sessions.get(tokenFor(req)); return memberId ? getMemberProfile(memberId) : null; }
function serveFile(res, requestPath) {
  const requested = requestPath === '/' ? '/index.html' : requestPath;
  const file = path.normalize(path.join(publicDir, requested));
  if (!file.startsWith(publicDir)) return json(res, 403, { error: 'Forbidden' });
  fs.readFile(file, (err, content) => {
    if (err) return fs.readFile(path.join(publicDir, 'index.html'), (fallbackErr, fallback) => fallbackErr ? json(res, 404, { error: 'Not found' }) : sendFile(res, fallback, 'text/html; charset=utf-8'));
    const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml' };
    sendFile(res, content, types[path.extname(file)] || 'application/octet-stream');
  });
}
function sendFile(res, body, type) { res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-cache' }); res.end(body); }

async function handleRequest(req, res) {
  try {
    if (req.method === 'POST' && req.url === '/api/login') {
      const { uan, password } = await readBody(req);
      const member = await findMemberForLogin(String(uan || '').trim(), password);
      // Unknown values are deliberately not persisted: only synthetic demo UANs may enter this prototype.
      await recordLoginAttempt(member?.id || null, member ? 'success' : 'rejected');
      if (!member) return json(res, 401, { error: 'Use one of the synthetic demo UANs shown below. Real UANs are not accepted or stored.' });
      const token = crypto.randomUUID(); sessions.set(token, member.id);
      return json(res, 200, { token, user: await getMemberProfile(member.id) });
    }
    if (req.method === 'POST' && req.url === '/api/register') {
      const { uan, password, name, email, syntheticConfirmed } = await readBody(req);
      const demoUan = String(uan || '').trim();
      const demoName = String(name || '').trim();
      const demoEmail = String(email || '').trim().toLowerCase();
      if (!syntheticConfirmed) return json(res, 400, { error: 'Please confirm that every value is fictional demo data.' });
      if (!/^9\d{11}$/.test(demoUan)) return json(res, 400, { error: 'Use a fictional 12-digit demo UAN beginning with 9. Real UANs are not accepted.' });
      if (demoName.length < 2 || demoName.length > 60) return json(res, 400, { error: 'Use a fictional display name between 2 and 60 characters.' });
      if (!/^[^\s@]+@example\.test$/.test(demoEmail)) return json(res, 400, { error: 'Use a fictional email ending in @example.test.' });
      if (typeof password !== 'string' || password.length < 8 || password.length > 128) return json(res, 400, { error: 'Choose a password between 8 and 128 characters.' });
      const profile = await createDemoMember({ uan: demoUan, password, name: demoName, email: demoEmail });
      const token = crypto.randomUUID();
      const member = await findMemberForLogin(demoUan, password);
      sessions.set(token, member.id);
      await recordLoginAttempt(member.id, 'success');
      return json(res, 201, { token, user: profile });
    }
    if (req.url === '/api/me' && req.method === 'GET') {
      const member = await memberFor(req); return member ? json(res, 200, member) : json(res, 401, { error: 'Please sign in again.' });
    }
    if (req.url === '/api/transfer' && req.method === 'POST') {
      const member = await memberFor(req); if (!member) return json(res, 401, { error: 'Please sign in again.' });
      const openCheck = member.checks.find(check => check.status === 'action');
      if (openCheck) return json(res, 422, { error: 'Your transfer cannot be submitted yet.', blocker: openCheck });
      if (member.claim) return json(res, 409, { error: 'A transfer request is already in progress.', claim: member.claim });
      return json(res, 201, { claim: await createTransferRequest(sessions.get(tokenFor(req))) });
    }
    if (req.url === '/api/logout' && req.method === 'POST') { sessions.delete(tokenFor(req)); return json(res, 200, { ok: true }); }
    if (req.url.startsWith('/api/')) return json(res, 404, { error: 'API route not found.' });
    serveFile(res, req.url.split('?')[0]);
  } catch (error) { console.error(error); json(res, error.status || 500, { error: error.status ? error.message : 'Something went wrong in the demo. Please try again.' }); }
}

let databaseReady;
function ensureDatabase() {
  databaseReady ||= initialiseDatabase();
  return databaseReady;
}

async function vercelHandler(req, res) {
  try {
    await ensureDatabase();
    return handleRequest(req, res);
  } catch (error) {
    console.error('PF Sathi database initialization failed.', error);
    return json(res, 503, { error: 'The demo database is temporarily unavailable.' });
  }
}

if (require.main === module) {
  ensureDatabase()
    .then(() => http.createServer(handleRequest).listen(port, () => console.log(`PF Sathi running at http://localhost:${port}`)))
    .catch(error => { console.error('PF Sathi could not connect to PostgreSQL.', error); process.exit(1); });
}

module.exports = vercelHandler;
