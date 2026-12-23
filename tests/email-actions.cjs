// Run with npm run test:email. Only the local demo project is used.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const root = 'http://127.0.0.1:5100';
const auth = 'http://127.0.0.1:9099/emulator/v1/projects/demo-circlo';
const db = 'http://127.0.0.1:8080/v1/projects/demo-circlo/databases/(default)/documents';
const pwd = 'Fictional-sample-42!';
const owner = 'test-admin-' + Date.now() + '@example.test';
const resident = 'test-resident-' + Date.now() + '@example.test';

async function message(email, type, previous = '') {
  for (let n=0; n<40; n++) {
    const {oobCodes} = await (await fetch(auth + '/oobCodes')).json();
    const item = oobCodes.find(m => m.email === email && m.requestType === type && m.oobCode !== previous);
    if (item) {
      return new URL(item.oobLink);
    }
    await new Promise(resolve => setTimeout(resolve, 150));
  }
  throw new Error('No ' + type + ' message in the Auth emulator');
}

async function signIn(page, email, password=pwd) {
  await page.fill('input[name=email]', email);
  await page.fill('#password', password);
  await page.click('button[type=submit]');
}

(async()=>{
  const seed = await fetch(db + '/adminAccess/primary', {
    method:'PATCH',headers:{authorization:'Bearer owner','content-type':'application/json'},
    body:JSON.stringify({fields:{email:{stringValue:owner}}})
  });
  assert.equal(seed.status, 200);
  const browser = await chromium.launch();
  const context = await browser.newContext({viewport:{width:390,height:844}});
  const p = await context.newPage(), mail = await context.newPage();
  const errors = [];
  for (const page of [p,mail]) {
    page.on('pageerror', e=>errors.push(e.message));
    page.setDefaultTimeout(20000);
  }
  const title = value=>mail.getByRole('heading',{name:value,exact:true}).waitFor();
  const confirm = ()=>mail.click('button[type=submit]');
  try {
    await p.goto(root+'/admin/');
    await p.click('#switch');
    await signIn(p,owner);
    await p.waitForSelector('#resend');
    const first = await message(owner,'VERIFY_EMAIL');
    await p.reload();
    await signIn(p,owner);
    await p.click('#resend');
    const link = await message(owner,'VERIFY_EMAIL',first.searchParams.get('oobCode'));
    assert.equal(link.searchParams.get('continueUrl'),root+'/admin/');
    link.searchParams.delete('mode');
    link.searchParams.delete('apiKey');
    const manual = await p.getByText('Link not working? Verify here').getAttribute('href');
    assert.equal(manual, '/account/?from=admin');
    await mail.goto(root+manual);
    await mail.fill('#email-link','https://example.invalid/__/auth/action'+link.search);
    await confirm();
    await mail.waitForSelector('.error:not(:empty)');
    assert.equal(await mail.locator('#email-link').inputValue(),'');
    await mail.fill('#email-link',link.href);
    await confirm();
    await title('Verify your email');
    assert.equal(mail.url(),root+manual);
    assert.equal(await mail.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    await p.getByText('Check access',{exact:true}).click();
    await p.waitForSelector('.error:not(:empty)');
    assert.equal(await p.locator('#menu').count(),0);
    await confirm();
    await title('Email verified');
    assert.match(await mail.locator('.sub').innerText(),/Check access/);
    await p.getByText('Check access',{exact:true}).click();
    await p.waitForSelector('#menu');
    console.log('PASS Admin resend, manual link, rejected foreign host, stripped URL parameters, explicit confirmation and owner access');
    await mail.goto(root+'/account/'+link.search);
    await title('This link is no longer valid');
    await mail.goto(root+'/account/?mode=verifyEmail');
    await title('This link is incomplete');
    console.log('PASS Reused and incomplete links');
    await p.click('#exit');
    await p.fill('[name=email]',owner);
    await p.click('#reset');
    const reset = await message(owner,'PASSWORD_RESET');
    reset.searchParams.set('mode','verifyEmail');
    reset.searchParams.set('continueUrl','https://example.invalid/');
    await mail.goto(root+'/account/');
    await mail.fill('#email-link',reset.href);
    await confirm();
    await title('Choose a new password');
    const next = pwd + '2';
    await mail.fill('[name=password]',next);
    await mail.fill('[name=confirm]',pwd);
    await confirm();
    await mail.waitForSelector('.error:not(:empty)');
    await mail.fill('[name=confirm]',next);
    await confirm();
    await title('Password updated');
    assert.equal(await mail.locator('a[href*="example.invalid"]').count(),0);
    await signIn(p,owner,next);
    await p.waitForSelector('#menu');
    console.log('PASS Password reset, ignored spoofed mode and destination, fresh sign-in');
    await p.goto(root+'/pages/signup.html');
    await signIn(p,resident);
    await p.waitForSelector('#resend');
    const signup = await message(resident,'VERIFY_EMAIL');
    assert.equal(signup.searchParams.get('continueUrl'),root+'/pages/approval.html');
    await mail.goto(root+'/account/'+signup.search);
    await title('Verify your email');
    await confirm();
    await title('Email verified');
    await p.getByText('Check status',{exact:true}).click();
    await p.getByText('Approval pending',{exact:true}).waitFor();
    assert.deepEqual(errors,[]);
    console.log('PASS Resident verification still requires approval');
  } finally {
    await browser.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
