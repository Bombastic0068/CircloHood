// Browser regression tests run only against the local demo-circlo emulators.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const root = 'http://127.0.0.1:5100';
const auth = 'http://127.0.0.1:9099/emulator/v1/projects/demo-circlo';
const api = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:';
const db = 'http://127.0.0.1:8080/v1/projects/demo-circlo/databases/(default)/documents';
const pwd = 'Fictional-sample-42!';
const owner = 'test-admin-' + Date.now() + '@example.test';
const resident = 'test-resident-' + Date.now() + '@example.test';
const signedHeaders = {authorization:'Bearer owner','content-type':'application/json'};

async function post(action,body) {
  const res=await fetch(api+action+'?key=demo-api-key',{
    method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)
  });
  assert.equal(res.status,200);
  return res.json();
}
async function signIn(page, email, password=pwd) {
  await page.fill('input[name=email]', email);
  await page.fill('#password',password);
  await page.click('button[type=submit]');
}
async function seedAdmin() {
  const account=await post('signUp',{email:owner,password:pwd,returnSecureToken:true});
  const confirm=await fetch(api+'update?key=demo-api-key',{
    method:'POST',headers:signedHeaders,body:JSON.stringify({localId:account.localId,emailVerified:true})
  });
  assert.equal(confirm.status,200);
  const seed=await fetch(db+'/adminAccess/primary',{
    method:'PATCH',headers:signedHeaders,body:JSON.stringify({fields:{email:{stringValue:owner}}})
  });
  assert.equal(seed.status,200);
}

(async()=>{
  await seedAdmin();
  const browser=await chromium.launch();
  const admin=await browser.newPage({viewport:{width:1280,height:900}});
  const p=await browser.newPage({viewport:{width:390,height:844}});
  const errors=[];
  for(const page of [p,admin]){
    page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(20000);
  }
  try{
    await admin.goto(root+'/account/?from=admin&oobCode=sample');
    await admin.waitForURL(root+'/admin/');
    await admin.waitForSelector('#password');
    assert.equal(await admin.locator('#switch,#email-link').count(),0);
    await signIn(admin,owner);
    await admin.waitForSelector('#menu');
    await p.goto(root+'/account/?oobCode=sample');
    await p.waitForURL(root+'/pages/login.html');
    await p.waitForSelector('#password');
    assert.equal(await p.locator('#email-link').count(),0);
    console.log('PASS Verified owner sign-in and retired recovery links');

    await p.goto(root+'/pages/signup.html');
    await signIn(p,resident);
    await p.getByRole('heading',{name:'Check your inbox'}).waitFor();
    assert.equal(await p.getByText('Check status',{exact:true}).count(),0);
    const {oobCodes}=await (await fetch(auth+'/oobCodes')).json();
    const verify=oobCodes.find(row=>row.email===resident && row.requestType==='VERIFY_EMAIL');
    assert.ok(verify);
    assert.equal(new URL(verify.oobLink).searchParams.get('continueUrl'),root+'/pages/approval.html');
    assert.equal(await admin.getByText(resident,{exact:true}).count(),0);
    // Emulate Firebase confirming the user's email outside the original tab.
    await post('update',{oobCode:verify.oobCode});
    console.log('PASS No pending request before email verification');
    await p.getByRole('heading',{name:'Request sent'}).waitFor();
    assert.equal(await p.getByText('Check status',{exact:true}).count(),0);
    assert.equal(await p.locator('#email-link').count(),0);
    await p.goto(root+'/pages/people.html');
    await p.getByRole('heading',{name:'Request sent'}).waitFor();
    assert.equal(await p.locator('.tile').count(),0);
    const record=admin.locator('.record').filter({hasText:resident}).first();
    await record.click();
    await admin.getByRole('button',{name:'Approve',exact:true}).click();
    await admin.getByRole('button',{name:'Approve resident',exact:true}).click();
    await p.waitForSelector('select[name=tower]');
    await p.fill('input[name=name]','Test Neighbour');
    await p.selectOption('select[name=tower]','Tower A');
    await p.locator('.choice').first().click();
    await p.click('[type=submit]');
    await p.waitForSelector('.bar');
    console.log('PASS Pending user blocked, automatic approval transition and profile save');
    await admin.click('#menu [data-view=residents]');
    await record.click();
    await admin.getByRole('button',{name:'Suspend access',exact:true}).click();
    await admin.click('#dialog button[type=submit]');
    await p.getByRole('heading',{name:'Access suspended'}).waitFor();
    await record.click();
    await admin.getByRole('button',{name:'Restore access',exact:true}).click();
    await admin.click('#dialog button[type=submit]');
    await p.waitForSelector('.bar');
    console.log('PASS Live suspension and restoration');
    await admin.click('#exit');
    await signIn(admin,resident);
    await admin.waitForSelector('.error:not(:empty)');
    assert.equal(await admin.locator('#menu').count(),0);
    assert.deepEqual(errors,[]);
    console.log('PASS Resident denied admin access');
  }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1;});
