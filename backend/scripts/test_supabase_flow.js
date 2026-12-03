import axios from 'axios';

async function testSupabaseIntegration() {
  try {
    const loginRes = await axios.post('http://localhost:8080/api/auth/login', {
      email: 'admin@pagepilot.tn',
      password: 'Password123!'
    });
    const token = loginRes.data.accessToken;
    const authHeaders = { Authorization: `Bearer ${token}` };

    console.log('1. Testing GET /api/catalogues/supabase/config...');
    const configRes = await axios.get('http://localhost:8080/api/catalogues/supabase/config', { headers: authHeaders });
    console.log('   Config:', configRes.data);

    console.log('2. Testing POST /api/catalogues/supabase/analyze...');
    const analyzeRes = await axios.post('http://localhost:8080/api/catalogues/supabase/analyze', {}, { headers: authHeaders });
    console.log('   Analyze result: connected=', analyzeRes.data.connected, 'hasTables=', analyzeRes.data.hasTables);

    console.log('3. Testing POST /api/catalogues/import/supabase...');
    const importRes = await axios.post('http://localhost:8080/api/catalogues/import/supabase', {}, { headers: authHeaders });
    console.log('   Import result:', {
      status: importRes.data.status,
      importedRows: importRes.data.importedRows,
      firstProduct: importRes.data.products?.[0]
    });

    console.log('4. Verifying AI now uses this database...');
    // Test AI suggestion on Salmen Zekri
    const convsRes = await axios.get('http://localhost:8080/api/inbox/pages/236634633521190/conversations', { headers: authHeaders });
    const firstConv = convsRes.data[0];
    const draftRes = await axios.post(`http://localhost:8080/api/inbox/conversations/${firstConv.id}/draft-ai`, {}, { headers: authHeaders });
    console.log('   AI Draft response with new database:');
    console.log(`   "${draftRes.data.draftText}"`);

  } catch (err) {
    console.error('Test failed:', err.response?.data || err.message);
  }
}

testSupabaseIntegration();
