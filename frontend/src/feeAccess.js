import { useQuery } from '@tanstack/react-query';
import api from './services/api';

/**
 * Whether you may see the job's fees: owners and editors always; viewers once
 * an owner allows it. { can_see, status: null|pending|approved|declined, requests }
 */
export function useFeeAccess() {
  return useQuery({ queryKey: ['fee-access'], queryFn: () => api.get('/fee-access').then((res) => res.data) });
}
