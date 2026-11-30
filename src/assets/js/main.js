(function () {
    'use strict';

    function setupNav() {
        var toggle = document.querySelector('.nav-toggle');
        var nav = document.getElementById('primary-nav');
        if (!toggle || !nav) return;

        toggle.addEventListener('click', function () {
            var expanded = toggle.getAttribute('aria-expanded') === 'true';
            toggle.setAttribute('aria-expanded', String(!expanded));
            nav.classList.toggle('open');
        });

        nav.querySelectorAll('a').forEach(function (link) {
            link.addEventListener('click', function () {
                nav.classList.remove('open');
                toggle.setAttribute('aria-expanded', 'false');
            });
        });
    }

    function setupYear() {
        var el = document.querySelector('[data-year]');
        if (el) el.textContent = String(new Date().getFullYear());
    }

    function setupQuoteForm() {
        var form = document.getElementById('quote-request-form');
        if (!form) return;

        var status = document.getElementById('quote-form-status');
        var submitBtn = form.querySelector('button[type="submit"]');
        var config = window.APP_CONFIG || {};
        var endpoint = config.quoteEndpoint || '/api/quote';
        var fallbackEmail = config.contactEmail || 'hello@example.com';

        function showStatus(html, kind) {
            if (!status) return;
            status.innerHTML = html;
            status.className = 'form-status' + (kind ? ' ' + kind : '');
        }

        function field(name) {
            var el = form.elements[name];
            return el ? String(el.value || '').trim() : '';
        }

        form.addEventListener('submit', function (event) {
            event.preventDefault();

            // Honeypot: real visitors never fill this hidden field.
            if (field('website')) {
                return;
            }

            var data = {
                name: field('name'),
                email: field('email'),
                company: field('company'),
                phone: field('phone'),
                industry: field('industry'),
                budget: field('budget'),
                timeline: field('timeline'),
                message: field('message'),
            };

            if (!data.name || !data.email || !data.message) {
                showStatus('Please fill in your name, email, and a short project description.', 'error');
                return;
            }

            if (submitBtn) {
                submitBtn.disabled = true;
                submitBtn.textContent = 'Sending...';
            }
            showStatus('', '');

            fetch(endpoint, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data),
            })
                .then(function (res) {
                    if (!res.ok) throw new Error('Request failed with status ' + res.status);
                    return res.json().catch(function () { return {}; });
                })
                .then(function () {
                    form.reset();
                    showStatus(
                        'Thanks, ' + escapeHtml(data.name.split(' ')[0]) + ' — your request has been sent. ' +
                        'We typically reply within one business day.',
                        'success'
                    );
                })
                .catch(function () {
                    var subject = encodeURIComponent('Quote request from ' + (data.company || data.name));
                    var bodyLines = [
                        'Name: ' + data.name,
                        'Company: ' + data.company,
                        'Email: ' + data.email,
                        'Phone: ' + data.phone,
                        'Industry: ' + data.industry,
                        'Budget: ' + data.budget,
                        'Timeline: ' + data.timeline,
                        '',
                        data.message,
                    ];
                    var mailtoLink = 'mailto:' + fallbackEmail +
                        '?subject=' + subject +
                        '&body=' + encodeURIComponent(bodyLines.join('\n'));
                    showStatus(
                        'We could not reach our server just now. Please send your request directly to ' +
                        '<a href="' + mailtoLink + '">' + escapeHtml(fallbackEmail) + '</a> — your details have been pre-filled.',
                        'error'
                    );
                })
                .finally(function () {
                    if (submitBtn) {
                        submitBtn.disabled = false;
                        submitBtn.textContent = 'Request a Quote';
                    }
                });
        });
    }

    function escapeHtml(value) {
        var div = document.createElement('div');
        div.textContent = value;
        return div.innerHTML;
    }

    document.addEventListener('DOMContentLoaded', function () {
        setupNav();
        setupYear();
        setupQuoteForm();
    });
})();
