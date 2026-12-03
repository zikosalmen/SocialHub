import axios from 'axios';

const url = process.env.SUPABASE_URL || '';
const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_Secret_KEY || '';

const commonTables = [
  'products', 'produits', 'articles', 'items', 'catalog', 'catalogue',
  'services', 'jobs', 'opportunites', 'posts', 'publications', 'offres',
  'courses', 'etudes', 'formation', 'foras'
];

async function checkCommonTables() {
  for (const t of commonTables) {
    try {
      const res = await axios.get(`${url}/rest/v1/${t}`, {
        headers: {
          apikey: key,
          Authorization: `Bearer ${key}`
        },
        params: { limit: 5 }
      });
      console.log(`FOUND TABLE: ${t} ! Rows: ${res.data.length}`);
      console.log(res.data);
    } catch (err) {
      if (err.response?.status !== 404) {
        console.log(`Table ${t} status ${err.response?.status}:`, err.response?.data);
      }
    }
  }
}

checkCommonTables();
