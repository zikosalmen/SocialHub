// test-e2e-keys.js: Verification of API Keys (AI & Meta Graph API)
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
  console.log('=== 1. FETCH CSRF TOKEN ===');
  const csrfRes = await request({
    hostname: '127.0.0.1',
    port: 8080,
    path: '/api/auth/csrf',
    method: 'GET'
  });
  const csrfJson = JSON.parse(csrfRes.body);
  const csrfToken = csrfJson.token;
  let cookies = '';
  if (csrfRes.headers['set-cookie']) {
    cookies = csrfRes.headers['set-cookie'].map(c => c.split(';')[0]).join('; ');
  }
  console.log('CSRF Status:', csrfRes.statusCode, 'Token:', csrfToken);

  console.log('\n=== 2. REGISTER USER (POST /api/auth/register) ===');
  const email = `admin-keys-${Date.now()}@pagepilot.tn`;
  const password = 'safe-long-password-42';
  const registerPayload = JSON.stringify({
    firstName: 'Amine',
    lastName: 'Ben Ali',
    email: email,
    phone: '+21699123456',
    password: password,
    tenantName: 'Boutique E-commerce Moderne'
  });

  const regRes = await request({
    hostname: '127.0.0.1',
    port: 8080,
    path: '/api/auth/register',
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(registerPayload),
      'X-XSRF-TOKEN': csrfToken,
      'Cookie': cookies
    }
  }, registerPayload);
  console.log('Register Status:', regRes.statusCode);

  console.log('\n=== 3. RETRIEVE VERIFICATION TOKEN ===');
  const mailRes = await request({
    hostname: '127.0.0.1',
    port: 8080,
    path: `/api/dev/mailbox/${encodeURIComponent(email)}`,
    method: 'GET',
    headers: { 'Cookie': cookies }
  });
  const mailJson = JSON.parse(mailRes.body);
  const tokenMatch = mailJson.link.match(/token=([A-Za-z0-9_-]+)/);
  const verifyToken = tokenMatch[1];
  console.log('Verification Token extracted:', verifyToken);

  console.log('\n=== 4. VERIFY EMAIL ===');
  const verifyPayload = JSON.stringify({ token: verifyToken });
  const verifyRes = await request({
    hostname: '127.0.0.1',
    port: 8080,
    path: '/api/auth/verify-email',
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(verifyPayload),
      'X-XSRF-TOKEN': csrfToken,
      'Cookie': cookies
    }
  }, verifyPayload);
  console.log('Email Verify Status:', verifyRes.statusCode);

  console.log('\n=== 5. LOGIN ===');
  const loginPayload = JSON.stringify({ email, password });
  const loginRes = await request({
    hostname: '127.0.0.1',
    port: 8080,
    path: '/api/auth/login',
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(loginPayload),
      'X-XSRF-TOKEN': csrfToken,
      'Cookie': cookies
    }
  }, loginPayload);
  console.log('Login Status:', loginRes.statusCode);
  if (loginRes.headers['set-cookie']) {
    const newCookies = loginRes.headers['set-cookie'].map(c => c.split(';')[0]).join('; ');
    cookies = cookies ? `${cookies}; ${newCookies}` : newCookies;
  }
  console.log('Updated Cookies with PP_ACCESS');

  console.log('\n=== 6. GET /api/config/keys (DEFAULT CONFIG) ===');
  const getKeysInitRes = await request({
    hostname: '127.0.0.1',
    port: 8080,
    path: '/api/config/keys',
    method: 'GET',
    headers: {
      'Accept': 'application/json',
      'Cookie': cookies
    }
  });
  console.log('Initial Keys Status:', getKeysInitRes.statusCode, getKeysInitRes.body);
  const initConfig = JSON.parse(getKeysInitRes.body);
  if (initConfig.aiKeyConfigured !== false || initConfig.metaTokenConfigured !== false) {
    throw new Error('Initial config should have false for unconfigured keys');
  }

  console.log('\n=== 7. PUT /api/config/keys (SAVE GEMINI & META KEYS) ===');
  const testPageId = 'PAGE-' + Date.now();
  const updatePayload = JSON.stringify({
    aiProvider: 'gemini',
    aiApiKey: 'AIzaSyTestGeminiKey9876543210ZXCVBNM',
    aiModel: 'gemini-1.5-flash',
    metaAccessToken: 'EAABwzTestMetaPageAccessToken1234567890QWERTY',
    metaPageId: testPageId,
    metaPageName: 'Page Pilot Store Tunis'
  });
  const updateRes = await request({
    hostname: '127.0.0.1',
    port: 8080,
    path: '/api/config/keys',
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(updatePayload),
      'X-XSRF-TOKEN': csrfToken,
      'Accept': 'application/json',
      'Cookie': cookies
    }
  }, updatePayload);
  console.log('Update Keys Status:', updateRes.statusCode, updateRes.body);

  console.log('\n=== 8. GET /api/config/keys (VERIFY MASKING & SECURE STORAGE) ===');
  const getKeysUpdatedRes = await request({
    hostname: '127.0.0.1',
    port: 8080,
    path: '/api/config/keys',
    method: 'GET',
    headers: {
      'Accept': 'application/json',
      'Cookie': cookies
    }
  });
  console.log('Updated Keys Status:', getKeysUpdatedRes.statusCode, getKeysUpdatedRes.body);
  const updatedConfig = JSON.parse(getKeysUpdatedRes.body);
  if (!updatedConfig.aiKeyConfigured || !updatedConfig.aiKeyMasked.startsWith('AIzaSy')) {
    throw new Error('AI Key not properly masked or configured');
  }
  if (!updatedConfig.metaTokenConfigured || !updatedConfig.metaTokenMasked.startsWith('EAABwz')) {
    throw new Error('Meta Token not properly masked or configured');
  }
  if (updatedConfig.metaPageId !== testPageId || updatedConfig.metaPageName !== 'Page Pilot Store Tunis') {
    throw new Error('Meta Page ID or Name mismatch');
  }
  console.log('-> SUCCESS: Keys are securely stored and masked with prefix preservation!');

  console.log('\n=== 9. GET /api/config/keys (XML ACCEPTANCE) ===');
  const getKeysXmlRes = await request({
    hostname: '127.0.0.1',
    port: 8080,
    path: '/api/config/keys',
    method: 'GET',
    headers: {
      'Accept': 'application/xml',
      'Cookie': cookies
    }
  });
  console.log('XML Response Status:', getKeysXmlRes.statusCode);
  console.log('XML Body:', getKeysXmlRes.body);
  if (!getKeysXmlRes.body.includes('<aiProvider>gemini</aiProvider>') || !getKeysXmlRes.body.includes(`<metaPageId>${testPageId}</metaPageId>`)) {
    throw new Error('XML serialization failed');
  }

  console.log('\n=== 10. POST /api/config/keys/test-ai (DEMO TEST) ===');
  const testDemoPayload = JSON.stringify({ provider: 'demo' });
  const testDemoRes = await request({
    hostname: '127.0.0.1',
    port: 8080,
    path: '/api/config/keys/test-ai',
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(testDemoPayload),
      'X-XSRF-TOKEN': csrfToken,
      'Cookie': cookies
    }
  }, testDemoPayload);
  console.log('Test Demo AI Status:', testDemoRes.statusCode, testDemoRes.body);
  const demoResult = JSON.parse(testDemoRes.body);
  if (!demoResult.success) {
    throw new Error('Demo AI test failed');
  }

  console.log('\n=== 11. VERIFY AUTOMATIC META PAGE CONNECTION (GET /api/pages) ===');
  const pagesRes = await request({
    hostname: '127.0.0.1',
    port: 8080,
    path: '/api/pages',
    method: 'GET',
    headers: {
      'Accept': 'application/xml',
      'Cookie': cookies
    }
  });
  console.log('Connected Pages Status:', pagesRes.statusCode);
  console.log('Connected Pages XML:', pagesRes.body);
  if (!pagesRes.body.includes(testPageId) || !pagesRes.body.includes('Page Pilot Store Tunis')) {
    throw new Error('Facebook Page not connected in meta_pages repository');
  }

  console.log('\n===============================================================');
  console.log('=== TOUTES LES VÉRIFICATIONS (11/11) ONT RÉUSSI AVEC SUCCÈS ! ===');
  console.log('===============================================================');
}

run().catch(err => {
  console.error('\n*** TEST E2E FAILED ***\n', err);
  process.exit(1);
});
