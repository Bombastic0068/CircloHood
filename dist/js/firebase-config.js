'use strict';
// Firebase Hosting supplies /__/firebase/init.json. For a custom local
// installation, replace null with the Web app's public configuration.
const firebaseConfig = null;
const localHost = ['localhost','127.0.0.1','[::1]'].includes(location.hostname);
const useEmulators = localHost && location.port === '5100';
const localPreview = !firebaseConfig && !useEmulators &&
  (localHost || location.protocol === 'file:' || location.hostname.endsWith('.chatgpt.site'));
// Guest navigation on the live site never opens a Firebase connection.
const entry = document.body.dataset.page;
if (['index','signup','login','approval'].includes(entry)) sessionStorage.removeItem('circlo.guest');
else if (new URLSearchParams(location.search).get('preview') === '1') sessionStorage.setItem('circlo.guest','1');
const previewMode = localPreview || sessionStorage.getItem('circlo.guest') === '1';
function emailActionSettings(reset=false) {
  const path = entry === 'admin' ? '/admin/' : (reset ? '/pages/login.html' : '/pages/approval.html');
  return {url:location.origin + path, handleCodeInApp:false};
}
async function connectFirebase(isolated=false) {
  const root = 'https://www.gstatic.com/firebasejs/12.19.0/';
  const [sdk,auth,store] = await Promise.all(['app','auth','firestore'].map(n=>import(root+'firebase-'+n+'.js')));
  const config = useEmulators ? {projectId:'demo-circlo',apiKey:'demo-api-key',authDomain:'localhost'}
    : firebaseConfig || await (await fetch('/__/firebase/init.json')).json();
  const app=isolated?sdk.initializeApp(config,'circlo-'+entry):sdk.initializeApp(config);
  const session=isolated?auth.initializeAuth(app,{persistence:auth.inMemoryPersistence}):auth.getAuth(app);
  const db=store.getFirestore(app);
  if(useEmulators){
    auth.connectAuthEmulator(session,'http://127.0.0.1:9099',{disableWarnings:true});
    store.connectFirestoreEmulator(db,'127.0.0.1',8080);
  }
  await session.authStateReady();
  return {session,auth,db,store};
}
