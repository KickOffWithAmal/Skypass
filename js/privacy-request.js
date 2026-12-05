// Privacy request form (access / correction / erasure / withdrawal / nomination / grievance).
//
// Delivery:
//  - If PRIVACY_REQUEST_ENDPOINT is set, the request is POSTed there as JSON (see
//    _internal/dpdp/BACKEND_SPEC.md for the route the backend must implement).
//  - If it is empty (default until the backend route is deployed), the form opens the
//    visitor's email app with the request pre-filled, addressed to the business inbox.
//    Nothing is lost and no non-existent endpoint is called.
(function () {
    // Set to e.g. 'https://<api-id>.execute-api.ap-southeast-2.amazonaws.com/privacy-request'
    // once the route exists. Leave empty to use the email fallback.
    const PRIVACY_REQUEST_ENDPOINT = '';
    const FALLBACK_EMAIL = 'consult@skypassvisas.com';

    const form = document.getElementById('privacy-request-form');
    if (!form) return;

    const statusEl = document.getElementById('pr-status');
    const submitBtn = document.getElementById('pr-submit');
    const cfg = window.SKYPASS_PRIVACY || { policyVersion: 'unknown' };

    const TYPE_LABELS = {
        'access': 'Access to personal information',
        'correction': 'Correction / completion / update',
        'erasure': 'Erasure',
        'withdraw-consent-all': 'Withdraw consent (all processing)',
        'withdraw-consent-marketing': 'Withdraw marketing consent',
        'nomination': 'Nomination of another person',
        'grievance': 'Privacy grievance'
    };

    function showStatus(message, type) {
        statusEl.textContent = message;
        statusEl.className = 'form-status status-' + type;
        statusEl.style.display = 'block';
        statusEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    function newId() {
        return (window.crypto && crypto.randomUUID)
            ? crypto.randomUUID()
            : 'req-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
    }

    function validContact(v) {
        const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        const digits = v.replace(/[\s()+-]/g, '');
        return email.test(v) || /^[0-9]{7,15}$/.test(digits);
    }

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        statusEl.style.display = 'none';

        const data = Object.fromEntries(new FormData(form).entries());

        // Honeypot: silently accept and drop bot submissions
        if (data.website) {
            showStatus('Thank you. Your request has been received.', 'success');
            form.reset();
            return;
        }

        const name = (data.name || '').trim();
        const contact = (data.contact || '').trim();
        const description = (data.description || '').trim();

        if (!name || !contact || !data.requestType || !description) {
            showStatus('Please fill in all required fields.', 'error');
            return;
        }
        if (!validContact(contact)) {
            showStatus('Please enter the email address or phone number you used with us.', 'error');
            return;
        }
        if (!form.elements.confirm.checked) {
            showStatus('Please confirm the statement at the bottom of the form to continue.', 'error');
            form.elements.confirm.focus();
            return;
        }

        const request = {
            requestId: newId(),
            submittedAt: new Date().toISOString(),
            requestType: data.requestType,
            name: name,
            contact: contact,
            description: description,
            privacyPolicyVersion: cfg.policyVersion,
            sourcePage: window.location.pathname
        };

        if (!PRIVACY_REQUEST_ENDPOINT) {
            // Email fallback
            const subject = 'Privacy request (' + TYPE_LABELS[request.requestType] + ') - Ref ' + request.requestId.slice(0, 8);
            const body = [
                'Request reference: ' + request.requestId,
                'Request type: ' + TYPE_LABELS[request.requestType],
                'Name: ' + request.name,
                'Registered email / phone: ' + request.contact,
                '',
                'Description:',
                request.description,
                '',
                'I confirm that this request concerns me, or that I am authorised to make it on the person\'s behalf.'
            ].join('\n');
            window.location.href = 'mailto:' + FALLBACK_EMAIL +
                '?subject=' + encodeURIComponent(subject) +
                '&body=' + encodeURIComponent(body);
            showStatus('Your email app should now open with your request ready to send. Please press Send to complete it. ' +
                'If it did not open, email ' + FALLBACK_EMAIL + ' with the same details. Reference: ' +
                request.requestId.slice(0, 8), 'success');
            return;
        }

        const original = submitBtn.innerHTML;
        submitBtn.disabled = true;
        submitBtn.innerHTML = 'Submitting... <i class="fas fa-spinner fa-spin"></i>';
        submitBtn.style.opacity = '0.7';
        try {
            const res = await fetch(PRIVACY_REQUEST_ENDPOINT, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(request)
            });
            if (!res.ok) throw new Error('HTTP ' + res.status);
            showStatus('Thank you. Your request has been received (reference ' + request.requestId.slice(0, 8) +
                '). We will verify your identity and respond within the time allowed by law.', 'success');
            form.reset();
        } catch (err) {
            console.error('Privacy request error:', err);
            showStatus('Something went wrong. Please try again, or email ' + FALLBACK_EMAIL + ' directly.', 'error');
        } finally {
            submitBtn.disabled = false;
            submitBtn.innerHTML = original;
            submitBtn.style.opacity = '1';
        }
    });
})();
