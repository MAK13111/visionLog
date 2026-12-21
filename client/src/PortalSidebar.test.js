import { fireEvent, render, screen } from '@testing-library/react';
import PortalSidebar from './PortalSidebar';

test('toggles mobile menu, marks current nav item, shows avatar initial, and signs out', () => {
  const onNavigate = jest.fn();
  const onSignOut = jest.fn();

  render(
    <PortalSidebar
      identity={{ role: 'customer', username: '  arobix  ' }}
      view="projects"
      onNavigate={onNavigate}
      onSignOut={onSignOut}
      themeControl={<button type="button">Theme</button>}
    />,
  );

  expect(screen.getByText('A')).toHaveClass('profile-avatar');
  expect(screen.getByRole('button', { name: 'Workspace' })).toHaveAttribute('aria-current', 'page');
  expect(screen.getByRole('button', { name: 'Home' })).not.toHaveAttribute('aria-current');

  const menuBtn = screen.getByRole('button', { name: 'Menu' });
  expect(menuBtn).toHaveAttribute('aria-expanded', 'false');
  fireEvent.click(menuBtn);
  expect(screen.getByRole('button', { name: 'Close menu' })).toHaveAttribute('aria-expanded', 'true');

  fireEvent.click(screen.getByRole('button', { name: 'Home' }));
  expect(onNavigate).toHaveBeenCalledWith('home');

  fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
  expect(onSignOut).toHaveBeenCalledTimes(1);
});
