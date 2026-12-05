import { createApp } from '../src/app';

// Vercel serverless entry point (added for the Vercel deployment; not part of
// the original repo). The Express app is exported directly and Vercel invokes
// it as the request handler. `src/index.ts` (HTTP server + Socket.IO) is
// intentionally not used here: live socket tracking does not work on
// serverless — the REST API (auth, public config, quote, orders, simulated
// payments) is what runs.
const app = createApp();

export default app;
