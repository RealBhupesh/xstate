import { defineProject } from 'vitest/config';

export default defineProject({
  test: {
    // Let Vite resolve the `xstate` import inside `@statelyai/test`, so it also
    // works with the workspace source on an unbuilt checkout.
    server: { deps: { inline: ['@statelyai/test'] } },
    globals: true,
    include: ['test/**/*.test.ts']
  }
});
