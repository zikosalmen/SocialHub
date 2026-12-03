import axios from 'axios';

const url = process.env.SUPABASE_URL || '';
const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_Secret_KEY || '';

async function testPostgrest() {
  try {
    // Check schemas or functions
    const res = await axios.get(`${url}/rest/v1/`, {
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        'Accept-Profile': 'public'
      }
    });
    console.log('Paths in OpenAPI:');
    console.log(res.data.paths);
  } catch (err) {
    console.error('Error:', err.response?.data || err.message);
  }
}

testPostgrest();
