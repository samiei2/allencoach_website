// Frontend configuration for the quote-request form.
//
// quoteEndpoint: where the form POSTs its JSON payload.
//   - Vercel deploys: leave as "/api/quote" (handled by api/quote.js).
//   - nginx / local deploys: leave as "/api/quote" and reverse-proxy that
//     path to `node server/local-server.js` (see nginx/nuvio.conf),
//     OR point this at a third-party form endpoint (e.g. a Formspree
//     "https://formspree.io/f/xxxxxxx" URL) if you'd rather not run Node
//     at all.
//
// contactEmail: used as a mailto fallback if the request to quoteEndpoint
//   fails for any reason, so a submission is never silently lost.
window.APP_CONFIG = {
    quoteEndpoint: '/api/quote',
    contactEmail: 'hello@nuvioflow.com',
};
