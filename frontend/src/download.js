import api from './services/api';

/**
 * Downloads a file that needs your sign-in (a proof file, a calendar, a
 * statement): fetched with your token, then saved under its own name.
 */
export async function download(path, name) {
  const res = await api.get(path, { responseType: 'blob' });
  const url = URL.createObjectURL(res.data);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
