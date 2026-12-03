import api from './axios';

export const getAutopostPages = () => api.get('/autoposts/pages').then(r => r.data);
export const getPageSchedule = (pageId) => api.get(`/autoposts/pages/${pageId}/schedule`).then(r => r.data);
export const updatePageSchedule = (pageId, data) => api.put(`/autoposts/pages/${pageId}/schedule`, data).then(r => r.data);
export const getPostHistory = (pageId) => api.get(`/autoposts/pages/${pageId}/history`).then(r => r.data);
export const generatePreview = (pageId, payload = {}) => {
  const body = typeof payload === 'string' ? { customPrompt: payload } : payload;
  return api.post(`/autoposts/pages/${pageId}/generate-preview`, body).then(r => r.data);
};
export const testAutopostPrompt = (pageId, testTopic, prompt, options = {}) => api.post(`/autoposts/pages/${pageId}/test-prompt`, { testTopic, prompt, ...options }).then(r => r.data);
export const publishNow = (pageId, payload) => {
  const body = typeof payload === 'string' || payload == null ? { content: payload } : payload;
  return api.post(`/autoposts/pages/${pageId}/publish-now`, body).then(r => r.data);
};
