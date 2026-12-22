// Run in every test process before any test: a `git` a test spawns works in the test's own folder, even under a git hook, and
// signs nothing, even where the machine's git config signs every commit. The order matters: `neverSign` sets the variables
// `forgetRepository` removes.
import { vi } from 'vitest';
import { forgetRepository, neverSign } from './scripts/lib/test-env';

forgetRepository(process.env);
neverSign(process.env);

// Classes of the design system that undo each other fail the test that draws them (packages/ui/src/lib/cn.ts).
vi.mock('./packages/ui/src/lib/cn', () => import('./packages/ui/src/__tests__/checked-cn'));
