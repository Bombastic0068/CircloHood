'use strict';
const page = document.body.dataset.page;
const base = page === 'index' ? '' : '../';
const $ = s => document.querySelector(s);
const main = $('#main');
const route = (name, id) => base + (name === 'index' ? 'index.html' : 'pages/' + name + '.html') + (id ? '?id=' + encodeURIComponent(id) : '');
const esc = str => String(str ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
const marks = {
  home:'M3 10 12 3l9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z',
  communities:'M14 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2M12 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M16 3a4 4 0 0 1 0 8M17 14q5 1 5 6',
  events:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M7 3v4m10-4v4M3 10h18m-13 5h1m3 0h1',
  people:'M15.5 7.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0M6 21v-1a6 6 0 0 1 12 0v1M19 6a3 3 0 0 1 0 6m1 3q3 1 3 4M5 6a3 3 0 0 0 0 6m-1 3q-3 1-3 4',
  profile:'M16 8A4 4 0 1 1 8 8a4 4 0 0 1 8 0M4 21a8 7 0 0 1 16 0',
  compass:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M16.5 7.5l-3 6-6 3 3-6Z',
  check:'M4 12l5 5 11-11', plus:'M5 12h14M12 5v14', close:'M5 5l14 14M5 19 19 5',
  shield:'M12 2l8 3v6q0 7-8 11-8-4-8-11V5zM8 12l3 3 5-6',
  flag:'M5 22V4q4-3 8-1t7 0v11q-3 2-7 0t-8 1',
  pin:'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0M15 15l6 6',
  eye:'M2 12q10-16 20 0Q12 28 2 12M15 12a3 3 0 1 0-6 0 3 3 0 0 0 6 0',
  eyeOff:'M3 3l18 18M9 5q7-2 13 7l-3 4M5 8l-3 4q6 9 14 6',
  clock:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M12 6v6l4 2',
  book:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  leaf:'M5 18C-1 3 12 7 20 2q3 22-15 16M3 21l12-11',
  music:'M10 17V5l11-2v12M10 17a4 3 0 1 1-8 0 4 3 0 0 1 8 0M21 15a4 3 0 1 1-8 0 4 3 0 0 1 8 0',
  palette:'M12 22a10 10 0 1 1 10-10q0 4-5 4h-3q-2 0-1 3 1 3-1 3M7 11h.6M10 7h.6m4.4 0h.6M17 11h.6',
  ball:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M5 5l14 14M5 19 19 5M2 10q10 2 12 12M10 2q2 10 12 12',
  game:'M8 6h8q4 0 5 6l1 5q-1 5-6-1H8q-5 6-6 1l1-5q1-6 5-6M6 11h4M8 9v4m7-2h.5m2.5-1h.5',
  coffee:'M3 7h14v7q0 5-5 5H8q-5 0-5-5ZM17 8h2a3 3 0 0 1 0 6h-2M6 2v1M10 2v1M14 2v1',
  laptop:'M4 17V5h16v12M2 19h20M10 9l-2 2 2 2M14 9l2 2-2 2',
  heart:'M12 21 3 12C-2 4 8 0 12 7c4-7 14-3 9 5z'
};
const icon = name => `<svg aria-hidden="true" class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="${marks[name]}"/></svg>`;
function navigation(me,guest=false) {
  const current = {index:'home',community:'communities','create-community':'communities',event:'events','create-event':'events',person:'people'}[page] || page;
  const tabs = {home:'Home',communities:'Communities',events:'Events',people:'People'};
  const links = Object.entries(tabs).map(([name,text])=>`<a ${name===current?'aria-current="page"':''} href="${route(name==='home'&&!me?'index':name)}">${icon(name)}${text}</a>`).join('');
  const profile = me ? `<a class="my-link" href="${route('profile')}">${avatar(me)}<span>My profile</span></a>` : '';
  $('#header').innerHTML = `<div class="top wrap"><a class="brand" href="${route('index')}"><img src="${base}assets/mark.svg" alt="">Circlo</a>
      <nav aria-label="Main">${links}${me?`<a class="mobile" href="${route('profile')}" ${page==='profile'?'aria-current="page"':''}>${icon('profile')}Profile</a>`:''}</nav>
      <div class="account">${me ? (guest?`<a class="login" href="${route('signup')}">Join Circlo</a>`:'')+profile
        : `<a class="login" href="${route('login')}">Log in</a><a class="btn small" href="${route('signup')}">Join Circlo</a>`}</div></div>`;
}
const colours = ['butter','leaf','lilac','peach','sky'];
function avatar(user) {
  const initials = user.name.trim().split(/\s+/).slice(0,2).map(n => Array.from(n)[0]).join('').toUpperCase();
  return `<span class="avatar ${colours[user.name.charCodeAt(0)%5]}" aria-hidden="true">${esc(initials)}</span>`;
}
function toast(text) {
  const box = $('#notice');
  box.textContent = text;
  clearTimeout(toast.timeout);
  toast.timeout = setTimeout(()=>box.textContent='',3800);
}
function niceError(e) {
  const messages = {
    'auth/email-already-in-use':'An account already uses this email. Try logging in.',
    'auth/invalid-credential':'Check your email and password and try again.',
    'auth/invalid-email':'Enter a valid email address.',
    'auth/weak-password':'Please choose a stronger password.',
    'auth/too-many-requests':'Too many tries. Please wait a few minutes.',
    'auth/network-request-failed':'Check your connection and try again.',
    'permission-denied':'Access denied. Please check your residency approval.',
    'unavailable':'You appear to be offline. Please reconnect and try again.'
  };
  return messages[e.code] || (e instanceof UserError ? e.message : 'Something went wrong. Please try again.');
}
function errorText(form,text='') { form.querySelector('.error').textContent = text; }
function submitForm(form, action) {
  form.addEventListener('submit',async e=>{
    e.preventDefault();
    const button = form.querySelector('[type=submit]');
    if(button.disabled)return;
    button.disabled=true;
    button.classList.add('busy');
    errorText(form);
    try { await action(new FormData(form)); }
    catch(e) { errorText(form,niceError(e)); }
    finally { button.disabled=false; button.classList.remove('busy'); }
  });
}
function empty(title, body, action='') {
  return `<div class="empty"><h2>${esc(title)}</h2><p>${esc(body)}</p>${action}</div>`;
}
function modal(title,html) {
  const dialog=$('#dialog');
  dialog.innerHTML=`<button class="close" aria-label="Close">${icon('close')}</button><h2 id="dialog-title">${esc(title)}</h2>${html}`;
  dialog.querySelector('.close').onclick=()=>dialog.close();
  dialog.showModal();
  return dialog;
}
