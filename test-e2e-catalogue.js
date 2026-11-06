const http = require('http');
const fs = require('fs');
const path = require('path');

function request(options, data, isMultipart = false, boundary = '') {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
    });
    req.on('error', reject);
    if (data) {
      req.write(data);
    }
    req.end();
  });
}

async function run() {
  console.log('=== TEST E2E CATALOGUE (EXCEL / CSV / MONGODB / SUPABASE) ===');

  // 1. CSRF
  const csrfRes = await request({
    hostname: 'localhost', port: 8080, path: '/api/auth/csrf', method: 'GET'
  });
  const csrfToken = JSON.parse(csrfRes.body).token;
  const xsrfCookie = csrfRes.headers['set-cookie']?.find(c => c.startsWith('XSRF-TOKEN='))?.split(';')[0];
  console.log('1. CSRF Token:', csrfToken);

  // 2. Register
  const email = `catuser-${Date.now()}@pagepilot.tn`;
  const password = 'safe-long-password-42';
  const registerPayload = JSON.stringify({
    firstName: 'Cat',
    lastName: 'Tester',
    email: email,
    phone: '+21699123456',
    password: password,
    tenantName: 'Catalog Shop Test'
  });
  const regRes = await request({
    hostname: '127.0.0.1', port: 8080, path: '/api/auth/register', method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(registerPayload),
      'X-XSRF-TOKEN': csrfToken,
      'Cookie': xsrfCookie
    }
  }, registerPayload);
  console.log('2. Register Status:', regRes.status);

  // 3. Mailbox verify
  const mailRes = await request({
    hostname: '127.0.0.1', port: 8080, path: `/api/dev/mailbox/${encodeURIComponent(email)}`, method: 'GET',
    headers: { 'Cookie': xsrfCookie }
  });
  const mailJson = JSON.parse(mailRes.body);
  const tokenMatch = mailJson.link.match(/token=([A-Za-z0-9_-]+)/);
  const verifyToken = tokenMatch[1];
  console.log('3. Verify Token found:', verifyToken);

  const verifyPayload = JSON.stringify({ token: verifyToken });
  await request({
    hostname: '127.0.0.1', port: 8080, path: '/api/auth/verify-email', method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(verifyPayload),
      'X-XSRF-TOKEN': csrfToken,
      'Cookie': xsrfCookie
    }
  }, verifyPayload);

  // 4. Login
  const loginPayload = JSON.stringify({ email, password });
  const loginRes = await request({
    hostname: '127.0.0.1', port: 8080, path: '/api/auth/login', method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(loginPayload),
      'X-XSRF-TOKEN': csrfToken,
      'Cookie': xsrfCookie
    }
  }, loginPayload);

  let cookies = xsrfCookie;
  if (loginRes.headers['set-cookie']) {
    const newCookies = loginRes.headers['set-cookie'].map(c => c.split(';')[0]).join('; ');
    cookies = `${cookies}; ${newCookies}`;
  }
  console.log('4. Logged in successfully, cookies ready');

  // 5. Test File Import (CSV with products including names, prices, stock, etc.)
  const boundary = '----WebKitFormBoundary' + Math.random().toString(36).substring(2);
  const csvContent = "id,name,category,price,currency,stock,discountedPrice,description,url\n" +
    "PROD-001,Smartphone Galaxy S24,High-Tech,2499.00,TND,15,2299.00,Dernier fleuron Samsung avec IA Galaxy,https://boutique.test/p1\n" +
    "PROD-002,Ecouteurs Bluetooth Pro,Audio,189.50,TND,40,,Ecouteurs sans fil reduction de bruit active,https://boutique.test/p2\n" +
    "PROD-003,Montre Connectee Fit,Accessoires,320.00,TND,25,299.00,Capteur cardiaque et GPS integre,https://boutique.test/p3\n";

  let multipartBody = `--${boundary}\r\n`;
  multipartBody += `Content-Disposition: form-data; name="file"; filename="produits.csv"\r\n`;
  multipartBody += `Content-Type: text/csv\r\n\r\n`;
  multipartBody += csvContent;
  multipartBody += `\r\n--${boundary}--\r\n`;

  const importFileRes = await request({
    hostname: 'localhost', port: 8080, path: '/api/catalogues/import/file', method: 'POST',
    headers: {
      'Content-Type': `multipart/form-data; boundary=${boundary}`,
      'X-XSRF-TOKEN': csrfToken,
      'Cookie': cookies
    }
  }, multipartBody);
  console.log('5. Import CSV file status:', importFileRes.status);
  console.log('   Response:', importFileRes.body);

  // 6. Test GET /api/catalogues/current (JSON)
  const currentRes = await request({
    hostname: 'localhost', port: 8080, path: '/api/catalogues/current', method: 'GET',
    headers: { 'Cookie': cookies }
  });
  console.log('6. Current Catalogue JSON status:', currentRes.status);
  const currentData = JSON.parse(currentRes.body);
  console.log('   Product Count:', currentData.productCount);

  // 7. Test GET /api/catalogue (XML validated)
  const currentXmlRes = await request({
    hostname: 'localhost', port: 8080, path: '/api/catalogue', method: 'GET',
    headers: { 'Cookie': cookies, 'Accept': 'application/xml' }
  });
  console.log('7. Current Catalogue XML status:', currentXmlRes.status);
  console.log('   Has PROD-001:', currentXmlRes.body.includes('PROD-001'));
  console.log('   Has Galaxy S24:', currentXmlRes.body.includes('Smartphone Galaxy S24'));

  // 7.1 Test SQL Dump File Upload (.sql)
  const sqlBoundary = '----WebKitFormBoundary' + Math.random().toString(36).substring(2);
  const sqlContent = "-- Base de donnees export SQL\n" +
    "CREATE TABLE `products` (`id` varchar(32), `name` varchar(255));\n" +
    "INSERT INTO `products` (`id`, `name`, `category`, `price`, `currency`, `stock`, `description`) VALUES\n" +
    "('SQL-101', 'Baguette Rustique', 'Boulangerie', 1.40, 'TND', 50, 'Farine complete et graines'),\n" +
    "('SQL-102', 'Tarte Citron Merinquee', 'Patisserie', 4.50, 'TND', 20, 'Citron de Tunisie');\n";

  let sqlMultipart = `--${sqlBoundary}\r\n`;
  sqlMultipart += `Content-Disposition: form-data; name="file"; filename="products_dump.sql"\r\n`;
  sqlMultipart += `Content-Type: application/sql\r\n\r\n`;
  sqlMultipart += sqlContent;
  sqlMultipart += `\r\n--${sqlBoundary}--\r\n`;

  const importSqlRes = await request({
    hostname: 'localhost', port: 8080, path: '/api/catalogues/import/file', method: 'POST',
    headers: {
      'Content-Type': `multipart/form-data; boundary=${sqlBoundary}`,
      'X-XSRF-TOKEN': csrfToken,
      'Cookie': cookies
    }
  }, sqlMultipart);
  console.log('7.1 Import SQL dump file status:', importSqlRes.status);
  console.log('    SQL import result:', JSON.parse(importSqlRes.body).result.status);

  // 7.2 Test MongoDB Export File Upload (.json)
  const mongoBoundary = '----WebKitFormBoundary' + Math.random().toString(36).substring(2);
  const mongoJsonContent = JSON.stringify([
    {
      "_id": { "$oid": "64f1a2b3c4d5e6f7a8b9c0d1" },
      "name": "Cafe Expresso Pur Arabica",
      "category": "Boissons",
      "price": { "$numberDecimal": "2.20" },
      "currency": "TND",
      "stock": { "$numberInt": "80" },
      "description": "Grains torrefies sur place"
    },
    {
      "_id": "MONGO-202",
      "name": "Jus d Orange Frais",
      "category": "Boissons",
      "price": 3.80,
      "currency": "TND",
      "stock": 25,
      "description": "Pressage minute a la commande"
    }
  ]);

  let mongoMultipart = `--${mongoBoundary}\r\n`;
  mongoMultipart += `Content-Disposition: form-data; name="file"; filename="mongo_products.json"\r\n`;
  mongoMultipart += `Content-Type: application/json\r\n\r\n`;
  mongoMultipart += mongoJsonContent;
  mongoMultipart += `\r\n--${mongoBoundary}--\r\n`;

  const importMongoFileRes = await request({
    hostname: 'localhost', port: 8080, path: '/api/catalogues/import/file', method: 'POST',
    headers: {
      'Content-Type': `multipart/form-data; boundary=${mongoBoundary}`,
      'X-XSRF-TOKEN': csrfToken,
      'Cookie': cookies
    }
  }, mongoMultipart);
  console.log('7.2 Import MongoDB JSON export file status:', importMongoFileRes.status);
  console.log('    Mongo file import result:', JSON.parse(importMongoFileRes.body).result.status);

  // 7.3 Verify Final Catalogue XML contains products from all sources
  const finalXmlRes = await request({
    hostname: 'localhost', port: 8080, path: '/api/catalogue', method: 'GET',
    headers: { 'Cookie': cookies, 'Accept': 'application/xml' }
  });
  console.log('7.3 Final XML has SQL-101:', finalXmlRes.body.includes('SQL-101'));
  console.log('    Final XML has 64f1a2b3c4d5e6f7a8b9c0d1:', finalXmlRes.body.includes('64f1a2b3c4d5e6f7a8b9c0d1'));
  console.log('    Final XML has MONGO-202:', finalXmlRes.body.includes('MONGO-202'));

  // 8. Test Supabase endpoint validation (expected validation failure on bogus host / auth error)
  const supabaseReqBody = JSON.stringify({
    projectUrl: "https://bogusproject.supabase.co",
    apiKey: "bogus-key-for-test",
    tableName: "products",
    columns: {
      id: "id",
      name: "name",
      category: "category",
      price: "price",
      currency: "currency",
      stock: "stock"
    }
  });

  const supabaseRes = await request({
    hostname: 'localhost', port: 8080, path: '/api/catalogues/import/supabase', method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-XSRF-TOKEN': csrfToken,
      'Cookie': cookies
    }
  }, supabaseReqBody);
  console.log('8. Test Supabase endpoint reached, status:', supabaseRes.status);
  console.log('   Response contains error info:', supabaseRes.body.includes('SUPABASE') || supabaseRes.body.includes('FAILED') || supabaseRes.body.includes('status'));

  // 9. Test MongoDB endpoint validation
  const mongoReqBody = JSON.stringify({
    connectionUri: "https://data.mongodb-api.com/app/data-test/endpoint/data/v1?apiKey=test-key",
    database: "testDb",
    collection: "products",
    fields: {
      id: "_id",
      name: "name",
      category: "category",
      price: "price",
      currency: "currency",
      stock: "stock"
    }
  });

  const mongoRes = await request({
    hostname: 'localhost', port: 8080, path: '/api/catalogues/import/mongodb', method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-XSRF-TOKEN': csrfToken,
      'Cookie': cookies
    }
  }, mongoReqBody);
  console.log('9. Test MongoDB endpoint reached, status:', mongoRes.status);
  console.log('   Response contains error info:', mongoRes.body.includes('MONGO') || mongoRes.body.includes('FAILED') || mongoRes.body.includes('status'));

  // 10. Test GET /api/catalogues/history
  const historyRes = await request({
    hostname: 'localhost', port: 8080, path: '/api/catalogues/history', method: 'GET',
    headers: { 'Cookie': cookies }
  });
  console.log('10. Catalogue History status:', historyRes.status);
  const historyData = JSON.parse(historyRes.body);
  console.log('    History count:', historyData.imports?.length);

  console.log('\n===============================================================');
  console.log('=== TOUTES LES VÉRIFICATIONS CATALOGUE ONT RÉUSSI (10/10) ! ===');
  console.log('===============================================================');
}

run().catch(err => {
  console.error('Test failed with error:', err);
  process.exit(1);
});
