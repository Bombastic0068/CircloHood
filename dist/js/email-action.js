'use strict';
// Retired recovery bookmarks go to sign-in without forwarding any email link or code.
const admin = new URLSearchParams(location.search).get('from') === 'admin';
location.replace(admin ? '/admin/' : '/pages/login.html');
