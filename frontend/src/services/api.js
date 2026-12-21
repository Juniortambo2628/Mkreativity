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

const withToken = (config) => {
  const token = localStorage.getItem('auth_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  const slug = currentWorkspace();
  if (slug && window.location.pathname.startsWith('/dashboard') && !config.headers['X-Workspace']) {
    config.headers['X-Workspace'] = slug;
  }
  return config;
};
api.interceptors.request.use(withToken);

api.interceptors.response.use(
  (response) => {
    const payload = response.data;
    if (payload && typeof payload === 'object' && 'success' in payload && 'data' in payload) {
      response.data = payload.data;
      response.message = payload.message; // the server's words for what happened ("Achieng O. is chosen.")
    }
    return response;
  },
  (error) => {
    if (error.response?.status === 403 && error.response.data?.reason === 'role') {
      toast.error(error.response.data.message || 'You don’t have permission to do that.', { id: 'role-denied' });
    }
    // A plan's limit or a feature its plan doesn't include (once plans are on): say so wherever it happened.
    if (error.response?.status === 422 && ['plan_limit', 'plan_feature'].includes(error.response.data?.reason)) {
      toast.error(error.response.data.message, { id: 'plan' });
    }
    if (error.response?.status === 401) {
      localStorage.removeItem('auth_token');
      if (window.location.pathname.startsWith('/dashboard')) window.location.assign('/sign-in');
    }
    return Promise.reject(error);
  },
);

export default api;

/**
 * The same client without the unwrapping, for the kit's admin pages that read
 * the whole { success, message, data } answer (AdminPrivacy).
 */
export const rawApi = axios.create({ baseURL: api.defaults.baseURL, headers: api.defaults.headers });
rawApi.interceptors.request.use(withToken);

/** A full address on the API, for an <img> that needs no sign-in (a job link's mood board). */
export const apiUrl = (path) => `${api.defaults.baseURL}${path}`;
