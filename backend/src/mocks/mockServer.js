import express from 'express';
import mockMeta from './mockMeta.js';

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(mockMeta);

const PORT = 8090;
app.listen(PORT, '127.0.0.1', () => {
  console.log(`\n🎭 Mock Meta Server running on http://localhost:${PORT}`);
  console.log(`   Demo page ID  : page-demo-001`);
  console.log(`   Health check  : http://localhost:${PORT}/__mock__/health\n`);
});
