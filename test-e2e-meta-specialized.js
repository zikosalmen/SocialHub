// test-e2e-meta-specialized.js
const http = require('http');

async function request(options, body = null) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => data += chunk);
      res.on('end', () => resolve({
        statusCode: res.statusCode,
        headers: res.headers,
        body: data
      }));
    });
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

async function run() {
  console.log('=== TEST META SPECIALIZED DIAGNOSTICS & OPTIONAL PAGE ID ===');

  // 1. Get CSRF
  const csrfRes = await request({
    hostname: '127.0.0.1',
    port: 8080,
    path: '/api/auth/csrf',
    method: 'GET'
  });
  const csrfToken = JSON.parse(csrfRes.body).token;
  let cookies = csrfRes.headers['set-cookie'].map(c => c.split(';')[0]).join('; ');

  // 2. Register
  const email = `test-meta-diag-${Date.now()}@pagepilot.tn`;
  const regPayload = JSON.stringify({
    firstName: 'Sami', lastName: 'Trabelsi', email: email,
    phone: '+21698123456', password: 'safe-long-password-99', tenantName: 'Diag Tenant'
  });
  await request({
    hostname: '127.0.0.1', port: 8080, path: '/api/auth/register', method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(regPayload), 'X-XSRF-TOKEN': csrfToken, 'Cookie': cookies }
  }, regPayload);

  // 3. Verify
  const mailRes = await request({ hostname: '127.0.0.1', port: 8080, path: `/api/dev/mailbox/${encodeURIComponent(email)}`, method: 'GET', headers: { 'Cookie': cookies } });
  const verifyToken = JSON.parse(mailRes.body).link.match(/token=([A-Za-z0-9_-]+)/)[1];
  const verPayload = JSON.stringify({ token: verifyToken });
  await request({
    hostname: '127.0.0.1', port: 8080, path: '/api/auth/verify-email', method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(verPayload), 'X-XSRF-TOKEN': csrfToken, 'Cookie': cookies }
  }, verPayload);

  // 4. Login
  const loginPayload = JSON.stringify({ email, password: 'safe-long-password-99' });
  const loginRes = await request({
    hostname: '127.0.0.1', port: 8080, path: '/api/auth/login', method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(loginPayload), 'X-XSRF-TOKEN': csrfToken, 'Cookie': cookies }
  }, loginPayload);
  const authCookie = loginRes.headers['set-cookie'].map(c => c.split(';')[0]).join('; ');
  cookies += '; ' + authCookie;

  console.log('\n--- CAS 1: Test avec un vrai token Meta invalide/expiré (doit identifier spécifiquement le TOKEN) ---');
  const badTokenPayload = JSON.stringify({
    accessToken: 'EAABwzFakeMetaTokenThatDoesNotExitInFacebookServers12345678901234567890'
  });
  const badTokenRes = await request({
    hostname: '127.0.0.1', port: 8080, path: '/api/config/keys/test-meta', method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(badTokenPayload), 'X-XSRF-TOKEN': csrfToken, 'Cookie': cookies }
  }, badTokenPayload);
  console.log('Réponse test token invalide :', badTokenRes.body);
  const badTokenJson = JSON.parse(badTokenRes.body);
  if (badTokenJson.success !== false || badTokenJson.errorTarget !== 'token') {
    throw new Error('Échec : Le diagnostic spécialisé aurait dû cibler le jeton (errorTarget: token)');
  }
  console.log('=> SUCCÈS : Le diagnostic indique précisément le jeton (errorTarget: token) !');

  console.log('\n--- CAS 2: Test sans ID de Page (ID de Page facultatif / auto-découvert) ---');
  const mockTokenPayload = JSON.stringify({
    accessToken: 'pagepilot-demo-page-token'
  });
  const mockTokenRes = await request({
    hostname: '127.0.0.1', port: 8080, path: '/api/config/keys/test-meta', method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(mockTokenPayload), 'X-XSRF-TOKEN': csrfToken, 'Cookie': cookies }
  }, mockTokenPayload);
  console.log('Réponse test sans Page ID :', mockTokenRes.body);
  const mockTokenJson = JSON.parse(mockTokenRes.body);
  if (mockTokenJson.success !== true || !mockTokenJson.pageId) {
    throw new Error('Échec : La détection automatique de la page aurait dû réussir');
  }
  console.log('=> SUCCÈS : Page Facebook auto-détectée :', mockTokenJson.pageName, 'ID:', mockTokenJson.pageId);

  console.log('\n--- CAS 3: Test avec jeton valide mais ID de page inexistant (doit cibler spécifiquement l\'ID DE PAGE) ---');
  const badPagePayload = JSON.stringify({
    accessToken: 'pagepilot-demo-page-token',
    pageId: 'invalid-page'
  });
  const badPageRes = await request({
    hostname: '127.0.0.1', port: 8080, path: '/api/config/keys/test-meta', method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(badPagePayload), 'X-XSRF-TOKEN': csrfToken, 'Cookie': cookies }
  }, badPagePayload);
  console.log('Réponse test ID page invalide :', badPageRes.body);
  const badPageJson = JSON.parse(badPageRes.body);
  if (badPageJson.success !== false || badPageJson.errorTarget !== 'pageId') {
    throw new Error('Échec : Le diagnostic spécialisé aurait dû cibler la page (errorTarget: pageId)');
  }
  console.log('=> SUCCÈS : Le diagnostic indique précisément l\'ID de page (errorTarget: pageId) !');

  console.log('\n===============================================================');
  console.log('=== TOUS LES TESTS DE DIAGNOSTIC SPÉCIALISÉ ONT RÉUSSI ! ===');
  console.log('===============================================================');
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});

