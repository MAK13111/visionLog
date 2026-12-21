// jest-dom adds custom jest matchers for asserting on DOM nodes.
// allows you to do things like:
// expect(element).toHaveTextContent(/react/i)
// learn more: https://github.com/testing-library/jest-dom
import '@testing-library/jest-dom';

global.fetch = (...args) => {
  const target = typeof args[0] === 'string' ? args[0] : args[0]?.url || 'unknown URL';
  throw new Error(`Blocked unmocked fetch request in tests: ${target}`);
};
