import axios from 'axios';
import { toast } from 'react-hot-toast';
import { currentWorkspace } from '../workspace';

/**
 * The API client: sends your token, and inside the dashboard the job
 * you're working on (X-Workspace); answers are unwrapped from the kit's
 * { success, message, data } to their data.
 */
const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('auth_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  const slug = currentWorkspace();
  if (slug && window.location.pathname.startsWith('/dashboard') && !config.headers['X-Workspace']) {
    config.headers['X-Workspace'] = slug;
  }
  return config;
});

api.interceptors.response.use(
  (response) => {
    const payload = response.data;
    if (payload && typeof payload === 'object' && 'success' in payload && 'data' in payload) response.data = payload.data;
    return response;
  },
  (error) => {
    if (error.response?.status === 403 && error.response.data?.reason === 'role') {
      toast.error(error.response.data.message || 'You don’t have permission to do that.', { id: 'role-denied' });
    }
    if (error.response?.status === 401) {
      localStorage.removeItem('auth_token');
      if (window.location.pathname.startsWith('/dashboard')) window.location.assign('/sign-in');
    }
    return Promise.reject(error);
  },
);

export default api;
