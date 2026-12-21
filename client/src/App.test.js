import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from './App';

const originalFetch = global.fetch;

beforeEach(() => {
  window.localStorage.removeItem('arobix-theme');
  jest.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
});
afterEach(() => {
  global.fetch = originalFetch;
  window.history.replaceState(null, '', '/');
  jest.restoreAllMocks();
});

test('shows demonstration media and a customer-only login', async () => {
  global.fetch = jest.fn().mockResolvedValue({
    status: 401, ok: false, json: async () => ({ error: 'Sign in to continue.' }),
  });
  render(<App />);
  expect(screen.getByRole('heading', { name: 'CCTV camera analytics' })).toBeInTheDocument();
  expect(screen.queryByLabelText('Username')).toBeNull();
  const useCases = screen.getByRole('region', { name: 'CCTV analytics use cases' });
  for (const title of ['People in monitored areas', 'Possible sleep or inactivity', 'Worker helmet and uniform checks', 'Vehicle activity at the entry gate', 'Pedestrian activity at the entry gate', 'Custom']) {
    expect(within(useCases).getByText(title)).toBeInTheDocument();
  }
  const video = screen.getByLabelText('Simulated CCTV detection video');
  expect(video.autoplay).toBe(true);
  expect(video.loop).toBe(true);
  expect(video.controls).toBe(false);
  expect(screen.queryByRole('button', { name: /play demo|pause demo/i })).not.toBeInTheDocument();
  expect(video.muted).toBe(true);
  expect(video).toHaveAttribute('src', '/demo/detection-demo.mp4');
  const gallery = screen.getByRole('region', { name: 'ARobiX Solutions' });
  expect(within(gallery).getAllByRole('img')).toHaveLength(5);
  const galleryLists = within(gallery).getAllByRole('list', { hidden: true });
  expect(galleryLists).toHaveLength(2);
  expect(galleryLists[1]).toHaveClass('gallery-repeat');
  expect(galleryLists[1]).toHaveAttribute('aria-hidden', 'true');
  expect(screen.getByRole('link', { name: 'View gallery' })).toHaveAttribute('href', '#solutions');
  expect(gallery).toHaveAttribute('id', 'solutions');
  fireEvent.error(video);
  expect(screen.getByRole('img', { name: 'Illustrative people detection at an entry gate' })).toHaveAttribute('src', '/demo/entry-gate.jpg');
  expect(screen.getByText('Camera setup guide')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'info@arobix.in' })).toHaveAttribute('href', 'mailto:info@arobix.in');
  expect(screen.getByRole('link', { name: '+91 95793 01653' })).toHaveAttribute('href', 'tel:+919579301653');
  fireEvent.click(screen.getByRole('link', { name: 'Login' }));
  expect(await screen.findByLabelText('Username')).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Log in' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Sign in Create account' })).toHaveAttribute('aria-pressed', 'false');
  expect(screen.getByRole('button', { name: 'Log in Existing account' })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByRole('button', { name: 'Set up a password for an existing profile' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /staff|admin/i })).not.toBeInTheDocument();
  const panel = screen.getByRole('region', { name: 'Log in' });
  fireEvent.click(screen.getByRole('button', { name: 'Sign in Create account' }));
  expect(screen.getByRole('region', { name: 'Create account' })).toBe(panel);
  expect(screen.getByLabelText('Mobile number')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('link', { name: /Back to home/ }));
  expect(await screen.findByRole('heading', { name: 'CCTV camera analytics' })).toBeInTheDocument();
}, 15000);

test('requires an admin login at /admin even with a customer session', async () => {
  window.history.replaceState(null, '', '/admin');
  global.fetch = jest.fn(async path => ({
    status: 200, ok: true,
    json: async () => path.endsWith('/auth/session') ? { role: 'customer', username: 'shop' } :
      path.endsWith('/auth/staff') ? { role: 'staff', username: 'ARobiX staff' } : { projects: [], stages: [] },
  }));

  render(<App />);
  expect(await screen.findByRole('heading', { name: 'Admin login' })).toBeInTheDocument();
  expect(screen.queryByRole('link', { name: 'Get Started' })).not.toBeInTheDocument();
  expect(screen.queryByRole('navigation', { name: 'Workspace' })).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Admin password'), { target: { value: 'local-test-password' } });
  fireEvent.click(screen.getByRole('button', { name: 'Log in' }));
  expect(await screen.findByRole('heading', { name: 'Project review' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument();
  expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Add project' })).not.toBeInTheDocument();
  expect(window.location.pathname).toBe('/admin');
});

test('a staff session on the customer site stays on the customer landing page', async () => {
  global.fetch = jest.fn().mockResolvedValue({
    status: 200, ok: true, json: async () => ({ role: 'staff', username: 'ARobiX staff' }),
  });
  render(<App />);
  await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(1));
  expect(screen.getByRole('heading', { name: 'CCTV camera analytics' })).toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: 'Project review' })).not.toBeInTheDocument();
  expect(screen.queryByText('ARobiX staff')).not.toBeInTheDocument();
});

test('keeps the chosen theme when the app is reopened', async () => {
  global.fetch = jest.fn().mockResolvedValue({ status: 401, ok: false, json: async () => ({}) });
  const { unmount } = render(<App />);
  await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(1));
  const themeToggle = screen.getByRole('button', { name: 'Dark mode' });
  expect(themeToggle).not.toBeEmptyDOMElement();
  expect(themeToggle.textContent).toBe('');
  fireEvent.click(themeToggle);
  expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
  expect(window.localStorage.getItem('arobix-theme')).toBe('dark');
  unmount();
  render(<App />);
  await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(2));
  expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
  fireEvent.click(screen.getByRole('button', { name: 'Light mode' }));
  expect(document.documentElement).toHaveAttribute('data-theme', 'light');
});

test.each([
  ['Get Started', 'Create account', 'code'],
  ['Login', 'Log in', 'login'],
])('returns to the landing page after %s and shows the customer profile', async (link, submit, endpoint) => {
  const account = { role: 'customer', username: 'local' };
  global.fetch = jest.fn(async path => {
    if (path.endsWith('/auth/session')) return { status: 401, ok: false, json: async () => ({}) };
    return { status: 200, ok: true, json: async () => account };
  });
  render(<App />);
  fireEvent.click(screen.getByRole('link', { name: link }));
  fireEvent.change(await screen.findByLabelText('Username'), { target: { value: account.username } });
  if (endpoint === 'code') {
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'local@example.test' } });
    fireEvent.change(screen.getByLabelText('Mobile number'), { target: { value: '+12025550123' } });
  }
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'local-password' } });
  fireEvent.click(screen.getByRole('button', { name: submit }));

  const sidebar = await screen.findByRole('complementary');
  expect(screen.getByRole('heading', { name: 'CCTV camera analytics' })).toBeInTheDocument();
  expect(screen.queryByRole('link', { name: 'Login' })).not.toBeInTheDocument();
  expect(within(sidebar).getByText('local')).toBeInTheDocument();
  expect(within(sidebar).getByText('L')).toHaveClass('profile-avatar');
  expect(within(sidebar).getByRole('button', { name: 'Home' })).toHaveAttribute('aria-current', 'page');
  expect(global.fetch).toHaveBeenCalledWith('/api/auth/' + endpoint, expect.objectContaining({ method: 'POST' }));
  expect(screen.queryByText('Verify your email')).not.toBeInTheDocument();
});

test('shows a customer their current stage and project history', async () => {
  const project = {
    _id: 'project-id', description: 'Count visitors at the gate', stage: 'Meeting',
    history: [{ at: '2026-12-09T12:00:00Z', event: 'Meeting', note: 'Review the entry angle.' }],
    camera: { status: 'closed' },
  };
  global.fetch = jest.fn(async path => ({
    status: 200, ok: true,
    json: async () => {
      if (path.endsWith('/auth/session')) return { role: 'customer', username: 'shop' };
      if (path.endsWith('/projects')) return { projects: [project], stages: ['Submitted', 'Camera review', 'Meeting'] };
      return project;
    },
  }));
  render(<App />);
  const workspace = await screen.findByRole('navigation', { name: 'Workspace' });
  expect(screen.getByRole('heading', { name: 'CCTV camera analytics' })).toBeInTheDocument();
  expect(within(workspace).getAllByRole('button').map(button => button.textContent.trim())).toEqual(['Home', 'Workspace']);
  fireEvent.click(within(workspace).getByRole('button', { name: 'Workspace' }));
  expect(screen.getByRole('heading', { name: 'Workspace' })).toBeInTheDocument();
  const manage = screen.getByRole('region', { name: 'Manage projects' });
  const addProject = screen.getByRole('button', { name: 'Add project' });
  fireEvent.click(addProject);
  expect(addProject).toHaveAttribute('aria-expanded', 'true');
  expect(screen.getByRole('region', { name: 'New project request' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Submit request' })).toBeInTheDocument();
  expect(screen.getByRole('region', { name: 'Manage projects' })).toBe(manage);
  expect(await screen.findByRole('button', { name: /count visitors at the gate/i })).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Filter by stage'), { target: { value: 'Submitted' } });
  expect(screen.getByText(/No matching projects/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
  expect(screen.getByLabelText('Filter by stage')).toHaveValue('');
  expect(screen.getByRole('searchbox', { name: 'Search projects' })).toHaveFocus();
  const projectRow = within(manage).getByRole('button', { name: /count visitors at the gate/i });
  fireEvent.click(projectRow);
  expect(screen.queryByRole('region', { name: 'New project request' })).not.toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Workspace' })).toBeInTheDocument();
  expect(await screen.findByText('Review the entry angle.')).toBeInTheDocument();
  const stages = screen.getByRole('list', { name: 'Delivery stages' });
  expect(within(stages).getByText('Meeting')).toHaveAttribute('aria-current', 'step');
  expect(screen.getByText('Access closed')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Save progress update' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Close details' }));
  expect(screen.queryByRole('heading', { name: 'Project details' })).not.toBeInTheDocument();
  expect(projectRow).toHaveFocus();
});

test('shows account access when opening a protected hash route while signed out', async () => {
  window.location.hash = '#projects';
  global.fetch = jest.fn().mockResolvedValue({
    status: 401, ok: false, json: async () => ({ error: 'Sign in to continue.' }),
  });

  render(<App />);
  expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: 'Workspace' })).not.toBeInTheDocument();
});

test('shows non-401 session error and handles logout error and success', async () => {
  global.fetch = jest.fn().mockResolvedValueOnce({
    status: 500, ok: false, json: async () => ({ error: 'Backend down.' }),
  });
  window.location.hash = '#sign-in';

  const { unmount } = render(<App />);
  expect(await screen.findByRole('alert')).toHaveTextContent('Backend down.');
  unmount();

  global.fetch = jest.fn()
    .mockResolvedValueOnce({ status: 200, ok: true, json: async () => ({ role: 'customer', username: 'alice' }) })
    .mockResolvedValueOnce({ status: 500, ok: false, json: async () => ({ error: 'Logout failed.' }) })
    .mockResolvedValueOnce({ status: 204, ok: true });

  window.location.hash = '#home';
  render(<App />);
  expect(await screen.findByRole('button', { name: 'Sign out' })).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Logout failed.');
  expect(screen.getByRole('complementary')).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
  expect(await screen.findByRole('link', { name: 'Login' })).toBeInTheDocument();
});
