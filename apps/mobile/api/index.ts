import { createApp } from '../../../backend/src/app';

// Vercel serverless entry point for the single-deployment build
// (frontend + API in one deployment). The Express app is exported
// directly and Vercel invokes it as the request handler.
// `backend/src/index.ts` (HTTP server + Socket.IO) is intentionally
// not used here: live socket tracking does not work on serverless —
// the REST API (auth, public config, quote, orders, simulated
// payments) is what runs.
const app = createApp();

export default app;
