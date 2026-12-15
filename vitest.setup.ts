// Run in every test process before any test: a `git` a test spawns works in the test's own folder, even under a git hook, and
// signs nothing, even where the machine's git config signs every commit. The order matters: `neverSign` sets the variables
// `forgetRepository` removes.
import { forgetRepository, neverSign } from './scripts/lib/test-env';

forgetRepository(process.env);
neverSign(process.env);
