import api from './axios';

export const getCommentPages = () => api.get('/comments/pages').then(r => r.data);
export const setCommentAutoReply = (pageId, enabled) => api.put(`/comments/pages/${pageId}/auto-reply`, { enabled }).then(r => r.data);
export const updateCommentPagePrompt = (pageId, prompt) => api.put(`/comments/pages/${pageId}/prompt`, { prompt }).then(r => r.data);
export const testCommentPagePrompt = (pageId, testComment, prompt, options = {}) => api.post(`/comments/pages/${pageId}/test-prompt`, { testComment, prompt, ...options }).then(r => r.data);
export const getPageComments = (pageId) => api.get(`/comments/pages/${pageId}/comments`).then(r => r.data);
export const replyToComment = (commentId, text) => api.post(`/comments/${commentId}/reply`, { text }).then(r => r.data);
export const getAiCommentDraft = (commentId) => api.post(`/comments/${commentId}/draft-ai`).then(r => r.data);
export const replyCommentWithAi = (commentId) => api.post(`/comments/${commentId}/reply-ai`).then(r => r.data);
export const replyAllComments = (pageId) => api.post(`/comments/pages/${pageId}/reply-all`).then(r => r.data);
export const simulateComment = (pageId, data) => api.post(`/comments/pages/${pageId}/simulate`, data).then(r => r.data);
