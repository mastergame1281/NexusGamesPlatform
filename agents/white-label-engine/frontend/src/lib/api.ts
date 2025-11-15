import axios from 'axios';

const api = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000/api/v1',
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor
api.interceptors.request.use(
  (config) => {
    // Add API key if available
    const apiKey = localStorage.getItem('apiKey');
    if (apiKey) {
      config.headers['X-API-Key'] = apiKey;
    }

    // Add auth token if available
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      // Handle unauthorized
      localStorage.removeItem('token');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

export default api;

// Tenant API
export const tenantApi = {
  getAll: (params?: any) => api.get('/tenants', { params }),
  getOne: (id: string) => api.get(`/tenants/${id}`),
  getBySlug: (slug: string) => api.get(`/tenants/slug/${slug}`),
  create: (data: any) => api.post('/tenants', data),
  update: (id: string, data: any) => api.put(`/tenants/${id}`, data),
  activate: (id: string) => api.post(`/tenants/${id}/activate`),
  suspend: (id: string, reason?: string) => api.post(`/tenants/${id}/suspend`, { reason }),
  delete: (id: string) => api.delete(`/tenants/${id}`),
};

// Theme API
export const themeApi = {
  get: (tenantId: string) => api.get(`/tenants/${tenantId}/theme`),
  update: (tenantId: string, data: any) => api.put(`/tenants/${tenantId}/theme`, data),
  getCssVariables: (tenantId: string) => api.get(`/tenants/${tenantId}/theme/css`),
};

// Asset API
export const assetApi = {
  getAll: (tenantId: string, type?: string) =>
    api.get(`/tenants/${tenantId}/assets`, { params: { type } }),
  upload: (tenantId: string, file: File, type: string, key?: string) => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('type', type);
    if (key) formData.append('key', key);

    return api.post(`/tenants/${tenantId}/assets`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
  delete: (id: string) => api.delete(`/assets/${id}`),
};

// API Key API
export const apiKeyApi = {
  getAll: (tenantId: string) => api.get(`/api-keys/tenant/${tenantId}`),
  getOne: (id: string) => api.get(`/api-keys/${id}`),
  create: (data: any) => api.post('/api-keys', data),
  revoke: (id: string) => api.post(`/api-keys/${id}/revoke`),
  suspend: (id: string) => api.post(`/api-keys/${id}/suspend`),
  activate: (id: string) => api.post(`/api-keys/${id}/activate`),
  getUsage: (id: string, startDate?: string, endDate?: string) =>
    api.get(`/api-keys/${id}/usage`, { params: { startDate, endDate } }),
};
