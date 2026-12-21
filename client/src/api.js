export const API = process.env.REACT_APP_API_URL ?? '/api';

export async function request(path, { method = 'GET', body, signal } = {}) {
  const response = await fetch(API + path, {
    method, signal, credentials: 'include',
    ...(body === undefined ? {} : {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  });
  if (response.status === 204) return null;
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(result.error || 'Request failed. Please try again.');
    error.status = response.status;
    throw error;
  }
  return result;
}
