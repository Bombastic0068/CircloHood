'use strict';
let db, me;
let township=defaultTownship, towerChoices=towers;
const query = new URLSearchParams(location.search);
const currentId = query.get('id');
const move = (name,id) => location.assign(route(name,id));
const replace = name => location.replace(route(name));
const errorBox = '<p class="error" role="alert"></p>';
const submit = text => `${errorBox}<button class="btn" type="submit">${text}</button>`;
const options = (items,chosen) => items.map(x=>`<option ${x===chosen?'selected':''}>${esc(x)}</option>`).join('');
const link = (name,label,id) => `<a class="text-link" href="${route(name,id)}">${esc(label)}</a>`;
const logOut = '<button type="button" class="text-link" id="logout">Log out</button>';
const dateWords = time => new Date(time).toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short',...(new Date(time).getFullYear()!==new Date().getFullYear()?{year:'numeric'}:{})});
const clockWords = time => new Date(time).toLocaleTimeString('en-GB',{hour:'numeric',minute:'2-digit',hour12:true});
const upcoming = events => events.filter(x=>x.start>Date.now()).sort((a,b)=>a.start-b.start);
const joined = item => item.members.includes(db.uid());
const memberCount = item => item.members.length+' member'+(item.members.length===1?'':'s');
function fail(e) {
  console.error(e);
  main.innerHTML=empty('Couldn’t load Circlo',niceError(e),`<a class="btn small" href="">Try again</a>`);
}
function layout(title, subtitle, html, art='neighbours') {
  main.innerHTML=`<div class="form-page"><section class="panel form-box"><img class="form-art" src="${base}assets/${art}.svg" alt=""><h1>${esc(title)}</h1><p class="sub">${esc(subtitle)}</p>${html}</section></div>`;
}
function signOutHandler(){
  if($('#logout'))$('#logout').onclick=async()=>{try { await db.logout(); move('index'); }catch(e){toast(niceError(e));}};
}
function authPage() {
  const signup=page==='signup';
  layout(signup?'Join Circlo':'Welcome back',signup?(previewMode?'Get to know the people in your township.':'Your township administrator will review your request to join.'):'Log in to see your communities and plans.',`
  ${previewMode?'<p class="demo-note">Local preview · Use a made-up email and a unique test password. This account stays in this browser.</p>':''}
  <form><label>Email address<input name="email" placeholder="you@example.com" type="email" autocomplete="email" required maxlength="254"></label>
  <label for="password">Password</label><div class="password"><input id="password" name="password" type="password" minlength="8" required maxlength="128" autocomplete="${signup?'new-password':'current-password'}" placeholder="${signup?'At least 8 characters':'Your password'}"><button id="reveal" aria-label="Show password" type="button">${icon('eye')}</button></div>
  ${!signup&&!previewMode?'<button class="text-link" type="button" id="reset">Forgot password?</button>':''}
  ${submit(signup?'Create account':'Log in')}</form>
  <div class="switch">${signup?'Already a member?':'New to Circlo?'} ${signup?link('login','Log in'):link('signup','Join Circlo')}</div>
  ${!previewMode&&!signup?'<div class="switch"><a class="text-link" href="/admin/">Administrator sign-in</a></div>':''}`);
  $('#reveal').onclick=()=>{
    const hide=$('#password').type==='text';
    $('#password').type=hide?'password':'text';
    $('#reveal').setAttribute('aria-label',hide?'Show password':'Hide password');
    $('#reveal').innerHTML=icon(hide?'eye':'eyeOff');
  };
  if($('#reset'))$('#reset').onclick=async()=>{
    const email=$('input[type=email]');
    if(!email.reportValidity())return;
    try {await db.reset(email.value.trim());toast('If the address is registered, a reset link is on its way.');}
    catch(e){errorText($('form'),niceError(e));}
  };
  submitForm($('form'),async form=>{
    await db[signup?'signup':'login'](form.get('email').trim().toLowerCase(),form.get('password'));
    replace(signup&&!previewMode?'approval':'home');
  });
}
function waitForVerifiedEmail() {
  const retry=sessionStorage.getItem('circlo.delivery');
  sessionStorage.removeItem('circlo.delivery');
  layout('Check your inbox','Open the latest Circlo email for '+db.email()+' and confirm your address. We’ll send your request to the administrator automatically.',
    `<p class="error" role="alert">${retry?'The email could not be sent. Please try again.':''}</p>
    <div class="switch"><button type="button" class="text-link" id="resend">Resend email</button>${logOut}</div>`, 'plans');
  signOutHandler();
  const resend=$('#resend'), error=$('.error');
  resend.onclick=async()=>{
    resend.disabled=true;
    try {await db.sendVerification();error.textContent='';toast('A new email is on its way.');}
    catch(e){error.textContent=niceError(e);}
    finally{resend.disabled=false;}
  };
  let busy=false, stopped=false, timer, delay=3500;
  const stop=()=>{
    stopped=true;
    clearTimeout(timer);
    window.removeEventListener('focus',refresh);
    document.removeEventListener('visibilitychange',refresh);
  };
  async function refresh(){
    if(stopped||busy||document.hidden)return;
    busy=true;
    clearTimeout(timer);
    try {
      const next=await db.access(true);
      if(next!=='verify'){
        stop();
        if(next==='login'||next==='ok')return replace(next==='login'?'login':'home');
        return approval(next);
      }
    } catch(e){error.textContent=niceError(e);}
    finally {
      busy=false;
      if(!stopped)timer=setTimeout(refresh,delay=Math.min(delay*1.5,60000));
    }
  }
  timer=setTimeout(refresh,delay);
  window.addEventListener('focus',refresh);
  document.addEventListener('visibilitychange',refresh);
  window.addEventListener('pagehide',stop,{once:true});
}
function approval(initial) {
  $('#header').innerHTML=`<div class="top wrap"><a class="brand" href="${route('index')}"><img src="${base}assets/mark.svg" alt="">Circlo</a></div>`;
  if(initial==='verify')return waitForVerifiedEmail();
  const messages={
    pending:['Request sent','Your township administrator will confirm your residency. This page updates automatically, or you can come back and log in later.'],
    rejected:['Application declined','Contact your township administrator if you think this was a mistake.'],
    suspended:['Access suspended','Your access to resident data is paused. Contact your township administrator for help.'],
    mismatch:['Account details changed','Contact your township administrator to review your sign-in address.']
  };
  let shown;
  function display(status) {
    if(status===shown)return;
    shown=status;
    if(status==='ok')return replace('home');
    if(status==='login')return replace('login');
    const content=status==='pending'?`<div class="request-progress" role="status">
        <span>${icon('check')}Request received</span>
        <span>${icon('clock')}Waiting for approval</span>
      </div>`:'';
    layout(...messages[status],content+`<div class="switch">${logOut}</div>`, 'plans');
    signOutHandler();
  }
  display(initial);
  listen('applications',db.uid(),record=>display(db.state(record)));
}
function profilePage() {
  layout(me?'My profile':'Introduce yourself','Approved neighbours can see your profile. Leave out your flat number and contact details.',`
    <form><label>Display name<input name="name" value="${esc(me?.name)}" autocomplete="nickname" maxlength="50" required placeholder="Your name"></label>
      <label>Tower<select name="tower" required><option value="">Choose your tower</option>${options(me&&!towerChoices.includes(me.tower)?[me.tower,...towerChoices]:towerChoices,me?.tower)}</select></label>
      <fieldset><legend>Interests</legend><div class="chips">${interests.map(x=>`<label class="choice"><input type="checkbox" name="interest" value="${x}" ${me?.interests.includes(x)?'checked':''}><span>${x}</span></label>`).join('')}</div></fieldset>
      <label>Bio <span class="optional">(optional)</span><textarea name="bio" maxlength="300" rows="3" placeholder="What would you like to do together?">${esc(me?.bio)}</textarea></label>
      ${submit('Save profile')}</form>
      <div class="switch">${me?link('home','My plans'):''}${previewMode&&db.uid()==='guest'?link('index','Exit preview'):logOut}</div>`);
  signOutHandler();
  submitForm($('form'),async values=>{
    const profile={name:values.get('name').trim(),tower:values.get('tower'),interests:values.getAll('interest'),bio:values.get('bio').trim()};
    if(!profile.name)throw new UserError('Please enter your name.');
    if(!profile.interests.length) throw new UserError('Choose at least one interest.');
    await db.saveProfile(profile);
    move('home');
  });
}
async function createPage(event) {
  if(!(event?township.eventsEnabled:township.groupsEnabled)){
    main.innerHTML=empty('Creation paused','Your township has temporarily paused new '+(event?'events.':'communities.'),link(event?'events':'communities','Back to list'));
    return;
  }
  const groups=event?(await db.list('communities')).filter(joined):[];
  const today=new Date();
  const minDate=new Date(today.getTime()-today.getTimezoneOffset()*60000).toISOString().slice(0,10);
  layout(event?'Host an event':'Start a community',event?'Pick a shared space in the township. Your spot as host is included.':'Give neighbours a place to share an interest.',`<form>
    <label>${event?'Event title':'Community name'}<input name="title" maxlength="70" required placeholder="${event?'Sunday morning ride':'Weekend cyclists'}"></label>
    ${event?`<div class="pair"><label>Date<input type="date" name="day" min="${minDate}" required></label><label>Time<input type="time" name="time" required></label></div>
      <label>Location<input name="location" required maxlength="90" placeholder="e.g. Clubhouse courtyard"></label>
      <label>Capacity, including you<input name="capacity" min="2" max="500" type="number" step="1" required value="10"></label>
      <label>Community <span class="optional">(optional)</span><select name="community"><option value="">Open to all residents</option>
      ${groups.map(g=>`<option value="${esc(g.id)}" ${g.id===query.get('group')?'selected':''}>${esc(g.title)}</option>`).join('')}</select></label>`:
      `<label>Category<select required name="category"><option value="">Select a category</option>${options(Object.keys(categories))}</select></label>`}
    <label>Description<textarea name="description" maxlength="600" placeholder="What should neighbours know?" rows="4" required></textarea></label>
    ${submit(event?'Create event':'Create community')}</form><div class="switch">${link(event?'events':'communities','Cancel')}</div>`,event?'plans':'clubs');
  submitForm($('form'),async inputs=>{
    const f=Object.fromEntries(inputs);
    const data={title:f.title.trim(),description:f.description.trim()};
    if(!data.title||!data.description)throw new UserError('Add a title and description.');
    if(event){
      Object.assign(data,{start:new Date(f.day+'T'+f.time).getTime(),location:f.location.trim(),capacity:Number(f.capacity),community:f.community});
      if(!data.location)throw new UserError('Choose a meeting place.');
      if(!Number.isFinite(data.start)||data.start<=Date.now())throw new UserError('Choose a future date and time.');
    }else data.category=f.category;
    const id=await db.create(event?'events':'communities',data);
    move(event?'event':'community',id);
  });
}
function openReport(type,id) {
  const dialog=modal('Report a concern',`<p class="sub">${previewMode?'Preview reports stay in this browser.':'Only the township moderation team can read reports.'}</p>
    <form><label>Reason<select required name="reason">${options(['Safety concern','Spam','Harassment','Other'])}</select></label>
    <label>Details<textarea name="details" placeholder="What happened?" maxlength="600" rows="4"></textarea></label>
    ${submit(previewMode?'Save sample report':'Send report')}</form>`);
  submitForm(dialog.querySelector('form'),async values=>{
    await db.report({type,target:id,reason:values.get('reason'),details:values.get('details').trim()});
    dialog.close();
    toast(previewMode?'Sample report saved in this browser.':'Report sent to the moderation team.');
  });
}

function tags(user) {
  return `<div class="chips">${user.interests.map(x=>`<span class="tag ${me.interests.includes(x)?'leaf':''}">${esc(x)}</span>`).join('')}</div>`;
}
function personCard(user) {
  return `<a class="panel tile" href="${route('person',user.id)}">
    <div class="inline">${avatar(user)}<div><h3>${esc(user.name)}</h3><span class="meta">${esc(user.tower)}</span></div></div>
    <p>${esc(user.bio)}</p>${tags(user)}</a>`;
}
function groupMark(g) {
  return `<div class="stamp ${colours[Object.keys(categories).indexOf(g.category)%5]}">${icon(categories[g.category])}</div>`;
}
function joinButton(type,x,compact=false){
  const event=type==='events', going=joined(x);
  if(event&&x.start<=Date.now())return '<strong>Started</strong>';
  if(x.owner===db.uid())return `<span class="tag leaf">${icon('check')} ${event?'Hosting':'Organiser'}</span>`;
  const full=event&&!going&&x.members.length>=x.capacity;
  const label=going?(compact?(event?'Going':'Joined'):event?'Leave event':'Leave community'):full?'Full':compact?'Join':event?'Reserve a spot':'Join community';
  return `<button type="button" class="btn ${compact?'small':''} ${going||full?'outline':''}" data-type="${type}" data-id="${esc(x.id)}" data-join="${!going}" ${full?'disabled':''}>${going&&compact?icon('check'):''}${label}</button>`;
}
function groupCard(g){
  return `<article class="panel tile"><div class="inline">${groupMark(g)}<span class="meta">${esc(g.category)}</span></div>
    <h3><a class="stretch" href="${route('community',g.id)}">${esc(g.title)}</a></h3><p>${esc(g.description)}</p>
    <div class="card-foot inline"><span class="meta">${icon('communities')}${memberCount(g)}</span>${joinButton('communities',g,true)}</div></article>`;
}
function spots(item) {
  return `<div class="spots"><strong>${item.members.length}/${item.capacity} spots</strong><progress value="${item.members.length}" max="${item.capacity}" aria-label="Spots taken"></progress></div>`;
}
function eventCard(x){
  return `<article class="panel tile"><div class="meta date">${icon('events')}${dateWords(x.start)} · ${clockWords(x.start)}</div>
    <h3><a class="stretch" href="${route('event',x.id)}">${esc(x.title)}</a></h3>
    <span class="meta">${icon('pin')}${esc(x.location)}</span>
    <div class="card-foot inline">${spots(x)}${joinButton('events',x,true)}</div></article>`;
}
function grid(items,card,noItems){
  return items.length?`<div class="grid">${items.map(card).join('')}</div>`:noItems;
}
function listen(type,id,paint) {
  const unsubscribe=db.watch(type,id,paint,fail);
  window.addEventListener('pagehide',unsubscribe,{once:true});
}
function wireButtons(paint) {
  main.onclick=async e=>{
    const b=e.target.closest('[data-join]');
    if(!b||b.disabled)return;
    const {type,id,join}=b.dataset;
    const joining=join==='true';
    const run=async()=>{
      b.disabled=true;
      b.classList.add('busy');
      try{
        const members=await db.membership(type,id,joining);
        await paint(type,id,members);
        toast(joining?(type==='events'?'Your spot is reserved.':'Community joined.'):(type==='events'?'Your spot is free again.':'You left the community.'));
      }catch(err){toast(niceError(err));}
      finally{b.disabled=false;b.classList.remove('busy');}
    };
    if(joining) return run();
    const dialog=modal(type==='events'?'Leave this event?':'Leave this community?',`<p class="sub">${type==='events'?'Your spot will be available to another neighbour.':'You can join again at any time.'}</p><div class="actions"><button class="btn" id="stay">Stay</button><button class="btn outline" id="leave">Leave</button></div>`);
    $('#stay').onclick=()=>dialog.close();
    $('#leave').onclick=()=>{ dialog.close(); run(); };
  };
}
const sectionInfo={
  communities:['Communities','Find a group or start one around something you love.','Create community','clubs'],
  events:['Events','Make plans with neighbours around your township.','Create event','plans'],
  people:['People','Find neighbours who share your interests.','','neighbours']
};
function intro(section) {
  const [title,subtitle,button,art]=sectionInfo[section];
  return `<div class="section-head"><div><h1>${title}</h1><p>${subtitle}</p></div>
  <img src="${base}assets/${art}.svg" alt="">
  ${button?(section==='events'?township.eventsEnabled:township.groupsEnabled)?`<a class="btn" href="${route(section==='events'?'create-event':'create-community')}">${icon('plus')} ${button}</a>`:'<span class="tag">Creation paused</span>':''}</div>`;
}
async function directory(){
  const people=page==='people', events=page==='events', type=people?'users':page;
  const filters=people?['All',...interests]:events?['Upcoming','Going','Hosting']:['All','Joined',...Object.keys(categories)];
  let filter=people&&interests.includes(query.get('interest'))?query.get('interest'):filters[0], records=[], serial=0;
  main.innerHTML=`<div class="wrap content">${intro(page)}
    <div class="search">${icon('search')}<input type="search" autocomplete="off" aria-label="Search ${page}" placeholder="Search ${people?'neighbours':page}"></div>
    <div class="chips filters" aria-label="Filter ${page}">${filters.map(f=>`<button class="chip" aria-pressed="${f===filter}" data-filter="${f}">${f}</button>`).join('')}</div>
    <div id="results" aria-live="polite"><div class="loader" role="status" aria-label="Loading"></div></div></div>`;
  function paint(){
    const q=$('.search input').value.trim().toLowerCase();
    let data=events?upcoming(records):records;
    data=data.filter(x=>{
      if(people&&x.id===me.id)return false;
      if((filter==='Joined'||filter==='Going')&&!joined(x))return false;
      if(filter==='Hosting'&&x.owner!==me.id)return false;
      if(type==='communities'&&filter!=='All'&&filter!=='Joined'&&filter!==x.category)return false;
      return [x.title,x.category,x.name,x.tower,x.interests?.join(' '),x.location,x.description].join(' ').toLowerCase().includes(q);
    });
    const filtering=!!q||filter!==filters[0];
    $('#results').innerHTML=grid(data,people?personCard:events?eventCard:groupCard,filtering?
      empty('No matches','Try another search or filter.','<button class="btn small outline" id="clear">Clear filters</button>'):
      empty(people?'No neighbours yet':events?'No upcoming events':'No communities yet',people?'New profiles will appear here.':events?'Be the first to host a meetup.':'Start a group for something you love.'));
    if($('#clear'))$('#clear').onclick=()=>{$('.search input').value='';$('.chip').click();};
  }
  async function refresh(){
    const request=++serial;
    try{
      const rows=await db.list(type,people&&filter!=='All'?filter:null);
      if(request===serial){records=rows;paint();}
    }catch(e){if(request===serial)fail(e);}
  }
  $('.filters').onclick=e=>{
    const b=e.target.closest('[data-filter]');
    if(!b)return;
    filter=b.dataset.filter;
    document.querySelectorAll('.chip').forEach(c=>c.setAttribute('aria-pressed',c===b));
    if(people)refresh();else paint();
  };
  $('.search input').oninput=paint;
  await refresh();
  if(!people)listen(type,null,data=>{records=data;paint();});
  wireButtons((type,id,members)=>{
    const row=records.find(x=>x.id===id);
    if(row && previewMode)row.members=members;
    paint();
  });
}
async function home(){
  const [communities,events]=await Promise.all([db.list('communities'),db.list('events')]);
  function paint(){
    main.innerHTML=`<div class="wrap content"><div class="section-head"><div><h1>Hello, ${esc(me.name.split(' ')[0])}</h1><p>Your plans and communities, all in one place.</p></div><img src="${base}assets/neighbours.svg" alt=""></div>
      <div class="bar"><h2>Upcoming plans</h2>${link('events','All events')}</div>
      ${grid(upcoming(events.filter(joined)),eventCard,empty('No plans yet','Save a spot at a meetup to see it here.',link('events','Explore events')))}
      <div class="bar"><h2>My communities</h2>${link('communities','All groups')}</div>
      ${grid(communities.filter(joined),groupCard,empty('Find your first group','Get to know neighbours who enjoy the same things.',link('communities','Browse communities')))}
      <div class="bar"><h2>Neighbours</h2>${link('people','Meet people')}</div>
      <div class="chips">${me.interests.map(i=>`<a class="chip" href="${route('people')}?interest=${encodeURIComponent(i)}">${esc(i)}</a>`).join('')}</div></div>`;
  }
  paint();
  wireButtons((type,id,members)=>{(type==='events'?events:communities).find(x=>x.id===id).members=members;paint();});
}


async function detail(){
  const event=page==='event', person=page==='person';
  const type=event?'events':person?'users':'communities', back=person?'people':type;
  const missing=()=>{main.innerHTML=empty('Listing unavailable','This page may have been removed.',link(back,'Back to '+back));};
  if(!idValid(currentId))return missing();
  const target=await db.read(type,currentId);
  if(!target)return missing();
  const [neighbours,related]=await Promise.all([
    person?Promise.resolve([]):db.list('users'),
    event?(target.community?db.read('communities',target.community):Promise.resolve(null)):db.list(person?'communities':'events')
  ]);
  const users=new Map(neighbours.map(u=>[u.id,u]));
  const neighboursById=item=>item.members.map(id=>{
    const user=users.get(id);
    return user?`<a class="resident inline" href="${route(id===me.id?'profile':'person',id===me.id?null:id)}">${avatar(user)}
    <div><strong>${esc(user.name)}</strong><span class="meta">${esc(user.tower)}${id===item.owner?' · Organiser':''}</span></div></a>`:'';
  }).join('');
  let row=target;
  function paint(){
    if(!row)return missing();
    const owner=users.get(row.owner);
    document.title=(row.title||row.name)+' · Circlo';
    const specific=person?`${avatar(row)}<h1>${esc(row.name)}</h1><div class="meta">${icon('pin')}${esc(row.tower)}</div>${tags(row)}<p class="copy">${esc(row.bio)}</p>`:
    `<div class="inline">${event?`<div class="stamp leaf">${icon('events')}</div>Event`:groupMark(row)+esc(row.category)}</div>
      <h1>${esc(row.title)}</h1>
      ${event?`<div class="meta date">${icon('clock')}${dateWords(row.start)} · ${clockWords(row.start)}</div>
        <div class="meta">${icon('pin')}${esc(row.location)}</div>
        ${related?link('community',related.title,related.id):''}`:''}
      <p class="copy">${esc(row.description)}</p>
      ${owner?`<div class="meta">Organised by ${esc(owner.name)}</div>`:''}
      <div class="row-actions">${event?spots(row):`<span class="meta">${icon('communities')}${memberCount(row)}</span>`}${joinButton(type,row)}</div>`;
    let below='';
    if(!event){
      const groups=person?related.filter(x=>x.members.includes(row.id)):upcoming(related.filter(x=>x.community===row.id));
      below=`<div class="bar"><h2>${person?'Communities':'Upcoming events'}</h2>
        ${!person&&joined(row)&&township.eventsEnabled?`<a class="text-link" href="${route('create-event')}?group=${encodeURIComponent(row.id)}">Create event</a>`:''}</div>
        ${grid(groups,person?groupCard:eventCard,empty(person?'No groups yet':'No upcoming meetups',person?'Joined groups will appear here.':'New events for this group will appear here.'))}`;
    }
    main.innerHTML=`<div class="wrap content">${link(back,'All '+back)}<div class="detail ${person?'solo':''}"><article class="panel info">${specific}
      ${(row.owner||row.id)!==me.id?`<button class="report inline">${icon('flag')} Report</button>`:''}</article>
      ${person?'':`<section class="panel members"><h2>${event?'Going':'Members'} (${row.members.length})</h2>${neighboursById(row)}</section>`}</div>${below}</div>`;
    if($('.report'))$('.report').onclick=()=>openReport(type,currentId);
  }
  paint();
  if(!person)listen(type,currentId,async value=>{
    if(value)for(const id of value.members)if(!users.has(id)){
      try{const person=await db.read('users',id);if(person)users.set(id,person);}catch(e){fail(e);return;}
    }
    row=value; paint();
  });
  wireButtons((collection,id,members)=>{
    const listing=collection===type?row:related.find(x=>x.id===id);
    if(listing)listing.members=members;
    paint();
  });
}
async function start(){
  navigation();
  if(page==='index'){
    $('#shield').innerHTML=icon('shield');
    $('#explore').insertAdjacentHTML('afterbegin',icon('compass'));
    if(!localPreview)$('#explore').href=route('communities')+'?preview=1';
  }
  db=previewMode?previewData():await firebaseData();
  const guest=previewMode&&db.uid()==='guest';
  if(['signup','login'].includes(page)&&(!db.uid()||guest))return authPage();
  if(page==='index'&&(!db.uid()||guest))return;
  if(!db.uid())return replace('login');
  const state=await db.access(page==='approval');
  if(state!=='ok'){
    if(page==='approval')return approval(state);
    return replace('approval');
  }
  me=await db.read('users',db.uid());
  if(!me&&page!=='profile')return replace('profile');
  if(['signup','login','approval'].includes(page))return replace('home');
  navigation(me,guest);
  if(!previewMode && page!=='index'){
    const [settings,buildings]=await Promise.all([db.read('settings','township'),page==='profile'?db.read('settings','towers'):null]);
    if(settings)township=settings;
    if(buildings)towerChoices=buildings.names;
    if(township.name!=='Circlo'||township.announcement)$('#header').insertAdjacentHTML('afterend',`<aside class="preview" style="overflow-wrap:anywhere"><strong>${esc(township.name)}</strong> ${esc(township.announcement)}</aside>`);
    listen('applications',db.uid(),record=>{if(!record?.approved)replace('approval');});
  }
  if(page==='index'){
    $('#hero-actions').innerHTML=`<a class="btn orange" href="${route('home')}">My plans</a><a class="btn outline" href="${route('communities')}">Explore groups</a>`;
    return;
  }
  if(previewMode)$('#header').insertAdjacentHTML('afterend',`<aside class="preview">${guest?'Guest preview':'Local preview'} · Sample data saved locally</aside>`);
  if(page==='profile')return profilePage();
  if(page==='home')return home();
  if(page.startsWith('create-'))return createPage(page==='create-event');
  if(sectionInfo[page])return directory();
  return detail();
}
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
start().catch(e=>{
  if(page!=='index')fail(e);
  else console.error(e);
});
