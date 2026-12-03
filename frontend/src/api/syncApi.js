import api from './axios';

export const syncAll = (pageId) => api.post('/sync/all', { pageId }).then(r => r.data);
export const syncMessages = (pageId) => api.post('/sync/messages', { pageId }).then(r => r.data);
export const syncComments = (pageId) => api.post('/sync/comments', { pageId }).then(r => r.data);
export const getSyncStatus = () => api.get('/sync/status').then(r => r.data);
export const connectFacebookToken = (pageAccessToken, pageId) => api.post('/sync/connect-token', { pageAccessToken, pageId }).then(r => r.data);
