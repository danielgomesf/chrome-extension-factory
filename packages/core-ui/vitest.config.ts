import { defineProject } from 'vitest/config';

export default defineProject({
  test: { name: 'core-ui', environment: 'jsdom', setupFiles: ['./tests/setup.ts'] },
});
