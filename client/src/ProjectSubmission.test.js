import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import ProjectSubmission from './ProjectSubmission';

const originalFetch = global.fetch;
const originalCrypto = global.crypto;
const originalFormData = global.FormData;
const originalFileReader = global.FileReader;

beforeEach(() => {
  Object.defineProperty(global, 'crypto', {
    configurable: true,
    value: { randomUUID: jest.fn(() => '11111111-1111-4111-8111-111111111111') },
  });
  // jsdom@16 (bundled with react-scripts@5) ignores mocked input.files in FormData.
  global.FormData = class extends originalFormData {
    constructor(form) {
      super(form);
      this._form = form;
    }

    get(name) {
      const field = this._form?.elements?.[name];
      if (field?.type === 'file') {
        return field.files?.[0] ?? super.get(name);
      }
      return super.get(name);
    }
  };
});

afterEach(() => {
  global.fetch = originalFetch;
  global.FormData = originalFormData;
  global.FileReader = originalFileReader;
  Object.defineProperty(global, 'crypto', { configurable: true, value: originalCrypto });
});

test('rejects empty and oversized (>5MB) reference photos', async () => {
  global.fetch = jest.fn();
  render(<ProjectSubmission onCreated={jest.fn()} onClose={jest.fn()} />);

  fireEvent.change(screen.getByLabelText(/What do you want to monitor/), { target: { value: 'Count cars' } });
  const input = screen.getByLabelText('Camera reference photo');

  // Empty file
  fireEvent.change(input, { target: { files: [new File([], 'empty.jpg', { type: 'image/jpeg' })] } });
  fireEvent.click(screen.getByRole('button', { name: 'Submit request' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Choose one camera reference image of up to 5 MB.');

  // Oversized file (>5 MB)
  const bigFile = new File(['x'], 'big.jpg', { type: 'image/jpeg' });
  Object.defineProperty(bigFile, 'size', { value: 5 * 1024 * 1024 + 1 });
  fireEvent.change(input, { target: { files: [bigFile] } });
  fireEvent.click(screen.getByRole('button', { name: 'Submit request' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Choose one camera reference image of up to 5 MB.');
  expect(global.fetch).not.toHaveBeenCalled();
});

test('submits valid photo as data URL, reuses submissionId on retry, and notifies onCreated', async () => {
  const onCreated = jest.fn();
  const onClose = jest.fn();
  global.fetch = jest.fn()
    .mockResolvedValueOnce({ ok: false, status: 500, json: async () => ({ error: 'Try again later.' }) })
    .mockResolvedValueOnce({ ok: true, status: 201, json: async () => ({ id: 'proj-42' }) });

  render(<ProjectSubmission onCreated={onCreated} onClose={onClose} />);
  fireEvent.change(screen.getByLabelText(/What do you want to monitor/), { target: { value: 'Detect helmets' } });
  const file = new File(['fake-image-bytes'], 'cam.jpg', { type: 'image/jpeg' });
  fireEvent.change(screen.getByLabelText('Camera reference photo'), { target: { files: [file] } });
  fireEvent.click(screen.getByRole('button', { name: 'Submit request' }));

  expect(await screen.findByRole('alert')).toHaveTextContent('Try again later.');
  fireEvent.click(screen.getByRole('button', { name: 'Submit request' }));
  await waitFor(() => expect(onCreated).toHaveBeenCalledWith('proj-42'));

  expect(global.crypto.randomUUID).toHaveBeenCalledTimes(1);
  const firstBody = JSON.parse(global.fetch.mock.calls[0][1].body);
  const secondBody = JSON.parse(global.fetch.mock.calls[1][1].body);
  expect(firstBody.submissionId).toBe(secondBody.submissionId);
  expect(firstBody.photo).toMatch(/^data:image\/jpeg;base64,/);

  fireEvent.click(screen.getByRole('button', { name: 'Close form' }));
  expect(onClose).toHaveBeenCalledTimes(1);
});

test('shows an error alert if the selected image cannot be read', async () => {
  global.fetch = jest.fn();
  global.FileReader = class {
    readAsDataURL() {
      setTimeout(() => this.onerror?.(), 0);
    }
  };

  render(<ProjectSubmission onCreated={jest.fn()} onClose={jest.fn()} />);
  fireEvent.change(screen.getByLabelText(/What do you want to monitor/), { target: { value: 'Detect vests' } });
  const file = new File(['fake-image-bytes'], 'cam.jpg', { type: 'image/jpeg' });
  fireEvent.change(screen.getByLabelText('Camera reference photo'), { target: { files: [file] } });
  fireEvent.click(screen.getByRole('button', { name: 'Submit request' }));

  expect(await screen.findByRole('alert')).toHaveTextContent('The selected image could not be read.');
  expect(global.fetch).not.toHaveBeenCalled();
});
