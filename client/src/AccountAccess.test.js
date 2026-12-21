import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import AccountAccess from './AccountAccess';

const originalFetch = global.fetch;
afterEach(() => {
  global.fetch = originalFetch;
});

test('handles login success and error state', async () => {
  const onSignIn = jest.fn();
  global.fetch = jest.fn()
    .mockResolvedValueOnce({ ok: false, status: 401, json: async () => ({ error: 'Username or password is incorrect.' }) })
    .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ role: 'customer', username: 'alice' }) });

  render(<AccountAccess onSignIn={onSignIn} />);
  fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'alice' } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'wrong-pass' } });
  fireEvent.click(screen.getByRole('button', { name: 'Log in' }));

  expect(await screen.findByRole('alert')).toHaveTextContent('Username or password is incorrect.');
  expect(onSignIn).not.toHaveBeenCalled();

  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'right-pass' } });
  fireEvent.click(screen.getByRole('button', { name: 'Log in' }));

  await waitFor(() => expect(onSignIn).toHaveBeenCalledWith({ role: 'customer', username: 'alice' }));
});

test('registers directly without email verification code', async () => {
  const onSignIn = jest.fn();
  global.fetch = jest.fn().mockResolvedValueOnce({
    ok: true, status: 200, json: async () => ({ role: 'customer', username: 'bob' }),
  });

  render(<AccountAccess initialMode="register" onSignIn={onSignIn} />);
  fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'bob@example.test' } });
  fireEvent.change(screen.getByLabelText('Mobile number'), { target: { value: '+12025550123' } });
  fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'bob' } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'bob-password' } });
  fireEvent.click(screen.getByRole('button', { name: 'Create account' }));

  await waitFor(() => expect(onSignIn).toHaveBeenCalledWith({ role: 'customer', username: 'bob' }));
  expect(screen.queryByText(/Verify your email/i)).toBeNull();
  expect(global.fetch).toHaveBeenCalledWith('/api/auth/register', expect.objectContaining({
    method: 'POST',
    body: JSON.stringify({
      email: 'bob@example.test',
      mobile: '+12025550123',
      username: 'bob',
      password: 'bob-password',
    }),
  }));
});

test('opens reset username and password form, shows errors, and submits reset', async () => {
  const onSignIn = jest.fn();
  global.fetch = jest.fn()
    .mockResolvedValueOnce({ ok: false, status: 404, json: async () => ({ error: 'No account was found for that email address.' }) })
    .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ role: 'customer', username: 'newbob' }) });

  render(<AccountAccess onSignIn={onSignIn} />);
  fireEvent.click(screen.getByRole('button', { name: 'Reset username and password' }));
  expect(screen.getByRole('heading', { name: 'Reset username and password' })).toBeInTheDocument();

  fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'bob@example.test' } });
  fireEvent.change(screen.getByLabelText('New username'), { target: { value: 'newbob' } });
  fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'new-strong-password' } });
  fireEvent.click(screen.getByRole('button', { name: 'Reset username and password' }));

  expect(await screen.findByRole('alert')).toHaveTextContent('No account was found for that email address.');

  fireEvent.click(screen.getByRole('button', { name: 'Reset username and password' }));
  await waitFor(() => expect(onSignIn).toHaveBeenCalledWith({ role: 'customer', username: 'newbob' }));

  expect(global.fetch).toHaveBeenLastCalledWith('/api/auth/reset', expect.objectContaining({
    method: 'POST',
    body: JSON.stringify({
      email: 'bob@example.test',
      username: 'newbob',
      password: 'new-strong-password',
    }),
  }));
});

test('disables submit button while request is in flight', async () => {
  let resolveRequest;
  global.fetch = jest.fn(() => new Promise(resolve => { resolveRequest = resolve; }));

  render(<AccountAccess onSignIn={jest.fn()} />);
  fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'alice' } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'secret-pass' } });
  fireEvent.click(screen.getByRole('button', { name: 'Log in' }));

  expect(screen.getByRole('button', { name: 'Please wait…' })).toBeDisabled();
  resolveRequest({ ok: false, status: 401, json: async () => ({ error: 'Bad login' }) });
  expect(await screen.findByRole('alert')).toHaveTextContent('Bad login');
  expect(screen.getByRole('button', { name: 'Log in' })).toBeEnabled();
});
