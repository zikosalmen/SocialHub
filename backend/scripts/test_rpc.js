import axios from 'axios';

const url = process.env.SUPABASE_URL || '';
const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_Secret_KEY || '';

async function testRpc() {
  try {
    const res = await axios.post(`${url}/rest/v1/rpc/rls_auto_enable`, {}, {
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`
      }
    });
    console.log('RPC result:', res.data);
  } catch (err) {
    console.log('RPC error:', err.response?.status, err.response?.data || err.message);
  }
}

testRpc();
