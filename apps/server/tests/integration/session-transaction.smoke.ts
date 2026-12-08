import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { createPool, type RowDataPacket } from 'mysql2/promise';
import { loadConfig } from '../../src/app/config.js';
import { createIdentity } from '../../src/domains/identity/identity.js';
import { checkSessionInTransaction, checkSessionActivity } from '../../src/domains/identity/session-activity.js';

const config=loadConfig();
assert.equal(process.env.CI,'true');
assert.equal(config.DB_NAME,'mudra_test');
const database=createPool({host:config.DB_HOST,port:config.DB_PORT,user:config.DB_USER,password:config.DB_PASSWORD,database:config.DB_NAME,timezone:'Z',connectionLimit:8});
const origin='https://mudra.example.invalid';
const auth=createIdentity({database,origin,secret:randomBytes(32).toString('hex')});
const signup=await auth.handler(new Request(origin+'/api/auth/sign-up/email',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({email:'session-transaction@example.invalid',name:'Original',password:'Synthetic-only-passphrase-123'})}));
try {
  assert.equal(signup.status,200);
  const cookie=signup.headers.getSetCookie().map(v=>v.split(';')[0]).join('; ');
  const raw=await (await auth.handler(new Request(origin+'/api/auth/get-session',{headers:{cookie}}))).json();
  const identity={sessionId:raw.session.id as string,userId:raw.user.id as string};
  const snapshot=async()=>{
    const [rows]=await database.execute<RowDataPacket[]>('SELECT u.name,s.createdAt,s.updatedAt,s.expiresAt FROM `user` u JOIN session s ON s.userId=u.id WHERE s.id=?',[identity.sessionId]);
    assert.equal(rows.length,1);
    return rows[0]!;
  };
  await database.execute('UPDATE session SET createdAt=CURRENT_TIMESTAMP(3)-INTERVAL 2 DAY,updatedAt=CURRENT_TIMESTAMP(3)-INTERVAL 23 HOUR WHERE id=?',[identity.sessionId]);
  const initial=await snapshot();
  const connection=await database.getConnection();
  try{
    await connection.beginTransaction();
    assert.equal(await checkSessionInTransaction(connection,identity,false),true);
    await connection.execute('UPDATE `user` SET name=? WHERE id=?',['Rolled back',identity.userId]);
    assert.equal(await checkSessionInTransaction(connection,identity,true),true);
    await connection.rollback();
    assert.deepEqual(await snapshot(),initial);
    // Failed resource checks must cause rollback without a touch.
    await connection.beginTransaction();
    assert.equal(await checkSessionInTransaction(connection,{...identity,userId:'wrong-user'},true),false);
    await connection.rollback();
    assert.deepEqual(await snapshot(),initial);
    // Successful mutation and activity update commit together.
    await connection.beginTransaction();
    assert.equal(await checkSessionInTransaction(connection,identity,false),true);
    await connection.execute('UPDATE `user` SET name=? WHERE id=?',['Committed',identity.userId]);
    assert.equal(await checkSessionInTransaction(connection,identity,true),true);
    await connection.commit();
    const committed=await snapshot();
    assert.equal(committed.name,'Committed');
    assert.ok(committed.updatedAt.getTime()>initial.updatedAt.getTime());
    assert.deepEqual(committed.createdAt,initial.createdAt);
    assert.deepEqual(committed.expiresAt,initial.expiresAt);
    // A final check denies a write that runs past the idle deadline.
    await database.execute('UPDATE session SET updatedAt=CURRENT_TIMESTAMP(3)-INTERVAL 24 HOUR+INTERVAL 2 SECOND WHERE id=?',[identity.sessionId]);
    const nearExpiry=await snapshot();
    await connection.beginTransaction();
    assert.equal(await checkSessionInTransaction(connection,identity,false),true);
    await connection.execute('UPDATE `user` SET name=? WHERE id=?',['Must not commit',identity.userId]);
    await delay(2300);
    assert.equal(await checkSessionInTransaction(connection,identity,true),false);
    await connection.rollback();
    assert.deepEqual(await snapshot(),nearExpiry);
    // Revocation committed before authorization prevents mutation.
    await database.execute('DELETE FROM session WHERE id=?',[identity.sessionId]);
    await connection.beginTransaction();
    assert.equal(await checkSessionInTransaction(connection,identity,true),false);
    await connection.rollback();
    assert.equal(await checkSessionActivity(database,identity,true),false);
    const [users]=await database.execute<RowDataPacket[]>('SELECT name FROM `user` WHERE id=?',[identity.userId]);
    assert.equal(users[0]?.name,'Committed');
  }finally{await connection.rollback();connection.release();}
  console.log('Session transaction: atomic synthetic mutation/touch, rollback, final expiry recheck, wrong owner and revocation denial passed');
}finally{await database.end();}
