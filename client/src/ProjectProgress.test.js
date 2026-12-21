import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import ProjectProgress from './ProjectProgress';

const originalFetch = global.fetch;
afterEach(() => {
  global.fetch = originalFetch;
});

test('shows empty history message for customer without staff form', () => {
  render(
    <ProjectProgress
      project={{ stage: 'Submitted', history: [] }}
      path="/projects/p1"
      stages={['Submitted', 'Meeting']}
      staff={false}
      onChange={jest.fn()}
    />,
  );
  expect(screen.getByText('No updates have been recorded.')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Save progress update' })).toBeNull();
});

test('renders history newest-first and lets staff save updates or see errors', async () => {
  const onChange = jest.fn();
  const updated = {
    stage: 'Meeting',
    history: [
      { at: '2026-12-01T10:00:00Z', event: 'Submitted', note: 'First entry.' },
      { at: '2026-12-02T10:00:00Z', event: 'Meeting', note: 'Second entry.' },
    ],
  };
  global.fetch = jest.fn()
    .mockResolvedValueOnce({ ok: false, status: 409, json: async () => ({ error: 'The project has changed.' }) })
    .mockResolvedValueOnce({ ok: true, status: 200, json: async () => updated });

  render(
    <ProjectProgress
      project={{ stage: 'Submitted', history: [updated.history[0], { at: '2026-12-02T09:00:00Z', event: 'Camera review', note: 'Middle entry.' }] }}
      path="/projects/p1"
      stages={['Submitted', 'Camera review', 'Meeting']}
      staff
      onChange={onChange}
    />,
  );

  // Reverse chronological display
  const historyList = screen.getAllByRole('list')[1];
  const entries = within(historyList).getAllByRole('listitem');
  expect(entries[0]).toHaveTextContent('Middle entry.');
  expect(entries[1]).toHaveTextContent('First entry.');

  fireEvent.change(screen.getByLabelText('Delivery stage'), { target: { value: 'Meeting' } });
  fireEvent.change(screen.getByLabelText('Progress note'), { target: { value: 'Second entry.' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save progress update' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('The project has changed.');

  fireEvent.click(screen.getByRole('button', { name: 'Save progress update' }));
  expect(await screen.findByText('Progress update saved.')).toBeInTheDocument();
  await waitFor(() => expect(onChange).toHaveBeenCalledWith(updated));
});
