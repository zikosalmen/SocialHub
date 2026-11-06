import api from './axios';

export const getProfile = async () => {
  const res = await api.get('/profile', {
    headers: { Accept: 'application/xml' },
  });
  return res.data;
};

export const updateProfile = async ({ displayName, defaultLanguage }) => {
  const xmlBody = `<?xml version="1.0" encoding="UTF-8"?>
<profileUpdate>
  <displayName><![CDATA[${displayName}]]></displayName>
  <defaultLanguage>${defaultLanguage}</defaultLanguage>
</profileUpdate>`;
  const res = await api.put('/profile', xmlBody, {
    headers: { 'Content-Type': 'application/xml', Accept: 'application/xml' },
  });
  return res.data;
};

