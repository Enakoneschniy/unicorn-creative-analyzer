// Vitest setup file for SPA tests.
// 1. Adds @testing-library/jest-dom matchers (toBeInTheDocument, etc.) to expect.
// 2. Unmounts React trees between tests so getByText/getByRole don't see leftover DOM.

import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

afterEach(() => {
  cleanup();
});
