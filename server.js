import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import chatHandler from './api/_groq.js';
import snsHandler from './api/sns.ts';
import subscribeAlertsHandler from './api/alerts/subscribe.ts';
import imSafeHandler from './api/alerts/im-safe.ts';
import sosHandler from './api/alerts/sos.ts';
import adminBroadcastHandler from './api/admin/broadcast.ts';
import visionAnalyzeHandler from './api/vision/analyze.ts';

// Load environment variables from .env
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.join(__dirname, '.env') });

const app = express();
app.use(cors());
app.use(express.json({ limit: '15mb' }));

// Multi-recipient SNS relay (shared with the Vercel function).
app.all('/api/sns', snsHandler);
app.all('/api/v1/sns/send', snsHandler);

// SNS alert + admin broadcast routes (shared with the Vercel functions).
app.all('/api/alerts/subscribe', subscribeAlertsHandler);
app.all('/api/alerts/im-safe', imSafeHandler);
app.all('/api/alerts/sos', sosHandler);
app.all('/api/admin/broadcast', adminBroadcastHandler);
app.all('/api/vision/analyze', visionAnalyzeHandler);

// Proxy endpoint for Groq Chat API (shared with the Vercel function)
app.post('/api/chat', chatHandler);

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
    console.log(`\n🛡️ Secure API Proxy is running on http://localhost:${PORT}`);
    console.log(`Requests to Groq are now safely routed through this backend.\n`);
});
