import { defineProject } from 'vitest/config';

export default defineProject({
  test: { name: '01-privacy-blur', environment: 'jsdom', include: ['tests/**/*.test.{ts,tsx}'] },
});
