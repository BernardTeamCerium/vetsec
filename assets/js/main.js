/* =========================================================================
   VetSec — site interactions
   - Mobile nav toggle
   - Scroll reveal
   - Operational forms: validation + submission
     Submission strategy (progressive enhancement):
       1. If the <form> has a real action URL in data-endpoint (e.g. a
          Formspree/Netlify/your-own endpoint), it POSTs there via fetch.
       2. Otherwise it falls back to a pre-filled mailto: to the address in
          data-mailto, so the form is functional out of the box with zero infra.
     A honeypot field blocks basic spam bots. All states are announced for a11y.
   ========================================================================= */
(function () {
  'use strict';

  /* ---- Mobile navigation ------------------------------------------------- */
  var toggle = document.querySelector('.nav-toggle');
  var links = document.getElementById('nav-links');
  if (toggle && links) {
    toggle.addEventListener('click', function () {
      var open = links.classList.toggle('open');
      toggle.setAttribute('aria-expanded', String(open));
    });
    links.querySelectorAll('a').forEach(function (a) {
      a.addEventListener('click', function () {
        links.classList.remove('open');
        toggle.setAttribute('aria-expanded', 'false');
      });
    });
  }

  /* ---- Scroll reveal ----------------------------------------------------- */
  var reveals = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window && reveals.length) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
      });
    }, { rootMargin: '0px 0px -10% 0px', threshold: 0.05 });
    reveals.forEach(function (el) { io.observe(el); });
    // Safety net: never let content stay hidden if the observer misses (some
    // browsers/headless contexts don't fire it reliably).
    setTimeout(function () { reveals.forEach(function (el) { el.classList.add('in'); }); }, 2200);
  } else {
    reveals.forEach(function (el) { el.classList.add('in'); });
  }

  /* ---- Forms ------------------------------------------------------------- */
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  function setStatus(form, type, msg) {
    var box = form.querySelector('.form-status');
    if (!box) return;
    box.className = 'form-status show ' + type;
    box.textContent = msg;
    box.setAttribute('role', type === 'err' ? 'alert' : 'status');
  }

  function validate(form) {
    var ok = true;
    form.querySelectorAll('[required]').forEach(function (el) {
      var wrap = el.closest('.field');
      var valid = el.value.trim() !== '';
      if (valid && el.type === 'email') valid = EMAIL_RE.test(el.value.trim());
      if (el.type === 'checkbox') valid = el.checked;
      if (wrap) wrap.classList.toggle('invalid', !valid);
      if (!valid && ok) { ok = true; }
      if (!valid) ok = false;
    });
    return ok;
  }

  function buildMailto(form, to) {
    var subjectField = form.querySelector('[name="subject"]');
    var subject = (subjectField && subjectField.value.trim()) ||
                  form.getAttribute('data-subject') || 'Website enquiry';
    var lines = [];
    form.querySelectorAll('input, select, textarea').forEach(function (el) {
      if (!el.name || el.type === 'checkbox' && !el.checked) return;
      if (el.type === 'radio' && !el.checked) return;
      if (el.type === 'hidden' || el.classList.contains('hp-field')) return;
      if (el.type === 'checkbox') { lines.push(labelFor(el) + ': Yes'); return; }
      if (el.value.trim() === '') return;
      lines.push(labelFor(el) + ': ' + el.value.trim());
    });
    return 'mailto:' + to +
      '?subject=' + encodeURIComponent('[VetSec] ' + subject) +
      '&body=' + encodeURIComponent(lines.join('\n'));
  }

  function labelFor(el) {
    var wrap = el.closest('.field');
    var lab = wrap && wrap.querySelector('label');
    return lab ? lab.textContent.replace('*', '').trim() : (el.name || 'Field');
  }

  /* Route a submission to the right recipient(s) based on the form's name,
     the service type, and the location. Falls back to the form's data-mailto. */
  function resolveRecipient(form) {
    var base = form.getAttribute('data-mailto') || 'info@vetsec.org';
    function val(sel) { var e = form.querySelector(sel); return e ? (e.value || '').trim() : ''; }
    var name = form.getAttribute('name');

    if (name === 'quote') {
      var svc = val('[name="subject"]');
      var loc = val('[name="location"]');
      if (/National Account/i.test(svc)) return 'anaccari@vetsec.com';
      if (/Guard|Mobile/i.test(svc)) {
        if (/Phoenix|Tucson/i.test(loc)) return 'mrice@vetsec.com';
        if (/Las Vegas/i.test(loc))     return 'jhenemyer@vetsec.com';
        if (/Albuquerque/i.test(loc))   return 'csilva@vetsec.com';
        return base; // Florida / Other / multi-site
      }
      // S3, Monitoring/SOC, Camera, Access Control, Not sure/multiple
      return 'sfullam@vetsec.com';
    }

    if (name === 'careers') {
      var cloc = val('[name="location"]');
      var pos  = val('[name="position"]');
      var map = {
        'Phoenix':     ['mrice@vetsec.com', 'rpercy@vetsec.com', 'kvargas@vetsec.com'],
        'Albuquerque': ['csilva@vetsec.com', 'asilva@vetsec.com'],
        'Tucson':      ['kshorter@vetsec.com', 'kclark@vetsec.com'],
        'Las Vegas':   ['jhenemyer@vetsec.com']
      };
      var list = [];
      Object.keys(map).forEach(function (k) { if (cloc.indexOf(k) > -1) list = map[k].slice(); });
      if (/\bSOC\b|operator|dispatch/i.test(pos) && list.indexOf('sfullam@vetsec.com') === -1) {
        list.push('sfullam@vetsec.com');
      }
      if (!list.length) list = [base]; // Florida / unknown -> HR default
      return list.join(',');
    }

    return base;
  }

  document.querySelectorAll('form[data-form]').forEach(function (form) {
    form.setAttribute('novalidate', '');
    // clear invalid state as the user fixes fields
    form.addEventListener('input', function (e) {
      var wrap = e.target.closest && e.target.closest('.field');
      if (wrap && wrap.classList.contains('invalid')) wrap.classList.remove('invalid');
    });

    form.addEventListener('submit', function (e) {
      e.preventDefault();

      // Honeypot — if filled, silently "succeed" without doing anything.
      var hp = form.querySelector('.hp-field');
      if (hp && hp.value.trim() !== '') {
        setStatus(form, 'ok', 'Thank you — your message has been received.');
        form.reset();
        return;
      }

      if (!validate(form)) {
        setStatus(form, 'err', 'Please complete the highlighted fields before submitting.');
        var firstBad = form.querySelector('.field.invalid input, .field.invalid textarea, .field.invalid select');
        if (firstBad) firstBad.focus();
        return;
      }

      var endpoint = form.getAttribute('data-endpoint');
      var isNetlify = form.hasAttribute('data-netlify');
      var mailto = resolveRecipient(form);
      // Record the resolved recipient on the submission so Netlify (via a
      // notification, Zapier zap, or function) can route it to the right inbox.
      var routeField = form.querySelector('[name="route_to"]');
      if (routeField) routeField.value = mailto;
      var btn = form.querySelector('button[type="submit"]');

      function busy(on) {
        if (!btn) return;
        if (on) { btn.disabled = true; btn.dataset.label = btn.textContent; btn.textContent = 'Sending…'; }
        else { btn.disabled = false; if (btn.dataset.label) btn.textContent = btn.dataset.label; }
      }
      function succeed() {
        setStatus(form, 'ok', 'Thank you — your message has been sent. We’ll be in touch soon.');
        form.reset();
      }
      function fallbackToEmail() {
        window.location.href = buildMailto(form, mailto);
        setStatus(form, 'ok', 'Opening your email app to finish sending. If nothing happens, email us at ' + mailto + '.');
      }

      // Path 1: Netlify Forms — AJAX POST (url-encoded) to the form's action.
      // On Netlify this is captured natively with zero configuration; on any
      // other host the POST fails and we fall back to email.
      if (isNetlify) {
        busy(true);
        setStatus(form, 'ok', 'Sending…');
        var body = new URLSearchParams(new FormData(form)).toString();
        fetch(form.getAttribute('action') || '/', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: body
        }).then(function (res) {
          if (res.ok) { succeed(); } else { throw new Error('Bad status ' + res.status); }
        }).catch(fallbackToEmail).finally(function () { busy(false); });
        return;
      }

      // Path 2: explicit endpoint (Formspree / Getform / your own) -> POST via fetch.
      if (endpoint && /^https?:\/\//.test(endpoint)) {
        busy(true);
        setStatus(form, 'ok', 'Sending…');
        fetch(endpoint, {
          method: 'POST',
          headers: { 'Accept': 'application/json' },
          body: new FormData(form)
        }).then(function (res) {
          if (res.ok) { succeed(); } else { throw new Error('Bad status ' + res.status); }
        }).catch(fallbackToEmail).finally(function () { busy(false); });
        return;
      }

      // Path 3: nothing configured -> mailto fallback (works with zero setup).
      fallbackToEmail();
    });
  });

  /* ---- Multi-step forms -------------------------------------------------- */
  document.querySelectorAll('form[data-multistep]').forEach(function (form) {
    var steps = Array.prototype.slice.call(form.querySelectorAll('.form-step'));
    if (!steps.length) return;
    var prevBtn = form.querySelector('[data-prev]');
    var nextBtn = form.querySelector('[data-next]');
    var submitBtn = form.querySelector('[data-submit]');
    var labelEl = form.querySelector('[data-step-label]');
    var pctEl = form.querySelector('[data-step-pct]');
    var fill = form.querySelector('.fp-fill');
    var current = 0;

    function validStep(i) {
      var ok = true;
      steps[i].querySelectorAll('input[required], select[required], textarea[required]').forEach(function (el) {
        if (el.type === 'radio' || el.type === 'checkbox') return; // handled below
        var wrap = el.closest('.field');
        var valid = el.value.trim() !== '';
        if (valid && el.type === 'email') valid = EMAIL_RE.test(el.value.trim());
        if (wrap) wrap.classList.toggle('invalid', !valid);
        if (!valid) ok = false;
      });
      steps[i].querySelectorAll('input[type=checkbox][required]').forEach(function (el) {
        var wrap = el.closest('.field');
        if (wrap) wrap.classList.toggle('invalid', !el.checked);
        if (!el.checked) ok = false;
      });
      steps[i].querySelectorAll('[data-require-one]').forEach(function (g) {
        var any = g.querySelectorAll('input:checked').length > 0;
        g.classList.toggle('invalid', !any);
        if (!any) ok = false;
      });
      return ok;
    }

    function show(i, scroll) {
      steps.forEach(function (s, idx) { s.classList.toggle('is-active', idx === i); });
      current = i;
      var pct = Math.round((i + 1) / steps.length * 100);
      if (labelEl) labelEl.textContent = 'Step ' + (i + 1) + ' of ' + steps.length;
      if (pctEl) pctEl.textContent = pct + '%';
      if (fill) fill.style.width = pct + '%';
      if (prevBtn) prevBtn.hidden = i === 0;
      if (nextBtn) nextBtn.hidden = i === steps.length - 1;
      if (submitBtn) submitBtn.hidden = i !== steps.length - 1;
      if (scroll) {
        var y = form.getBoundingClientRect().top + window.pageYOffset - 90;
        window.scrollTo({ top: y, behavior: 'smooth' });
      }
    }

    if (nextBtn) nextBtn.addEventListener('click', function () {
      if (validStep(current)) {
        if (current < steps.length - 1) show(current + 1, true);
      } else {
        var bad = steps[current].querySelector('.field.invalid input, .field.invalid select, .field.invalid textarea');
        if (bad) bad.focus();
      }
    });
    if (prevBtn) prevBtn.addEventListener('click', function () { if (current > 0) show(current - 1, true); });
    // clear invalid state on interaction within a step
    form.addEventListener('change', function (e) {
      var g = e.target.closest && e.target.closest('[data-require-one]');
      if (g) g.classList.remove('invalid');
    });
    show(0, false);
  });

  /* ---- Footer year ------------------------------------------------------- */
  var yr = document.getElementById('year');
  if (yr) yr.textContent = String(new Date().getFullYear());
})();
