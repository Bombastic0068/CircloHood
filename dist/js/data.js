'use strict';
class UserError extends Error {}
const categories = {Sports:'ball',Fitness:'heart',Books:'book',Music:'music',Art:'palette',Gardening:'leaf',Gaming:'game',Technology:'laptop',Food:'coffee',Social:'communities'};
const interests = ['Badminton','Reading','Running','Yoga','Music','Painting','Gardening','Gaming','Coding','Cooking','Cycling','Dance','Football','Photography','Chess','Walking'];
const towers = Array.from({length:26},(_,i)=>'Tower '+String.fromCharCode(65+i));
const defaultTownship = {name:'Circlo',announcement:'',groupsEnabled:true,eventsEnabled:true};
const listNames = {communities:'community',events:'event',users:'person'};
const idValid = s => typeof s==='string' && /^[\w-]{1,128}$/.test(s);

function changedMembers(record, uid, joining) {
  if(!record) throw new UserError('This listing is no longer available.');
  if(record.start && record.start<=Date.now()) throw new UserError('This event has already started.');
  const current=record.members;
  if(current.includes(uid)===joining) return current;
  if(!joining && record.owner===uid) throw new UserError('The organiser needs to stay on the list.');
  if(joining && current.length>=record.capacity) throw new UserError('This event has just filled up.');
  return joining ? [...current,uid] : current.filter(id=>id!==uid);
}

async function firebaseData() {
  const {session, auth, db, store:s}=await connectFirebase();
  const ref=(type,id)=>s.doc(db,type,id);
  const uid=()=>session.currentUser?.uid;
  const unpack=snap=>{
    if(!snap.exists()) return null;
    const data=snap.data();
    if(data.start) data.start=data.start.toMillis();
    return {...data,id:snap.id};
  };
  const read=async(type,id)=>{
    try {
      const value=unpack(await s.getDoc(ref(type,id)));
      return value?.visible===false ? null : value;
    } catch(e) {
      if(e.code==='permission-denied' && ['users','events','communities'].includes(type) && id!==uid())return null;
      throw e;
    }
  };
  function listing(type,interest) {
    const c=s.query(s.collection(db,type),s.where('visible','==',true));
    return interest ? s.query(c,s.where('interests','array-contains',interest)) : c;
  }
  const sendVerification=()=>auth.sendEmailVerification(session.currentUser,{
    url:location.origin+'/pages/approval.html',handleCodeInApp:false
  });
  function state(record){
    const user=session.currentUser;
    if(!user)return 'login';
    if(!user.emailVerified)return 'verify';
    if(!record)return 'pending';
    if(record.email!==user.email)return 'mismatch';
    if(record.approved===true)return 'ok';
    return ['suspended','rejected'].includes(record.status)?record.status:'pending';
  }
  return {
    uid, read, state, sendVerification, email:()=>session.currentUser.email,
    async signup(email,password){
      await auth.createUserWithEmailAndPassword(session,email,password);
      try {await sendVerification();}
      catch {sessionStorage.setItem('circlo.delivery','retry');}
    },
    login:(email,password)=>auth.signInWithEmailAndPassword(session,email,password),
    logout:()=>auth.signOut(session),
    reset:email=>auth.sendPasswordResetEmail(session,email,resetSettings()),
    async access(refresh=false) {
      const user=session.currentUser;
      if(!user)return 'login';
      if(refresh&&!user.emailVerified){
        await user.reload();
        if(user.emailVerified)await user.getIdToken(true);
      }
      if(!user.emailVerified)return 'verify';
      const app=ref('applications',uid());
      const record=await read('applications',uid());
      if(record)return state(record);
      // Two tabs can return from verification at the same time.
      return s.runTransaction(db,async tx=>{
        const latest=await tx.get(app);
        if(latest.exists())return state(latest.data());
        tx.set(app,{email:user.email,approved:false,requestedAt:s.serverTimestamp()});
        return 'pending';
      });
    },
    saveProfile:data=>s.setDoc(ref('users',uid()),{...data,visible:true}),
    async list(type,interest) {return (await s.getDocs(listing(type,interest))).docs.map(unpack);},
    watch(type,id,render,fail) {
      const target=id?ref(type,id):listing(type);
      return s.onSnapshot(target,snap=>{
        if(!id)return render(snap.docs.map(unpack));
        const record=unpack(snap);
        render(record?.visible===false?null:record);
      },fail);
    },
    async create(type,data) {
      const body={...data,owner:uid(),members:[uid()],visible:true};
      if(type==='events') body.start=s.Timestamp.fromMillis(data.start);
      return (await s.addDoc(s.collection(db,type),body)).id;
    },
    membership(type,id,join) {
      const target=ref(type,id);
      return s.runTransaction(db,async tx=>{
        const record=unpack(await tx.get(target));
        const members=changedMembers(record,uid(),join);
        if(members!==record.members)tx.update(target,{members});
        return members;
      });
    },
    report:data=>s.addDoc(s.collection(db,'reports'),{...data,reporter:uid(),createdAt:s.serverTimestamp()})
  };
}

// Local previews contain fictional records only. Never used for a Firebase origin.
function samples() {
  const users=[
    ['Aarav Shah','A','Badminton,Reading,Cycling','Always up for a doubles game after class.'],
    ['Isha Rao','D','Reading,Gardening,Walking','I swap paperbacks and grow herbs on my balcony.'],
    ['Kabir Jain','C','Running,Football,Cycling','Slow runs and long conversations.'],
    ['Naina Roy','F','Painting,Photography,Music','I keep a watercolour sketchbook of the neighbourhood.'],
    ['Om Desai','B','Gaming,Chess,Coding','Board games on Fridays. I can teach you chess.'],
    ['Sana Ali','A','Cooking,Reading,Yoga','Learning to bake sourdough. Happy to share starter!'],
    ['Vihaan Sen','G','Badminton,Music,Gaming','Guitarist and part-time badminton player.'],
    ['Meera Nair','C','Gardening,Painting,Running','Looking for new routes to run before breakfast.'],
    ['Neil Patel','E','Walking,Chess,Photography','I photograph the birds by the garden pond.'],
    ['Ria Das','H','Dance,Yoga,Music','Weekend dance practice on the clubhouse terrace.']
  ].map(([name,tower,tags,bio],i)=>({id:'r'+i,name,tower:'Tower '+tower,interests:tags.split(','),bio}));
  users.push({id:'guest',name:'Sam Kapoor',tower:'Tower B',interests:['Badminton','Reading','Music'],bio:'Trying new things around the township.'});
  const groups=[
    ['Badminton Club','Sports','Evening doubles, friendly rallies and space for anyone learning to serve.','0624'],
    ['The Book Nook','Books','One book a month and a Sunday chat under the big banyan tree.','15038'],
    ['Sunrise Striders','Fitness','A few loops of the garden before breakfast. Walkers welcome.','2785'],
    ['Balcony Gardeners','Gardening','Swap cuttings, seeds and advice on keeping balcony plants happy.','713'],
    ['Sketchbook Social','Art','Bring a pencil and draw the neighbourhood with us.','3781'],
    ['Game Night','Gaming','Friendly chess, party games and the occasional tournament.','48602']
  ];
  const events=[
    ['Evening doubles',1,18,30,'Court 2',10,0,'0602','We’ll rotate partners every game. Bring a racket if you have one.'],
    ['Garden book swap',2,10,0,'Banyan lawn',12,1,'1538','Bring a book you enjoyed and take a different one home.'],
    ['Sunrise walk',3,6,30,'Clubhouse steps',15,2,'2785','A relaxed 3 km loop followed by stretches on the lawn.'],
    ['Plant swap',4,17,0,'Community garden',8,3,'71','Bring a cutting in a labelled pot.'],
    ['Chess by the pond',5,16,30,'Garden pavilion',4,5,'4860','Short games for all levels. We have spare boards.'],
    ['Acoustic evening',6,18,0,'Amphitheatre',20,null,'639','Bring an instrument, request a song or just listen.']
  ];
  const members=digits=>Array.from(new Set(digits.split('').map(i=>'r'+i)));
  const communities=groups.map(([title,category,description,ids],i)=>({id:'c'+i,title,category,description,members:members(ids),owner:'r'+ids[0]}));
  const plans=events.map(([title,day,hour,minute,location,capacity,group,ids,description],i)=>{
    const date=new Date();
    date.setDate(date.getDate()+day);
    date.setHours(hour,minute,0,0);
    return {id:'e'+i,title,start:date.getTime(),location,capacity,community:group===null?'':'c'+group,description,members:members(ids),owner:'r'+ids[0]};
  });
  return {users,communities,events:plans,accounts:[],reports:[]};
}
function previewData() {
  const key='circlo.demo.1', sessionKey='circlo.demo.account';
  const uid=()=>localStorage.getItem(sessionKey) || 'guest';
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(samples()));
  const get=()=>JSON.parse(localStorage.getItem(key));
  const write=fn=>{
    function commit(){
      const data=get(), result=fn(data);
      localStorage.setItem(key,JSON.stringify(data));
      return result;
    }
    return navigator.locks?navigator.locks.request(key,commit):Promise.resolve(commit());
  };
  async function verifier(password,salt){
    const text=new TextEncoder();
    const key=await crypto.subtle.importKey('raw',text.encode(password),'PBKDF2',false,['deriveBits']);
    return Array.from(new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:text.encode(salt),iterations:600000},key,256))).join('.');
  }
  return {
    uid, access:async()=>'ok',
    async signup(email,password) {
      const id=crypto.randomUUID(), check=await verifier(password,id);
      await write(data=>{
        if(data.accounts.some(a=>a.email===email)) throw new UserError('This email already has a preview account. Try logging in.');
        data.accounts.push({id,email,check});
      });
      localStorage.setItem(sessionKey,id);
    },
    async login(email,password){
      const user=get().accounts.find(a=>a.email===email);
      if(!user || await verifier(password,user.id)!==user.check) throw new UserError('Check your preview email and password and try again.');
      localStorage.setItem(sessionKey,user.id);
    },
    async logout(){localStorage.removeItem(sessionKey);},
    saveProfile:profile=>write(data=>{
      data.users=data.users.filter(u=>u.id!==uid());
      data.users.push({...profile,id:uid()});
    }),
    async read(type,id){return get()[type].find(x=>x.id===id);},
    async list(type,interest){return get()[type].filter(x=>!interest||x.interests.includes(interest));},
    watch(type,id,render){
      const refresh=e=>{
        if(e.key===sessionKey)location.reload();
        if(e.key===key)render(id?get()[type].find(x=>x.id===id):get()[type]);
      };
      window.addEventListener('storage',refresh);
      return ()=>window.removeEventListener('storage',refresh);
    },
    create:(type,body)=>write(data=>{
      const id=crypto.randomUUID();
      data[type].unshift({...body,id,owner:uid(),members:[uid()]});
      return id;
    }),
    membership:(type,id,join)=>write(data=>{
      const item=data[type].find(x=>x.id===id);
      return item.members=changedMembers(item,uid(),join);
    }),
    report:body=>write(data=>data.reports.push({...body,reporter:uid(),createdAt:Date.now()}))
  };
}
