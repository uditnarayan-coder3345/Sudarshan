// Vercel Serverless Function — thin wrapper around the shared, validated
// Groq proxy in ./_groq.js so the dev server and production use identical logic.

import chatHandler from './_groq.js';

export default chatHandler;
