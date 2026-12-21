import { fireEvent, render, screen } from '@testing-library/react';
import { ThemeToggle, useTheme } from './Theme';

function Harness() {
  const { theme, toggleTheme } = useTheme();
  return (
    <>
      <span data-testid="current">{theme}</span>
      <ThemeToggle theme={theme} onToggle={toggleTheme} />
    </>
  );
}

afterEach(() => {
  window.localStorage.clear();
  jest.restoreAllMocks();
});

test('falls back to prefers-color-scheme and survives blocked localStorage', () => {
  jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
  jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
  window.matchMedia = jest.fn(() => ({ matches: true }));

  render(<Harness />);
  expect(screen.getByTestId('current')).toHaveTextContent('dark');
  expect(document.documentElement).toHaveAttribute('data-theme', 'dark');

  fireEvent.click(screen.getByRole('button', { name: 'Light mode' }));
  expect(screen.getByTestId('current')).toHaveTextContent('light');
  expect(document.documentElement).toHaveAttribute('data-theme', 'light');
});
