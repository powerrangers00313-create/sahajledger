import { createApp } from './app';
import { env } from './config/env';
import { ensureInitialSeed } from './utils/ensureSeed';

const app = createApp();

ensureInitialSeed()
  .catch((err) => {
    console.error('Initial seed check failed:', err);
  })
  .finally(() => {
    app.listen(env.PORT, '0.0.0.0', () => {
      console.log(`SahajLedger API running on http://0.0.0.0:${env.PORT}`);
    });
  });
