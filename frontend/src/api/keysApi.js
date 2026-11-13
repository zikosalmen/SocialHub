import api from './axios';

export const keysApi = {
  // Récupérer la configuration actuelle des clés (masquées pour la sécurité)
  getConfig: async () => {
    const res = await api.get('/config/keys');
    return res.data;
  },

  // Mettre à jour les clés API et paramètres
  updateConfig: async (payload) => {
    const res = await api.put('/config/keys', payload);
    return res.data;
  },

  // Tester la connexion à l'API IA (Google Gemini ou OpenAI)
  testAi: async (payload) => {
    const res = await api.post('/config/keys/test-ai', payload);
    return res.data;
  },

  // Tester le jeton d'accès Meta Graph API Facebook
  testMeta: async (payload) => {
    const res = await api.post('/config/keys/test-meta', payload);
    return res.data;
  },

  // Récupérer dynamiquement la liste des modèles disponibles depuis l'API du fournisseur
  fetchModels: async (provider, apiKey) => {
    const params = { provider };
    if (apiKey && !apiKey.startsWith('***') && !apiKey.includes('...')) {
      params.apiKey = apiKey;
    }
    const res = await api.get('/config/keys/models', { params });
    return res.data;
  },
};
