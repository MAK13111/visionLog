import { request, API } from './api';

const originalFetch = global.fetch;
afterEach(() => {
  global.fetch = originalFetch;
});

test('request performs GET with credentials and parses JSON', async () => {
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => ({ status: 'ok' }),
  });

  const data = await request('/health');
  expect(data).toEqual({ status: 'ok' });
  expect(global.fetch).toHaveBeenCalledWith(API + '/health', {
    method: 'GET',
    signal: undefined,
    credentials: 'include',
  });
});

test('request sends JSON body on POST and returns null on 204', async () => {
  global.fetch = jest.fn().mockResolvedValue({ ok: true, status: 204 });

  const result = await request('/auth/logout', { method: 'POST', body: { a: 1 } });
  expect(result).toBeNull();
  expect(global.fetch).toHaveBeenCalledWith(API + '/auth/logout', {
    method: 'POST',
    signal: undefined,
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ a: 1 }),
  });
});

test('request throws error with server message and status, or fallback for non-JSON errors', async () => {
  global.fetch = jest.fn().mockResolvedValue({
    ok: false,
    status: 403,
    json: async () => ({ error: 'Forbidden.' }),
  });
  await expect(request('/projects')).rejects.toMatchObject({
    message: 'Forbidden.',
    status: 403,
  });

  global.fetch = jest.fn().mockResolvedValue({
    ok: false,
    status: 500,
    json: async () => { throw new Error('Invalid JSON'); },
  });
  await expect(request('/projects')).rejects.toMatchObject({
    message: 'Request failed. Please try again.',
    status: 500,
  });
});
