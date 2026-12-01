import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach, vi } from 'vitest';

// Node 26の実験的Storageではなく、jsdomのStorageを使用する。
vi.stubGlobal('localStorage', window.localStorage);

beforeEach(() => { localStorage.clear(); });
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.clear();
});
