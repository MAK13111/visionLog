import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import AdminAccess, { AdminHeader } from './AdminAccess';

const originalFetch = global.fetch;
afterEach(() => {
  global.fetch = originalFetch;
});

test('AdminHeader shows Sign out only when onSignOut is provided', () => {
  const { rerender } = render(<AdminHeader themeControl={<button type="button">Theme</button>} />);
  expect(screen.queryByRole('button', { name: 'Sign out' })).toBeNull();

  const onSignOut = jest.fn();
  rerender(<AdminHeader themeControl={<button type="button">Theme</button>} onSignOut={onSignOut} />);
  fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
  expect(onSignOut).toHaveBeenCalledTimes(1);
});

test('AdminAccess handles busy state, error alert, and successful login', async () => {
  let rejectOrResolve;
  global.fetch = jest.fn()
    .mockImplementationOnce(() => new Promise(resolve => { rejectOrResolve = resolve; }))
    .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ role: 'staff', username: 'ARobiX staff' }) });

  const onSignIn = jest.fn();
  render(<AdminAccess onSignIn={onSignIn} themeControl={null} />);

  fireEvent.change(screen.getByLabelText('Admin password'), { target: { value: 'wrong' } });
  fireEvent.click(screen.getByRole('button', { name: 'Log in' }));

  expect(screen.getByRole('button', { name: 'Signing in…' })).toBeDisabled();
  rejectOrResolve({ ok: false, status: 401, json: async () => ({ error: 'Staff password is incorrect.' }) });
  expect(await screen.findByRole('alert')).toHaveTextContent('Staff password is incorrect.');

  fireEvent.change(screen.getByLabelText('Admin password'), { target: { value: 'correct' } });
  fireEvent.click(screen.getByRole('button', { name: 'Log in' }));
  await waitFor(() => expect(onSignIn).toHaveBeenCalledWith({ role: 'staff', username: 'ARobiX staff' }));
});
