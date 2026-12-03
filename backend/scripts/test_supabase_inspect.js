import axios from 'axios';

const url = process.env.SUPABASE_URL || '';
const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_Secret_KEY || '';

async function testSupabase() {
  try {
    const res = await axios.get(`${url}/rest/v1/`, {
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`
      },
      timeout: 10000
    });
    console.log('Keys in res.data:', Object.keys(res.data));
    console.log('paths:', Object.keys(res.data.paths || {}));
    console.log('info:', res.data.info);
    console.log('definitions:', res.data.definitions);
  } catch (err) {
    console.error('Supabase error:', err.response?.data || err.message);
  }
}

testSupabase();
