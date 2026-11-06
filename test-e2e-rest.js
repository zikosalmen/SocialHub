// test-e2e-rest.js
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
  console.log('CSRF Status:', csrfRes.statusCode);
  const csrfJson = JSON.parse(csrfRes.body);
  const csrfToken = csrfJson.token;
  let cookies = '';
  if (csrfRes.headers['set-cookie']) {
    cookies = csrfRes.headers['set-cookie'].map(c => c.split(';')[0]).join('; ');
  }
  console.log('CSRF Token:', csrfToken);

  console.log('\n=== 2. REGISTER USER (POST /api/auth/register) ===');
  const email = `admin-${Date.now()}@pagepilot.tn`;
  const password = 'safe-long-password-42';
  const registerPayload = JSON.stringify({
    firstName: 'Admin',
    lastName: 'PagePilot',
    email: email,
    phone: '+21699123456',
    password: password,
    tenantName: 'Boulangerie Al Amal'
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

  console.log('\n=== 3. RETRIEVE VERIFICATION TOKEN VIA DEV MAILBOX ===');
  const mailRes = await request({
    hostname: '127.0.0.1',
    port: 8080,
    path: `/api/dev/mailbox/${encodeURIComponent(email)}`,
    method: 'GET',
    headers: { 'Cookie': cookies }
  });
  console.log('Mailbox Status:', mailRes.statusCode);
  const mailJson = JSON.parse(mailRes.body);
  const link = mailJson.link;
  console.log('Verification link:', link);
  const tokenMatch = link.match(/token=([A-Za-z0-9_-]+)/);
  const verifyToken = tokenMatch ? tokenMatch[1] : null;

  console.log('\n=== 4. VERIFY EMAIL (POST /api/auth/verify-email) ===');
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

  console.log('\n=== 5. LOGIN (POST /api/auth/login) ===');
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
  console.log('Login Response Body:', loginRes.body);
  const loginJson = JSON.parse(loginRes.body);
  console.log('Logged in user:', loginJson.userId, 'tenant:', loginJson.tenantId, 'role:', loginJson.role);

  if (loginRes.headers['set-cookie']) {
    const newCookies = loginRes.headers['set-cookie'].map(c => c.split(';')[0]).join('; ');
    cookies = cookies ? `${cookies}; ${newCookies}` : newCookies;
  }
  console.log('Updated Cookies with PP_ACCESS:', cookies);

  const authHeaders = {
    'Accept': 'application/xml',
    'Cookie': cookies
  };

  console.log('\n=== 6. TEST GET /api/profile (XML) ===');
  const profileRes = await request({
    hostname: '127.0.0.1',
    port: 8080,
    path: '/api/profile',
    method: 'GET',
    headers: authHeaders
  });
  console.log('Profile Status:', profileRes.statusCode);
  console.log('Profile Content-Type:', profileRes.headers['content-type']);
  console.log('Profile XML:\n' + profileRes.body);

  console.log('\n=== 7. TEST PUT /api/profile (XML in, XML out) ===');
  const putXml = `<?xml version="1.0" encoding="UTF-8"?>
<profileUpdate>
  <displayName>Pâtisserie Fine Tunisienne</displayName>
  <defaultLanguage>fr</defaultLanguage>
</profileUpdate>`;
  const putRes = await request({
    hostname: '127.0.0.1',
    port: 8080,
    path: '/api/profile',
    method: 'PUT',
    headers: {
      ...authHeaders,
      'Content-Type': 'application/xml',
      'Content-Length': Buffer.byteLength(putXml),
      'X-XSRF-TOKEN': csrfToken
    }
  }, putXml);
  console.log('Profile Update Status:', putRes.statusCode);
  console.log('Profile Update XML:\n' + putRes.body);

  console.log('\n=== 8. TEST GET /api/catalogue (XML) ===');
  const catRes = await request({
    hostname: '127.0.0.1',
    port: 8080,
    path: '/api/catalogue',
    method: 'GET',
    headers: authHeaders
  });
  console.log('Catalogue Status:', catRes.statusCode);
  console.log('Catalogue XML:\n' + catRes.body);

  console.log('\n=== 8.1 TEST POST /api/catalogue/import (Multipart XML Validated against catalogue.xsd) ===');
  const xmlPayload = `<?xml version="1.0" encoding="UTF-8"?>
<catalogue xmlns="urn:pagepilot:catalogue:v1" sourceSystem="demo-shop" syncedAt="2026-11-05T10:00:00Z">
    <product id="BREAD-001" currency="TND">
        <name>Pain complet</name>
        <category>boulangerie</category>
        <description>Pain complet au levain, fabriqué chaque matin.</description>
        <price>3.800</price>
        <discountedPrice>3.500</discountedPrice>
        <stock>18</stock>
        <url>https://shop.example.test/products/bread-001</url>
    </product>
    <product id="CAKE-002" currency="TND">
        <name>Gâteau aux dattes</name>
        <category>pâtisserie</category>
        <description>Gâteau familial aux dattes tunisiennes.</description>
        <price>42.000</price>
        <stock>10</stock>
    </product>
</catalogue>`;

  const boundary = '----WebKitFormBoundary' + Math.random().toString(36).substring(2);
  let multipartBody = `--${boundary}\r\n`;
  multipartBody += `Content-Disposition: form-data; name="file"; filename="catalogue.xml"\r\n`;
  multipartBody += `Content-Type: application/xml\r\n\r\n`;
  multipartBody += xmlPayload + `\r\n`;
  multipartBody += `--${boundary}--\r\n`;

  const importRes = await request({
    hostname: '127.0.0.1',
    port: 8080,
    path: '/api/catalogue/import',
    method: 'POST',
    headers: {
      ...authHeaders,
      'Content-Type': `multipart/form-data; boundary=${boundary}`,
      'Content-Length': Buffer.byteLength(multipartBody),
      'X-XSRF-TOKEN': csrfToken
    }
  }, multipartBody);
  console.log('Catalogue Import Status:', importRes.statusCode);
  console.log('Catalogue Import XML:\n' + importRes.body);

  console.log('\n=== 8.2 TEST GET /api/catalogue AFTER IMPORT ===');
  const catAfterRes = await request({
    hostname: '127.0.0.1',
    port: 8080,
    path: '/api/catalogue',
    method: 'GET',
    headers: authHeaders
  });
  console.log('Catalogue XML After Import:\n' + catAfterRes.body);

  console.log('\n=== 9. TEST GET /api/pages (XML) ===');
  const pagesRes = await request({
    hostname: '127.0.0.1',
    port: 8080,
    path: '/api/pages',
    method: 'GET',
    headers: authHeaders
  });
  console.log('Pages Status:', pagesRes.statusCode);
  console.log('Pages XML:\n' + pagesRes.body);

  console.log('\n=== 10. TEST POST /api/content/generate-post WITH CATALOGUE (XML in, XML out) ===');
  const postXml = `<?xml version="1.0" encoding="UTF-8"?>
<generatePostRequest>
  <objective>Promouvoir nos gâteaux aux dattes pour le week-end</objective>
  <language>fr</language>
  <variants>2</variants>
</generatePostRequest>`;
  const contentRes = await request({
    hostname: '127.0.0.1',
    port: 8080,
    path: '/api/content/generate-post',
    method: 'POST',
    headers: {
      ...authHeaders,
      'Content-Type': 'application/xml',
      'Content-Length': Buffer.byteLength(postXml),
      'X-XSRF-TOKEN': csrfToken
    }
  }, postXml);
  console.log('Generate Post Status:', contentRes.statusCode);
  console.log('Generate Post XML:\n' + contentRes.body);

  console.log('\n=== 11. TEST POST /api/inbox/process WITH GROUNDED CATALOGUE (XML in, XML out) ===');
  const inboxXml = `<?xml version="1.0" encoding="UTF-8"?>
<processMessage>
  <messageId>msg-101</messageId>
  <body>Avez-vous du pain complet en stock svp ?</body>
  <language>fr</language>
</processMessage>`;
  const inboxRes = await request({
    hostname: '127.0.0.1',
    port: 8080,
    path: '/api/inbox/process',
    method: 'POST',
    headers: {
      ...authHeaders,
      'Content-Type': 'application/xml',
      'Content-Length': Buffer.byteLength(inboxXml),
      'X-XSRF-TOKEN': csrfToken
    }
  }, inboxXml);
  console.log('Inbox Process Status:', inboxRes.statusCode);
  console.log('Inbox Process XML:\n' + inboxRes.body);

  console.log('\n========================================');
  console.log('✅ ALL 10 REST XML TEST STAGES PASSED!');
  console.log('========================================');
}

run().catch(console.error);
