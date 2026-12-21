import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import ProjectPortal from './ProjectPortal';

const originalFetch = global.fetch;
afterEach(() => {
  global.fetch = originalFetch;
});

test('shows loading, error, and empty states', async () => {
  global.fetch = jest.fn()
    .mockResolvedValueOnce({ ok: false, status: 500, json: async () => ({ error: 'Server unavailable.' }) })
    .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ projects: [], next: null, stages: ['Submitted'] }) });

  render(<ProjectPortal identity={{ role: 'customer', username: 'alice' }} view="projects" onNavigate={jest.fn()} />);
  expect(screen.getByText('Loading requests…')).toBeInTheDocument();
  expect(await screen.findByRole('alert')).toHaveTextContent('Server unavailable.');

  fireEvent.click(screen.getByRole('button', { name: 'Refresh projects' }));
  expect(await screen.findByText('No project requests yet.')).toBeInTheDocument();
});

test('supports staff customer-name search and Load more pagination', async () => {
  const firstPage = {
    projects: [{ _id: 'p1', customerName: 'Acme Corp', description: 'Gate entry', stage: 'Submitted', updatedAt: '2026-12-01T10:00:00Z' }],
    next: 'cursor-1',
    stages: ['Submitted', 'Meeting'],
  };
  const secondPage = {
    projects: [{ _id: 'p2', customerName: 'Beta Ltd', description: 'Warehouse aisle', stage: 'Meeting', updatedAt: null }],
    next: null,
    stages: ['Submitted', 'Meeting'],
  };
  global.fetch = jest.fn()
    .mockResolvedValueOnce({ ok: true, status: 200, json: async () => firstPage })
    .mockResolvedValueOnce({ ok: true, status: 200, json: async () => secondPage });

  render(<ProjectPortal identity={{ role: 'staff', username: 'ARobiX staff' }} view="projects" onNavigate={jest.fn()} />);
  expect(await screen.findByRole('heading', { name: 'Project review' })).toBeInTheDocument();
  expect(await screen.findByText('Gate entry')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Add project' })).toBeNull();

  fireEvent.click(screen.getByRole('button', { name: 'Load more' }));
  expect(await screen.findByText('Warehouse aisle')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull();
  expect(global.fetch).toHaveBeenLastCalledWith('/api/projects?before=cursor-1', expect.any(Object));

  fireEvent.change(screen.getByLabelText('Search projects'), { target: { value: 'beta' } });
  expect(screen.queryByText('Gate entry')).toBeNull();
  expect(screen.getByText('Warehouse aisle')).toBeInTheDocument();
  await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(1));
});
