'use strict';

/**
 * Shared quote-request handling logic, used by both:
 *  - api/quote.js            (Vercel serverless function)
 *  - server/local-server.js  (plain Node server for local/nginx deploys)
 *
 * Keeping this in one place means both environments validate, deliver,
 * and (optionally) persist submissions identically.
 */

const fs = require('fs');
const path = require('path');

const REQUIRED_FIELDS = ['name', 'email', 'message'];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validate(payload) {
    if (!payload || typeof payload !== 'object') {
        return ['Invalid request body.'];
    }

    const errors = [];
    for (const fieldName of REQUIRED_FIELDS) {
        if (!payload[fieldName] || String(payload[fieldName]).trim() === '') {
            errors.push(`Missing required field: ${fieldName}`);
        }
    }
    if (payload.email && !EMAIL_RE.test(String(payload.email))) {
        errors.push('Invalid email address.');
    }
    // Honeypot field: real visitors never fill this in. Flag as spam
    // without telling bots that's what happened.
    if (payload.website) {
        errors.push('__spam__');
    }
    return errors;
}

function sanitize(value, maxLength) {
    return String(value == null ? '' : value).slice(0, maxLength || 2000);
}

function formatPlainText(payload) {
    return [
        `Name: ${payload.name}`,
        `Company: ${payload.company || '-'}`,
        `Email: ${payload.email}`,
        `Phone: ${payload.phone || '-'}`,
        `Industry: ${payload.industry || '-'}`,
        `Budget: ${payload.budget || '-'}`,
        `Timeline: ${payload.timeline || '-'}`,
        '',
        payload.message,
    ].join('\n');
}

async function deliverViaResend(payload) {
    const apiKey = process.env.RESEND_API_KEY;
    const to = process.env.QUOTE_NOTIFY_EMAIL;
    const from = process.env.RESEND_FROM_EMAIL || 'quotes@nuvioflow.com';
    if (!apiKey || !to) return false;

    const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({
            from,
            to,
            reply_to: payload.email,
            subject: `New quote request — ${payload.company || payload.name}`,
            text: formatPlainText(payload),
        }),
    });
    return res.ok;
}

async function deliverViaWebhook(payload) {
    const url = process.env.FORM_WEBHOOK_URL;
    if (!url) return false;

    const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ source: 'nuvio-quote-form', ...payload }),
    });
    return res.ok;
}

function persistToFile(payload) {
    const dir = path.join(__dirname, '..', 'data');
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, 'submissions.jsonl');
    const record = { ...payload, receivedAt: new Date().toISOString() };
    fs.appendFileSync(file, JSON.stringify(record) + '\n');
}

/**
 * @param {object} rawPayload - parsed JSON body from the request.
 * @param {object} [options]
 * @param {boolean} [options.persistLocally] - write to data/submissions.jsonl
 *   when no email/webhook delivery is configured (or fails). Use this on
 *   environments with a persistent filesystem (local/nginx); leave false on
 *   Vercel, where the filesystem is ephemeral/read-only.
 */
async function handleQuoteRequest(rawPayload, options) {
    options = options || {};

    const errors = validate(rawPayload);
    if (errors.includes('__spam__')) {
        // Report success so bots don't learn the honeypot worked.
        return { ok: true };
    }
    if (errors.length) {
        return { ok: false, status: 400, errors };
    }

    const payload = {
        name: sanitize(rawPayload.name, 200),
        email: sanitize(rawPayload.email, 200),
        company: sanitize(rawPayload.company, 200),
        phone: sanitize(rawPayload.phone, 60),
        industry: sanitize(rawPayload.industry, 100),
        budget: sanitize(rawPayload.budget, 100),
        timeline: sanitize(rawPayload.timeline, 100),
        message: sanitize(rawPayload.message, 5000),
    };

    let delivered = false;
    try {
        delivered = (await deliverViaResend(payload)) || (await deliverViaWebhook(payload));
    } catch (err) {
        console.error('quote-handler: delivery error', err);
    }

    if (!delivered && options.persistLocally) {
        try {
            persistToFile(payload);
            delivered = true;
        } catch (err) {
            console.error('quote-handler: failed to persist submission locally', err);
        }
    }

    if (!delivered) {
        console.warn('quote-handler: no delivery method configured — logging submission instead.');
        console.info('quote-handler: submission payload:', payload);
    }

    return { ok: true, delivered };
}

module.exports = { handleQuoteRequest };
