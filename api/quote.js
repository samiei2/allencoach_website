'use strict';

// Vercel serverless function: POST /api/quote
// The filesystem here is ephemeral/read-only, so we never fall back to
// writing a local file — only email (Resend) or a webhook, if configured.

const { handleQuoteRequest } = require('../lib/quote-handler');

module.exports = async (req, res) => {
    if (req.method !== 'POST') {
        res.setHeader('Allow', 'POST');
        res.status(405).json({ ok: false, error: 'Method not allowed' });
        return;
    }

    let body = req.body;
    if (typeof body === 'string') {
        try {
            body = body ? JSON.parse(body) : {};
        } catch (err) {
            res.status(400).json({ ok: false, error: 'Invalid JSON body' });
            return;
        }
    }

    const result = await handleQuoteRequest(body || {}, { persistLocally: false });
    res.status(result.ok ? 200 : result.status || 400).json(result);
};
