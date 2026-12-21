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

test('handles register -> email verification challenge -> verify -> reset challenge', async () => {
  const onSignIn = jest.fn();
  global.fetch = jest.fn()
    .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ challengeId: 'c'.repeat(48) }) })
    .mockResolvedValueOnce({ ok: false, status: 400, json: async () => ({ error: 'That code is invalid or expired.' }) })
    .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ role: 'customer', username: 'bob' }) });

  render(<AccountAccess initialMode="register" onSignIn={onSignIn} />);
  fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'bob@example.test' } });
  fireEvent.change(screen.getByLabelText('Mobile number'), { target: { value: '+12025550123' } });
  fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'bob' } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'bob-password' } });
  fireEvent.click(screen.getByRole('button', { name: 'Create account' }));

  expect(await screen.findByRole('heading', { name: 'Verify your email' })).toBeInTheDocument();
  expect(screen.getByText('bob@example.test')).toBeInTheDocument();

  const codeInput = screen.getByLabelText('Verification code');
  expect(codeInput).toHaveAttribute('pattern', '[0-9]{6}');
  fireEvent.change(codeInput, { target: { value: '123456' } });
  fireEvent.click(screen.getByRole('button', { name: 'Verify email' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('That code is invalid or expired.');

  fireEvent.click(screen.getByRole('button', { name: 'Verify email' }));
  await waitFor(() => expect(onSignIn).toHaveBeenCalledWith({ role: 'customer', username: 'bob' }));

  expect(global.fetch).toHaveBeenLastCalledWith('/api/auth/verify', expect.objectContaining({
    method: 'POST',
    body: JSON.stringify({ code: '123456', challengeId: 'c'.repeat(48) }),
  }));
});

test('supports initial password setup and requesting a new code', async () => {
  const onSignIn = jest.fn();
  global.fetch = jest.fn().mockResolvedValueOnce({
    ok: true, status: 200, json: async () => ({ challengeId: 'd'.repeat(48) }),
  });

  render(<AccountAccess onSignIn={onSignIn} />);
  fireEvent.click(screen.getByRole('button', { name: 'Set up a password for an existing profile' }));
  expect(screen.getByRole('heading', { name: 'Set up a password' })).toBeInTheDocument();
  expect(screen.queryByLabelText('Password')).toBeNull();

  fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'preset@example.test' } });
  fireEvent.click(screen.getByRole('button', { name: 'Send verification code' }));

  expect(await screen.findByRole('heading', { name: 'Verify your email' })).toBeInTheDocument();
  expect(screen.getByLabelText('Password')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Verify and set password' })).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Request a new code' }));
  expect(screen.getByRole('heading', { name: 'Set up a password' })).toBeInTheDocument();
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
