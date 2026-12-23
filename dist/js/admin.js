'use strict';
Object.assign(marks,{
  towers:'M3 21V4h11v17M2 21h20M14 9h7v12M7 8h.5m3 0h.5M7 12h.5m3 0h.5M7 16h.5m3 0h.5M17 13h.5M17 17h.5',
  settings:'M3 6h5m4 0h9M3 12h11m4 0h3M3 18h3m4 0h11M12 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0M18 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0M10 18a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
  overview:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z'
});
const sections={
  overview:['Overview','overview'], residents:['Residents','people'],
  communities:['Communities','communities'],events:['Events','events'],
  reports:['Reports','flag'],towers:['Towers','towers'],settings:['Settings','settings']
};
const errorLine='<p class="error" role="alert"></p>';
const save=(title,danger=false)=>`${errorLine}<button type="submit" class="btn ${danger?'danger':''}">${esc(title)}</button>`;
const data={};
const streams=[];
const dateFmt=(stamp,time=false)=>stamp?.toDate?stamp.toDate().toLocaleString('en-IN',{day:'numeric',month:'short',year:'numeric',...(time?{hour:'numeric',minute:'2-digit'}:{})}):'—';
const list=name=>data[name]||[];
const one=(name,id)=>list(name).find(x=>x.id===id);
const config=()=>data.township||defaultTownship;
const buildingNames=()=>data.towers?.names||towers;
const status=x=>x?.status||(x?.approved?'approved':'pending');
const fullName=id=>one('users',id)?.name||one('applications',id)?.email||'Unavailable resident';
const pill=s=>`<span class="state ${esc(s)}">${esc(s)}</span>`;
const btn=(action,label,id='',style='')=>`<button type="button" class="btn small ${style}" data-action="${action}" data-id="${esc(id)}">${esc(label)}</button>`;
const viewLink=(name,label,filter='')=>`<button class="text-link" data-view="${name}" data-filter="${filter}">${esc(label)}</button>`;
const blank=(title,detail='')=>`<div class="nothing">${icon('check')}<strong>${esc(title)}</strong>${detail?`<p>${esc(detail)}</p>`:''}</div>`;
const input=(key,label,v,max,kind='text')=>`<label>${label}<input name="${key}" type="${kind}" maxlength="${max}" value="${esc(v)}" required></label>`;
const textarea=(key,label,v,max)=>`<label>${label}<textarea name="${key}" rows="3" maxlength="${max}">${esc(v)}</textarea></label>`;
let api, userId, section='overview', filter='', search='', ready=false, timer, epoch=0, minute;
const ref=(c,id)=>api.store.doc(api.db,c,id);
function authPanel(body){
  main.innerHTML=`<section class="welcome wrap"><div class="park"><div><img src="/assets/mark.svg" alt=""><h2>Behind every<br>good neighbourhood.</h2></div></div><article class="access">${body}</article></section>`;
}
function signIn(setup=false,note=''){
  $('#exit').hidden=true;
  authPanel(`<div class="eyeline">${icon('shield')} Administrator access</div>
    <h1>${setup?'Set up your login':'Welcome back'}</h1>
    <p class="sub">${setup?'Use the email registered for your township administrator. Choose a new Circlo password.':'Sign in with your verified administrator email and Circlo password.'}</p>
    <form>
    <label>Email address<input required type="email" name="email" placeholder="you@example.com" autocomplete="email" maxlength="254"></label>
    <div><label for="password">Circlo password</label><div class="password"><input required id="password" name="password" type="password" placeholder="${setup?'At least 12 characters':'Your Circlo password'}" minlength="${setup?12:8}" maxlength="128" autocomplete="${setup?'new-password':'current-password'}"><button type="button" id="reveal" aria-label="Show password">${icon('eye')}</button></div></div>
    ${!setup?'<button type="button" class="text-link" id="reset">Forgot password?</button>':''}
    ${save(setup?'Create login':'Sign in')}</form>
    <div class="switch"><button class="text-link" id="switch">${setup?'Already have a Circlo account? Sign in':'First time? Set up your login'}</button></div>`);
  const form=$('form'), {session,auth}=api;
  if(note)errorText(form,note);
  $('#switch').onclick=()=>signIn(!setup);
  $('#reveal').onclick=()=>{
    const hidden=$('#password').type==='password';
    $('#password').type=hidden?'text':'password';
    $('#reveal').setAttribute('aria-label',hidden?'Hide password':'Show password');
    $('#reveal').innerHTML=icon(hidden?'eyeOff':'eye');
  };
  if($('#reset'))$('#reset').onclick=async()=>{
    if(!form.email.reportValidity())return;
    try{await auth.sendPasswordResetEmail(session,form.email.value.trim(),emailActionSettings(true));toast('If registered, check your inbox for a reset link.');}
    catch(e){errorText(form,niceError(e));}
  };
  submitForm(form,async v=>{
    const email=v.get('email').trim().toLowerCase(), password=v.get('password');
    const login=setup?auth.createUserWithEmailAndPassword:auth.signInWithEmailAndPassword;
    const {user}=await login(session,email,password);
    if(!user.emailVerified){
      await verification(user,setup);
      return;
    }
    await authorize();
  });
}
async function verification(user,sendNow){
  authPanel(`<div class="eyeline">${icon('shield')} One more step</div><h1>Verify your email</h1>
    <p class="sub">Use the newest email sent to ${esc(user.email)}. Once verified, return here and select Check access.</p>
    <div class="switch"><a class="text-link" href="/account/?from=admin" target="_blank" rel="noopener noreferrer">Link not working? Verify here</a></div>
    <form>${save('Check access')}</form><div class="switch"><button class="text-link" id="resend">Resend link</button><button class="text-link" id="back">Back to sign in</button></div>`);
  const resend=$('#resend'), form=$('form');
  const sendLink=async()=>{
    resend.disabled=true;
    errorText(form);
    try {
      await api.auth.sendEmailVerification(user,emailActionSettings());
      if(form.isConnected)toast('Verification link sent. Open the newest message.');
    } catch(e){errorText(form,niceError(e));}
    finally{resend.disabled=false;}
  };
  resend.onclick=sendLink;
  $('#back').onclick=()=>logout();
  submitForm($('form'),async()=>{
    await user.reload();
    if(!user.emailVerified)throw new UserError('Please verify your email first.');
    await user.getIdToken(true);
    await authorize();
  });
  if(sendNow)await sendLink();
}
async function logout(reason=''){
  ++epoch; ready=false;
  streams.splice(0).forEach(stop=>stop());
  clearTimeout(timer);clearInterval(minute);
  for(const key of Object.keys(data))delete data[key];
  userId=null;
  $('#dialog').close();$('#dialog').replaceChildren();
  $('#notice').textContent='';
  main.replaceChildren();
  $('#exit').hidden=true;
  try{await api.auth.signOut(api.session);}finally{signIn(false,reason);}
}
function resetTimer(){
  if(!userId)return;
  clearTimeout(timer);
  timer=setTimeout(()=>logout('Signed out after 20 minutes of inactivity.'),20*60*1000);
}
async function authorize(){
  const {store:s,session,db}=api, key=++epoch;
  const fail=e=>{if(epoch===key)logout(e.code==='permission-denied'?'This account does not have administrator access or its session has expired.':niceError(e));};
  try{
    const access=ref('adminAccess','primary');
    const grant=await s.getDocFromServer(access);
    if(!grant.exists() || grant.data().email!==session.currentUser.email.toLowerCase())throw new UserError('Only the designated owner can sign in.');
    if(key!==epoch)return;
    userId=session.currentUser.uid;
    main.innerHTML='<div class="loader" role="status" aria-label="Loading dashboard"></div>';
    $('#exit').hidden=false;
    resetTimer();
    streams.push(s.onSnapshot(access,snap=>{if(!snap.exists()&&key===epoch)logout('Access has been removed.');},fail));
    const sources=['applications','users','communities','events','reports','township','towers'];
    const loaded=new Set();
    for(const name of sources){
      const settings=name==='township'||name==='towers';
      const source=settings?ref('settings',name):s.collection(db,name);
      streams.push(s.onSnapshot(source,{includeMetadataChanges:true},snap=>{
        if(epoch!==key||snap.metadata.hasPendingWrites)return;
        if(snap.metadata.fromCache){
          if(ready)$('#live').textContent='Reconnecting';
          return;
        }
        data[name]=settings?snap.data():snap.docs.map(doc=>({...doc.data(),id:doc.id}));
        loaded.add(name);
        if(loaded.size!==sources.length)return;
        if(!ready){
          ready=true;
          main.innerHTML=`<div class="console wrap"><aside class="rail"><span class="eyeline">Management</span><div id="menu" aria-label="Admin sections"></div></aside>
            <div class="workspace"><div class="heads"><div><p id="town"></p><h1 id="title"></h1></div><span id="live" role="status">Live</span></div>
            <div id="controls"></div><div id="work"></div></div></div>`;
          navigate('overview');
          minute=setInterval(()=>{if(section==='overview'||section==='events')draw();},60000);
        }else{
          $('#live').textContent='Live';
          if(section==='settings'&&$('#work form')?.dataset.dirty==='yes')return;
          draw();
        }
      },fail));
    }
  }catch(e){fail(e);}
}
const filters={
  residents:['All','Pending','Approved','Suspended','Rejected'],
  communities:['Active','Archived'],events:['Upcoming','Past','Cancelled'],
  reports:['Open','Resolved','Dismissed']
};
function navigate(name,tab=''){
  if(!ready||!Object.hasOwn(sections,name))return;
  section=name;search='';filter=tab||filters[name]?.[0]||'';
  document.title=sections[name][0]+' · Circlo Admin';
  $('#title').textContent=sections[name][0];
  $('#controls').innerHTML=filters[name]?`<div class="toolrow">
    <div class="search">${icon('search')}<input aria-label="Search ${name}" type="search" placeholder="Search ${name}"></div>
    <select aria-label="Filter ${name}">${filters[name].map(x=>`<option ${x===filter?'selected':''}>${x}</option>`).join('')}</select></div>`:'';
  if(filters[name]){
    $('#controls input').oninput=e=>{search=e.target.value.trim().toLowerCase();draw();};
    $('#controls select').onchange=e=>{filter=e.target.value;draw();};
  }
  draw();window.scrollTo(0,0);
  $('#menu [aria-current]').scrollIntoView({block:'nearest',inline:'nearest'});
}
function draw(){
  if(!ready)return;
  const requests=list('applications').filter(a=>status(a)==='pending');
  const reports=list('reports').filter(x=>!x.status||x.status==='open');
  $('#town').textContent=config().name+' · '+new Date().toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'});
  $('#menu').innerHTML=Object.entries(sections).map(([key,[title,mark]])=>{
    const count=key==='residents'?requests.length:key==='reports'?reports.length:0;
    return `<button data-view="${key}" ${section===key?'aria-current="page"':''}>${icon(mark)} ${title}${count?`<b>${count}</b>`:''}</button>`;
  }).join('');
  if(section==='overview')return overview(requests,reports);
  if(section==='towers')return towerPage();
  if(section==='settings')return settingsPage();
  let rows=[];
  const f=filter.toLowerCase();
  if(section==='residents')rows=list('applications').filter(a=>f==='all'||status(a)===f).sort((a,b)=>b.requestedAt-a.requestedAt);
  if(section==='communities')rows=list('communities').filter(x=>x.visible===(f==='active'));
  if(section==='events')rows=list('events').filter(x=>f==='cancelled'?!x.visible:x.visible&&((x.start.toMillis()>Date.now())===(f==='upcoming'))).sort((a,b)=>a.start-b.start);
  if(section==='reports')rows=list('reports').filter(x=>(x.status||'open')===f).sort((a,b)=>b.createdAt-a.createdAt);
  const filtered=rows.filter(x=>[x.email,x.title,x.location,x.reason,x.details,x.category,fullName(x.id),one('users',x.id)?.tower,fullName(x.owner),fullName(x.reporter),targetTitle(x)].join(' ').toLowerCase().includes(search));
  $('#work').innerHTML=`<section class="box"><div class="box-title"><h2>${filter} ${section}</h2><span class="count">${filtered.length}</span></div>
    ${filtered.length?filtered.map(x=>row(section,x)).join(''):blank(search?'No matches':'No '+(f==='all'?'':f+' ')+section,search?'Try another name or keyword.':'')}</section>`;
}
function targetTitle(x){
  return x.type==='users'?fullName(x.target):['events','communities'].includes(x.type)?one(x.type,x.target)?.title||'Unavailable listing':'';
}
function row(kind,x){
  let title,caption,side='',badge;
  if(kind==='residents'){
    const p=one('users',x.id);
    title=p?.name||x.email;caption=p?x.email+' · '+p.tower:'Requested '+dateFmt(x.requestedAt);
    side=pill(status(x));badge=p?avatar(p):icon('profile');
  }else if(kind==='reports'){
    title=x.reason+' · '+targetTitle(x);caption=dateFmt(x.createdAt,true)+' · '+fullName(x.reporter);
    badge=icon('flag');side=pill(x.status||'open');
  }else{
    const event=kind==='events';
    title=x.title;caption=event?dateFmt(x.start,true)+' · '+x.location:x.category+' · '+fullName(x.owner);
    badge=icon(event?'events':categories[x.category]);
    side=`<strong>${x.members.length}${event?'/'+x.capacity+' spots':' members'}</strong>`;
  }
  return `<button class="record" data-action="${kind}" data-id="${esc(x.id)}">
    <span class="record-mark ${kind}">${badge}</span><span class="subject"><strong>${esc(title)}</strong><small>${esc(caption)}</small></span>
    <span class="record-end">${side}</span></button>`;
}
function overview(pending,open){
  const plans=list('events').filter(x=>x.visible&&x.start.toMillis()>Date.now()).sort((a,b)=>a.start-b.start);
  const metrics=[
    ['Approved residents','residents','Approved',list('applications').filter(x=>status(x)==='approved').length,'leaf'],
    ['Pending requests','residents','Pending',pending.length,'butter'],
    ['Upcoming events','events','Upcoming',plans.length,'lilac'],
    ['Active communities','communities','Active',list('communities').filter(x=>x.visible).length,'peach']
  ];
  const box=(label,kind,rows,tab,empty,subtitle)=>`<section class="box"><div class="box-title"><h2>${esc(label)}</h2>${viewLink(kind,'View all',tab)}</div>${rows.length?rows.slice(0,4).map(x=>row(kind,x)).join(''):blank(empty,subtitle)}</section>`;
  $('#work').innerHTML=`<div class="metrics">${metrics.map(([label,key,tab,count,cls])=>`<button class="kpi ${cls}" data-view="${key}" data-filter="${tab}">
    <span>${icon(tab==='Pending'?'clock':sections[key][1])}</span><b>${count}</b>${label}</button>`).join('')}</div>
    <div class="columns">${box('Resident requests','residents',pending.sort((a,b)=>a.requestedAt-b.requestedAt),'Pending','No pending requests','Verified applicants appear here.')}
    ${box('Open reports','reports',open.sort((a,b)=>a.createdAt-b.createdAt),'Open','No open reports','Reports from residents appear here.')}</div>
    ${box('Coming up','events',plans,'Upcoming','No upcoming events','Resident meetups will appear here.')}`;
}

const fieldLine=(label,v)=>`<div class="field-line"><strong>${esc(label)}</strong><span>${esc(v)}</span></div>`;
const timeInput=stamp=>{
  const d=stamp.toDate();
  return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);
};
const presented=fields=>`<div class="summary">${fields.join('')}</div>`;
function getRequired(type,id){
  const item=one(type,id);
  if(!item)throw new UserError('This item is no longer available.');
  return item;
}
function showResident(id){
  const a=getRequired('applications',id), p=one('users',id), current=status(a);
  const choices={
    pending:btn('approve','Approve',id)+btn('reject','Reject',id,'outline'),
    approved:userId===id?'<p>You can’t suspend your own access.</p>':btn('suspend','Suspend access',id,'danger'),
    rejected:btn('approve','Approve',id),suspended:btn('approve','Restore access',id)
  };
  modal(p?.name||'Resident application',`${pill(current)}${presented([
    fieldLine('Email',a.email),fieldLine('Applied',dateFmt(a.requestedAt,true)),
    ...(p?[fieldLine('Tower',p.tower),fieldLine('Interests',p.interests.join(', ')),fieldLine('Bio',p.bio||'—')]:[]),
    ...(a.reviewedAt?[fieldLine('Last review',dateFmt(a.reviewedAt,true))]:[])
  ])}<div class="actions">${choices[current]}</div>`);
}
function confirmAction(title,message,button,danger,run){
  const d=modal(title,`<p class="sub">${esc(message)}</p><form>${save(button,danger)}<button type="button" class="btn outline" data-action="close">Cancel</button></form>`);
  submitForm(d.querySelector('form'),async()=>{await run();d.close();toast('Changes saved.');});
}
function decide(action,id){
  const a=getRequired('applications',id);
  const next={approve:'approved',reject:'rejected',suspend:'suspended'}[action];
  const [label,detail]={
    approve:[status(a)==='suspended'?'Restore access':'Approve resident','Confirm this email belongs to a resident. They’ll be able to see township profiles and events.'],
    reject:['Reject application','They won’t be able to see resident data. You can approve them later.'],
    suspend:['Suspend access','This hides the profile and blocks resident access. Existing memberships and reservations are kept.']
  }[action];
  confirmAction(label+'?',a.email+' · '+detail,label,action!=='approve',async()=>{
    const s=api.store, appRef=ref('applications',id), profileRef=ref('users',id);
    await s.runTransaction(api.db,async tx=>{
      const current=(await tx.get(appRef)).data(), profile=await tx.get(profileRef);
      if(!current||status(current)!==status(a))throw new UserError('The application changed. Review it again.');
      const approved=next==='approved';
      tx.update(appRef,{approved,status:next,reviewedBy:userId,reviewedAt:s.serverTimestamp()});
      if(profile.exists())tx.update(profileRef,{visible:approved});
    });
  });
}
function showListing(type,id){
  const item=getRequired(type,id),event=type==='events';
  const label=event?(item.visible?'Cancel event':'Restore event'):(item.visible?'Archive community':'Restore community');
  const d=modal(event?'Manage event':'Manage community',`
    ${presented([fieldLine('Organiser',fullName(item.owner)),
      ...(event&&item.community?[fieldLine('Group',one('communities',item.community)?.title||'Archived group')]:[])])}
    <form>${input('title',event?'Event title':'Community name',item.title,70)}
      ${event?`${input('location','Meeting place',item.location,90)}
        <label>Starts in your local time<input required type="datetime-local" name="start" value="${timeInput(item.start)}"></label>
        <label>Capacity<input type="number" name="capacity" required min="${Math.max(2,item.members.length)}" max="500" value="${item.capacity}"></label>`:
        `<label>Category<select name="category">${Object.keys(categories).map(k=>`<option ${item.category===k?'selected':''}>${k}</option>`).join('')}</select></label>`}
      ${textarea('description','Description',item.description,600)}
      <details><summary>${event?'Attendees':'Members'} (${item.members.length})</summary>${item.members.map(uid=>`<p>${esc(fullName(uid))}</p>`).join('')}</details>
      ${save('Save changes')}
      ${btn('toggle-'+type,label,id,'outline')}
    </form>`);
  submitForm(d.querySelector('form'),async fields=>{
    const values=Object.fromEntries(fields);
    const changes={title:values.title.trim(),description:values.description.trim()};
    if(!changes.title)throw new UserError('Please enter a title.');
    if(event){
      changes.location=values.location.trim();changes.capacity=Number(values.capacity);
      if(!changes.location)throw new UserError('Please enter a location.');
      if(values.start!==timeInput(item.start)){
        const selected=new Date(values.start);
        if(!(selected>Date.now()))throw new UserError('Select a future date and time.');
        changes.start=api.store.Timestamp.fromDate(selected);
      }
    }else changes.category=values.category;
    const target=ref(type,id);
    await api.store.runTransaction(api.db,async tx=>{
      const latest=(await tx.get(target)).data();
      if(!latest||latest.visible!==item.visible)throw new UserError('The listing has changed. Open it again.');
      if(event&&latest.members.length>changes.capacity)throw new UserError('Capacity cannot be lower than current reservations.');
      for(const name of Object.keys(changes)){
        const same=name==='start'?latest.start.isEqual(item.start):latest[name]===item[name];
        if(!same)throw new UserError('Another edit was saved. Reopen this listing.');
      }
      tx.update(target,changes);
    });
    d.close();toast('Changes saved.');
  });
}
function toggleListing(type,id){
  const item=getRequired(type,id);
  const action=!item.visible?'Restore':type==='events'?'Cancel event':'Archive';
  const detail=!item.visible?'This makes the listing visible again.':type==='events'?'Residents will no longer see this event. You can restore it with all reservations intact.':'This hides the group and keeps the member list. Its existing events remain listed until cancelled separately.';
  confirmAction(action+'?',item.title+' · '+detail,action,item.visible,()=>api.store.updateDoc(ref(type,id),{visible:!item.visible}));
}
function showReport(id){
  const x=getRequired('reports',id),open=!x.status||x.status==='open';
  const d=modal('Review report',`${pill(x.status||'open')}${presented([
    fieldLine('Reason',x.reason),fieldLine('Reported by',fullName(x.reporter)),fieldLine('Received',dateFmt(x.createdAt,true)),
    fieldLine('Item',targetTitle(x)),fieldLine('Details',x.details||'No additional details'),
    ...(x.reviewedAt?[fieldLine('Reviewed',dateFmt(x.reviewedAt,true))]:[])
  ])}
    ${btn(x.type==='users'?'residents':x.type,'Inspect reported '+listNames[x.type],x.target,'outline')}
    <form>${textarea('note','Private review note',x.note,500)}
      ${open?'<label>Decision<select name="decision"><option value="resolved">Resolve</option><option value="dismissed">Dismiss</option></select></label>':''}
      ${save(open?'Save decision':'Reopen report')}</form>`);
  submitForm(d.querySelector('form'),async v=>{
    await api.store.updateDoc(ref('reports',id),{status:open?v.get('decision'):'open',note:v.get('note').trim(),reviewedBy:userId,reviewedAt:api.store.serverTimestamp()});
    d.close();toast(open?'Report reviewed.':'Report reopened.');
  });
}
async function changeTower(name,remove){
  const target=ref('settings','towers');
  await api.store.runTransaction(api.db,async tx=>{
    const names=(await tx.get(target)).data()?.names||towers;
    if(remove&&names.length===1)throw new UserError('Keep at least one tower.');
    if(!remove&&names.length>=150)throw new UserError('You can list up to 150 towers.');
    if(remove&&!names.includes(name))throw new UserError('This tower was already removed.');
    if(!remove&&names.some(x=>x.toLowerCase()===name.toLowerCase()))throw new UserError('That tower already exists.');
    tx.set(target,{names:remove?names.filter(x=>x!==name):[...names,name],change:name});
  });
}
function towerPage(){
  $('#work').innerHTML=`<div class="box wide"><h2>Profile tower list</h2>
    <p class="sub">Use the full name residents should see. Removing a tower keeps existing profiles intact.</p>
    <form class="new-tower"><label>Tower name<input required name="tower" maxlength="36" placeholder="e.g. Cedar Heights"></label>${save('Add tower')}</form></div>
    <div class="tower-list">${buildingNames().map(name=>{
      const count=list('users').filter(x=>x.tower===name).length;
      return `<div class="tower"><div><strong>${esc(name)}</strong><small>${count} profile${count===1?'':'s'}</small></div>
        <button type="button" class="remove" aria-label="Remove ${esc(name)}" data-action="removeTower" data-id="${esc(name)}">${icon('close')}</button></div>`;
    }).join('')}</div>`;
  submitForm($('.new-tower'),async form=>{
    const name=form.get('tower').trim();
    if(!name)throw new UserError('Enter a tower name.');
    await changeTower(name,false);toast('Tower added.');
  });
}
function settingsPage(){
  const current=config();
  const toggle=(key,label)=>`<label class="setting"><span>${label}</span><input type="checkbox" name="${key}" ${current[key]?'checked':''}></label>`;
  $('#work').innerHTML=`<section class="box wide"><h2>Township settings</h2><p class="sub">Residents see the township name and announcement when they open a page.</p>
    <form>${input('name','Township name',current.name,60)}
      ${textarea('announcement','Announcement (optional)',current.announcement,240)}
      ${toggle('groupsEnabled','Allow residents to create communities')}
      ${toggle('eventsEnabled','Allow residents to create events')}
      ${save('Save settings')}</form></section>`;
  const form=$('#work form');
  form.oninput=()=>form.dataset.dirty='yes';
  submitForm(form,async v=>{
    const next={name:v.get('name').trim(),announcement:v.get('announcement').trim(),groupsEnabled:v.has('groupsEnabled'),eventsEnabled:v.has('eventsEnabled')};
    if(!next.name)throw new UserError('Enter a township name.');
    await api.store.setDoc(ref('settings','township'),next);
    form.dataset.dirty='no';toast('Settings saved.');
  });
}
document.addEventListener('click',e=>{
  const b=e.target.closest('button');
  if(!b||!ready)return;
  const {id,view,filter:tab,action}=b.dataset;
  if(view)return navigate(view,tab);
  if(!action)return;
  try{
    $('#dialog').close();
    if(action==='residents')showResident(id);
    if(action==='communities'||action==='events')showListing(action,id);
    if(action==='reports')showReport(id);
    if(['approve','reject','suspend'].includes(action))decide(action,id);
    if(action.startsWith('toggle-'))toggleListing(action.slice(7),id);
    if(action==='removeTower')confirmAction('Remove '+id+'?','Existing profiles keep their tower. New residents won’t be able to choose it.','Remove',true,()=>changeTower(id,true));
  }catch(error){toast(niceError(error));}
});
for(const event of ['keydown','pointerdown','scroll'])window.addEventListener(event,resetTimer,{passive:true});
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
window.addEventListener('pagehide',()=>{if(userId){main.replaceChildren();$('#dialog').replaceChildren();}});
$('#exit').onclick=()=>logout();
async function bootAdmin(){
  if(localPreview){
    authPanel('<h1>Admin access</h1><p class="sub">Administration requires the live Firebase site.</p><a class="btn" href="https://circlo-neighbours.web.app/admin/">Open Circlo Admin</a>');return;
  }
  try{api=await connectFirebase(true); signIn();}
  catch(e){authPanel('<h1>Unable to connect</h1><p class="sub">Check your connection and try again.</p><a class="btn" href="">Retry</a>');}
}
bootAdmin();
