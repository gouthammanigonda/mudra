import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import mysql from 'mysql2/promise';
import { betterAuth } from 'better-auth';
import { getMigrations } from 'better-auth/db/migration';

test('F-01: MySQL schema and basic Better Auth session lifecycle', async () => {
  const pool = mysql.createPool({host:'127.0.0.1',port:Number(process.env.DB_PORT),user:'mudra_test',password:'synthetic-test-only',database:'mudra_test'});
  try {
    const options = {database:pool,baseURL:'http://localhost:3000',secret:randomBytes(32).toString('hex'),emailAndPassword:{enabled:true},session:{expiresIn:604800,disableSessionRefresh:true,cookieCache:{enabled:false}}};
    const migrations = await getMigrations(options);
    await migrations.runMigrations();
    const [tables] = await pool.query('SHOW TABLES');
    const names=tables.map(row=>Object.values(row)[0]);
    for(const name of ['user','session','account','verification']) assert.ok(names.includes(name),name);
    const auth=betterAuth(options);
    const req=(path,body,cookie)=>auth.handler(new Request('http://localhost:3000/api/auth/'+path,{method:'POST',headers:{'content-type':'application/json',origin:'http://localhost:3000',...(cookie?{cookie}:{})},body:JSON.stringify(body)}));
    const sign=await req('sign-up/email',{name:'Synthetic',email:'synthetic@example.invalid',password:'Synthetic-only-passphrase-123'});
    assert.equal(sign.status,200);
    const cookies=sign.headers.getSetCookie().map(x=>x.split(';')[0]).join('; ');
    assert.ok(cookies.includes('session_token'));
    const get=()=>auth.handler(new Request('http://localhost:3000/api/auth/get-session',{headers:{cookie:cookies}}));
    const session=await (await get()).json();
    assert.equal(session.user.email,'synthetic@example.invalid');
    const bad=await auth.handler(new Request('http://localhost:3000/api/auth/sign-out',{method:'POST',headers:{'content-type':'application/json',origin:'https://untrusted.example.invalid',cookie:cookies},body:'{}'}));
    assert.ok(bad.status>=400 && bad.status<500,'cross-origin logout must be rejected');
    assert.equal((await (await get()).json()).user.email,'synthetic@example.invalid');
    await pool.query('UPDATE session SET expiresAt = ?',[new Date(Date.now()-60000)]);
    assert.equal(await (await get()).json(),null,'expired server session must not authenticate');
    const login=await req('sign-in/email',{email:'synthetic@example.invalid',password:'Synthetic-only-passphrase-123'});
    assert.equal(login.status,200);
    const fresh=login.headers.getSetCookie().map(x=>x.split(';')[0]).join('; ');
    assert.ok(fresh.includes('session_token'));
    const logout=await req('sign-out',{},fresh);
    assert.equal(logout.status,200);
    assert.equal(await (await auth.handler(new Request('http://localhost:3000/api/auth/get-session',{headers:{cookie:fresh}}))).json(),null);
    console.log('Generated auth tables:',names.sort().join(', '));
  } finally {await pool.end();}
});
