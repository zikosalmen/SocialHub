import axios from 'axios';

const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_Secret_KEY || '';

async function checkManagementApi() {
  try {
    const res = await axios.get('https://api.supabase.com/v1/projects', {
      headers: { Authorization: `Bearer ${key}` }
    });
    console.log('Projects from Management API:', res.data);
  } catch (err) {
    console.log('Management API status:', err.response?.status, err.response?.data || err.message);
  }
}

checkManagementApi();
