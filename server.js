import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import chatHandler from './api/_groq.js';
import { publishSNSMessage, SNSPublishError } from './api/_sns.js';

// Load environment variables from .env
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.join(__dirname, '.env') });

const app = express();
app.use(cors());
app.use(express.json());

app.post('/api/v1/sns/send', async (req, res) => {
    const { phoneNumber, message } = req.body ?? {};
    if (!phoneNumber || !message) {
        return res.status(400).json({ error: 'phoneNumber and message are required.' });
    }

    try {
        const result = await publishSNSMessage(phoneNumber, message);
        return res.status(200).json(result);
    } catch (error) {
        const status = error instanceof SNSPublishError ? error.status : 502;
        console.error('AWS SNS publish failed:', error);
        return res.status(status).json({
            error: error instanceof Error ? error.message : 'Failed to publish SMS through AWS SNS.',
        });
    }
});

// Proxy endpoint for Groq Chat API (shared with the Vercel function)
app.post('/api/chat', chatHandler);

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
    console.log(`\n🛡️ Secure API Proxy is running on http://localhost:${PORT}`);
    console.log(`Requests to Groq are now safely routed through this backend.\n`);
});
