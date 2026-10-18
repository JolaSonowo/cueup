/* Cueup: the report dialog for mixes, comments, profiles and events. */
import { api } from './api.js';
import { $, openModal, closeModal, toast, requireAuth } from './ui.js';

const WHAT = { mix: 'this mix', comment: 'this comment', user: 'this profile', event: 'this event' };
const REASONS = [
  ['spam', 'Spam', 'Ads, scams or the same thing posted over and over'],
  ['abuse', 'Harassment or hate', 'Attacks someone or a group of people'],
  ['sexual', 'Sexual or violent content', 'Explicit or graphic material'],
  ['impersonation', 'Pretending to be someone else', 'Using another DJ or person’s name or photos'],
  ['copyright', 'Copyright', 'You own rights in the music and didn’t allow this'],
  ['other', 'Something else', ''],
];

export function openReport(kind, id) {
  if (!requireAuth('Report something')) return;
  openModal(`<form class="modal-body report" id="report-form">
    <h2>Report ${WHAT[kind] || 'this'}</h2>
    <p class="dim small">Reports are private. The person won’t know who sent it.</p>
    <div class="report-reasons" role="radiogroup">
      ${REASONS.filter(([k]) => k !== 'copyright' || kind === 'mix').map(([k, label, hint]) => `<label class="report-reason"><input type="radio" name="reason" value="${k}" required><span><b>${label}</b>${hint ? `<small class="dim">${hint}</small>` : ''}</span></label>`).join('')}
    </div>
    <p class="copyright-note dim small" hidden>Rights holders can also send a formal notice through our <a class="link" href="/copyright">copyright form</a>, which doesn’t need an account.</p>
    <label class="field"><span>Anything else we should know? <span class="dim">(optional)</span></span><textarea name="details" rows="3" maxlength="1000"></textarea></label>
    <p class="form-error" hidden></p>
    <div class="cta-row"><button type="button" class="btn" data-modal-close>Cancel</button><button class="btn primary" type="submit">Send report</button></div>
  </form>`);
  const form = $('#report-form');
  form.addEventListener('change', () => { $('.copyright-note', form).hidden = form.reason.value !== 'copyright'; });
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const err = $('.form-error', form);
    err.hidden = true;
    try {
      await api('/api/reports', { method: 'POST', body: { kind, id, reason: form.reason.value, details: form.details.value } });
      closeModal();
      toast('Thanks. We’ll take a look.');
    } catch (x) { err.textContent = x.message; err.hidden = false; }
  });
}
