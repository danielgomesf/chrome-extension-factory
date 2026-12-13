import { defineProject } from 'vitest/config';

// Logic tests run in node; React tests opt into jsdom with `// @vitest-environment jsdom`.
export default defineProject({
  test: { name: 'core-licensing', environment: 'node', setupFiles: ['./tests/setup.ts'] },
});
