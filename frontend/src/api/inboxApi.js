import api from './axios';

export const processMessage = async ({ messageId, body, language = 'fr' }) => {
  const xmlBody = `<?xml version="1.0" encoding="UTF-8"?>
<processMessage>
  <messageId>${messageId}</messageId>
  <body><![CDATA[${body}]]></body>
  <language>${language}</language>
</processMessage>`;
  const res = await api.post('/inbox/process', xmlBody, {
    headers: { 'Content-Type': 'application/xml', Accept: 'application/xml' },
  });
  return res.data;
};

