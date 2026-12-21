import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import ProjectDetail from './ProjectDetail';

const originalFetch = global.fetch;
afterEach(() => {
  global.fetch = originalFetch;
});

test('shows loading, error state, refresh, customer label for staff, and close button', async () => {
  const onChange = jest.fn();
  const onClose = jest.fn();
  const project = {
    _id: 'p1',
    customerName: 'acme',
    description: 'Count pallets',
    stage: 'Submitted',
    camera: { status: 'unshared' },
    history: [{ at: '2026-12-01T10:00:00Z', event: 'Submitted' }],
  };

  global.fetch = jest.fn()
    .mockResolvedValueOnce({ ok: false, status: 500, json: async () => ({ error: 'Failed to load.' }) })
    .mockResolvedValueOnce({ ok: true, status: 200, json: async () => project });

  render(<ProjectDetail id="p1" staff stages={['Submitted', 'Meeting']} onChange={onChange} onClose={onClose} />);
  expect(screen.getByText('Loading project…')).toBeInTheDocument();
  expect(await screen.findByRole('alert')).toHaveTextContent('Failed to load.');

  fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
  expect(await screen.findByText('Count pallets')).toBeInTheDocument();
  expect(screen.getByText('Customer acme')).toBeInTheDocument();
  expect(screen.getByRole('img', { name: 'View from the intended camera' })).toHaveAttribute('src', '/api/projects/p1/photo');
  await waitFor(() => expect(onChange).toHaveBeenCalledWith(project));

  fireEvent.click(screen.getByRole('button', { name: 'Close details' }));
  expect(onClose).toHaveBeenCalledTimes(1);
});
