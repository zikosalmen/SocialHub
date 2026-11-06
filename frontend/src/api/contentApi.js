import api from './axios';

export const generatePost = async ({ objective, language = 'fr', variants = 3 }) => {
  const xmlBody = `<?xml version="1.0" encoding="UTF-8"?>
<generatePostRequest>
  <objective><![CDATA[${objective}]]></objective>
  <language>${language}</language>
  <variants>${variants}</variants>
</generatePostRequest>`;
  const res = await api.post('/content/generate-post', xmlBody, {
    headers: { 'Content-Type': 'application/xml', Accept: 'application/xml' },
  });
  return res.data;
};

