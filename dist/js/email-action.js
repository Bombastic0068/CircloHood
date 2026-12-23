'use strict';
// Remove the single-use code from this history entry. Never forward or store it.
const actionParams = new URLSearchParams(location.search);
let forAdmin = actionParams.get('from') === 'admin';
if (location.search || location.hash) history.replaceState(null, '', location.pathname + (forAdmin ? '?from=admin' : ''));
window.addEventListener('pagehide', () => main.replaceChildren());
window.addEventListener('pageshow', e => { if (e.persisted) location.reload(); });

function panel(title, message, content) {
  document.title = title + ' · Circlo';
  main.innerHTML = `<section class="panel form-box">
    <img class="form-art" src="/assets/neighbours.svg" alt="">
    <h1>${esc(title)}</h1><p class="sub">${esc(message)}</p>${content}</section>`;
}
function signInLinks() {
  const admin = '<a class="text-link" href="/admin/">Administrator sign-in</a>';
  const resident = '<a class="text-link" href="/pages/login.html">Resident login</a>';
  return '<div class="switch">' + (forAdmin ? admin + resident : resident + admin) + '</div>';
}
function tryAgain() {
  const href = forAdmin ? '/account/?from=admin' : '/account/';
  return `<div class="switch"><a class="btn small" href="${href}">Try another link</a></div>` + signInLinks();
}
function linkError(missing = false) {
  panel(missing ? 'This link is incomplete' : 'This link is no longer valid',
    'Use the newest email from Circlo. If you already verified, return to the original tab and check your access. Otherwise sign in and request a new link. For a password reset, choose Forgot password?',
    tryAgain());
}
function expired(e) {
  return ['auth/invalid-action-code','auth/expired-action-code','auth/user-disabled','auth/user-not-found'].includes(e.code);
}

function oneCode(params) {
  return params.getAll('oobCode').length === 1 && params.get('oobCode');
}
function manualEntry() {
  panel('Check your email link',
    'In your newest Circlo email, right-click or press and hold the link. Choose Copy Link, then paste it below. Keep the link private.',
    `<form autocomplete="off">
      <label>Link from your Circlo email<input id="email-link" type="text" inputmode="url" placeholder="Paste the full link" autocapitalize="none" autocorrect="off" spellcheck="false" autocomplete="off" maxlength="4096" required></label>
      <p class="error" role="alert"></p>
      <button class="btn" type="submit">Check link</button>
    </form>${signInLinks()}`);
  const field = $('#email-link');
  submitForm($('form'), async () => {
    let url;
    try { url = new URL(field.value.trim().replaceAll('&amp;', '&')); } catch {}
    field.value = '';
    const invalid = () => errorText($('form'), 'Copy the complete Circlo link directly from your email.');
    if (!url || url.username || url.password || !oneCode(url.searchParams)) return invalid();
    const api = await emailService();
    const project = api.session.app.options.projectId;
    const trusted = useEmulators
      ? url.origin === 'http://127.0.0.1:9099' && url.pathname === '/emulator/action'
      : [`https://${project}.firebaseapp.com`,`https://${project}.web.app`].includes(url.origin)
        && ['/__/auth/action','/account/'].includes(url.pathname);
    if (!trusted) return invalid();
    // Never navigate to the pasted URL. Only the one-time code goes to Firebase.
    await startEmailAction(url.searchParams);
  });
}
let service;
async function emailService() {
  if (!service) service = await connectFirebase(true);
  return service;
}
async function startEmailAction(params) {
  const code = oneCode(params);
  forAdmin = forAdmin || params.get('continueUrl') === location.origin + '/admin/';
  if (!code || localPreview) return linkError(true);
  try {
    const {session,auth} = await emailService();
    // Trust the action and address returned by our own Firebase project.
    // Mail clients can drop the mode or API key from the URL.
    const info = await auth.checkActionCode(session, code);
    const email = info.data.email;
    const actions = {
      VERIFY_EMAIL: ['Verify your email', 'Confirm ' + email + ' for your Circlo account. Only continue if you created this account.', 'Verify email'],
      PASSWORD_RESET: ['Choose a new password', 'Reset the Circlo password for ' + email + '.', 'Save new password'],
      RECOVER_EMAIL: ['Restore your email', 'Restore ' + email + ' as your Circlo sign-in address.', 'Restore email'],
      VERIFY_AND_CHANGE_EMAIL: ['Change your email', 'Confirm ' + email + ' as your new Circlo sign-in address.', 'Confirm change']
    };
    if (!email || !Object.hasOwn(actions, info.operation)) return linkError();
    const [title, body, label] = actions[info.operation];
    const reset = info.operation === 'PASSWORD_RESET';
    const fields = reset ? `
      <label>New password<input name="password" type="password" minlength="12" maxlength="128" placeholder="At least 12 characters" autocomplete="new-password" required></label>
      <label>Confirm password<input name="confirm" type="password" minlength="12" maxlength="128" autocomplete="new-password" required></label>` : '';
    panel(title, body, `<form>${fields}<p class="error" role="alert"></p>
      <button type="submit" class="btn">${esc(label)}</button></form>`);
    // Opening an email or fetching a link preview must never consume the code.
    submitForm($('form'), async values => {
      try {
        if (reset) {
          if (values.get('password') !== values.get('confirm')) {
            errorText($('form'), 'The two passwords must match.');
            return;
          }
          await auth.confirmPasswordReset(session, code, values.get('password'));
        } else {
          await auth.applyActionCode(session, code);
        }
        if (info.operation === 'VERIFY_EMAIL') {
          const message = forAdmin
            ? 'Return to your original Circlo Admin tab and select Check access. If you closed it, sign in again.'
            : 'Return to your Circlo tab and select Check status to request resident approval. If you closed it, sign in again.';
          panel('Email verified', message, signInLinks());
        } else if (reset) {
          panel('Password updated', 'You can sign in with your new Circlo password.', signInLinks());
        } else {
          panel('Email updated', 'Sign in again. If you did not request the original change, choose Forgot password? to secure your account.', signInLinks());
        }
      } catch (e) {
        if (expired(e)) return linkError();
        throw e;
      }
    });
  } catch (e) {
    if (expired(e)) return linkError();
    panel('Couldn’t check the link', 'Check your connection and try the link again.', tryAgain());
  }
}
if (localPreview) linkError(true);
else if (actionParams.has('oobCode') || actionParams.has('mode')) startEmailAction(actionParams);
else manualEntry();
