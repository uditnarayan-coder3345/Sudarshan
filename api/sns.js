import { publishSNSMessage, SNSPublishError } from './_sns.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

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
}
