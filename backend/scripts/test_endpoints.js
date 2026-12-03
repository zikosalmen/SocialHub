import axios from 'axios';

const url = process.env.SUPABASE_URL || '';
const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_Secret_KEY || '';

async function testEndpoints() {
  const endpoints = [
    '/pg/query',
    '/database/query',
    '/rest/v1/rpc',
    '/rest/v1/products',
    '/rest/v1/produits',
    '/rest/v1/services',
    '/rest/v1/items',
    '/rest/v1/offers',
    '/rest/v1/jobs',
  ];

  for (const ep of endpoints) {
    try {
      const res = await axios.get(`${url}${ep}`, {
        headers: { apikey: key, Authorization: `Bearer ${key}` }
      });
      console.log(`GET ${ep} SUCCESS:`, res.status, res.data);
    } catch (e) {
      if (e.response?.status !== 404) {
        console.log(`GET ${ep} returned ${e.response?.status}:`, e.response?.data?.message || e.message);
      }
    }
  }
}

testEndpoints();
