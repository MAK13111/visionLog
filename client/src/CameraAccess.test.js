import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import CameraAccess from './CameraAccess';

const originalFetch = global.fetch;
afterEach(() => {
  global.fetch = originalFetch;
});

test('customer tests camera, must grant consent to share, and invalidates ticket on edit', async () => {
  const refresh = jest.fn().mockResolvedValue();
  global.fetch = jest.fn()
    .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ ticket: 'sealed-ticket-1' }) })
    .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ ticket: 'sealed-ticket-2' }) })
    .mockResolvedValueOnce({ ok: true, status: 204 });

  render(<CameraAccess project={{ camera: { status: 'unshared' } }} path="/projects/p1" staff={false} refresh={refresh} />);
  expect(screen.getByText('Live access has not been shared')).toBeInTheDocument();

  fireEvent.change(screen.getByLabelText('RTSP or RTSPS address'), { target: { value: 'rtsps://camera.example:322/live' } });
  fireEvent.change(screen.getByLabelText('Camera username'), { target: { value: 'cam' } });
  fireEvent.change(screen.getByLabelText('Camera password'), { target: { value: 'secret' } });
  fireEvent.click(screen.getByRole('button', { name: 'Test connection' }));

  expect(await screen.findByText(/Connection verified/)).toBeInTheDocument();
  const shareBtn = screen.getByRole('button', { name: 'Share camera' });
  expect(shareBtn).toBeDisabled();

  // Editing any field clears ticket and consent requirement
  fireEvent.change(screen.getByLabelText('Camera username'), { target: { value: 'cam2' } });
  expect(screen.queryByRole('button', { name: 'Share camera' })).toBeNull();

  // Re-test, check consent, share
  fireEvent.click(screen.getByRole('button', { name: 'Test connection' }));
  expect(await screen.findByText(/Connection verified/)).toBeInTheDocument();
  const checkbox = screen.getByRole('checkbox');
  fireEvent.click(checkbox);
  fireEvent.click(screen.getByRole('button', { name: 'Share camera' }));

  await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
  expect(global.fetch).toHaveBeenLastCalledWith('/api/projects/p1/camera/share', expect.objectContaining({
    method: 'POST',
    body: JSON.stringify({ ticket: 'sealed-ticket-2', consent: true }),
  }));
});

test('customer sees error when test fails and can close active access', async () => {
  const refresh = jest.fn().mockResolvedValue();
  global.fetch = jest.fn()
    .mockResolvedValueOnce({ ok: false, status: 422, json: async () => ({ error: 'No video frame.' }) })
    .mockResolvedValueOnce({ ok: true, status: 204 });

  const { rerender } = render(
    <CameraAccess project={{ camera: { status: 'unshared' } }} path="/projects/p1" staff={false} refresh={refresh} />,
  );
  fireEvent.change(screen.getByLabelText('RTSP or RTSPS address'), { target: { value: 'rtsps://camera.example:322/live' } });
  fireEvent.change(screen.getByLabelText('Camera username'), { target: { value: 'cam' } });
  fireEvent.change(screen.getByLabelText('Camera password'), { target: { value: 'secret' } });
  fireEvent.click(screen.getByRole('button', { name: 'Test connection' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('No video frame.');

  rerender(<CameraAccess project={{ camera: { status: 'active' } }} path="/projects/p1" staff={false} refresh={refresh} />);
  expect(screen.getByText('Shared with ARobiX')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Close camera access' }));
  await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
  expect(global.fetch).toHaveBeenLastCalledWith('/api/projects/p1/camera/close', expect.objectContaining({ method: 'POST' }));
});

test('staff viewer toggles live camera stream and handles image error', () => {
  const refresh = jest.fn();
  const { rerender } = render(
    <CameraAccess project={{ camera: { status: 'closed' } }} path="/projects/p1" staff refresh={refresh} />,
  );
  expect(screen.queryByRole('button', { name: 'View live camera' })).toBeNull();

  rerender(<CameraAccess project={{ camera: { status: 'active' } }} path="/projects/p1" staff refresh={refresh} />);
  fireEvent.click(screen.getByRole('button', { name: 'View live camera' }));
  const img = screen.getByRole('img', { name: 'Live camera feed' });
  expect(img).toHaveAttribute('src', '/api/projects/p1/camera/view');

  fireEvent.error(img);
  expect(screen.getByRole('alert')).toHaveTextContent('The live camera could not be viewed.');
  expect(refresh).toHaveBeenCalledTimes(1);
});
