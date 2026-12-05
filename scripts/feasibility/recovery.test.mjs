import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,createCipheriv,createDecipheriv,createHmac,timingSafeEqual} from 'node:crypto';

test('F-06: versioned AES-GCM and authenticated recovery reference',()=>{
 const keys=new Map([['v1',randomBytes(32)],['v2',randomBytes(32)]]);
 const nonce=randomBytes(12), aad=Buffer.from('notification|grant|INVITATION|1');
 const cipher=createCipheriv('aes-256-gcm',keys.get('v1'),nonce);
 cipher.setAAD(aad);
 const encrypted=Buffer.concat([cipher.update('synthetic-token'),cipher.final()]);
 const tag=cipher.getAuthTag();
 function decrypt(version,context){
   const key=keys.get(version); if(!key)throw Error('unknown key');
   const d=createDecipheriv('aes-256-gcm',key,nonce);d.setAAD(context);d.setAuthTag(tag);
   return Buffer.concat([d.update(encrypted),d.final()]).toString();
 }
 assert.equal(decrypt('v1',aad),'synthetic-token');
 assert.throws(()=>decrypt('v2',aad));
 assert.throws(()=>decrypt('v1',Buffer.from('different')));
 keys.delete('v1');assert.throws(()=>decrypt('v1',aad));
 const ledgerKey=randomBytes(32);
 const payload=JSON.stringify({sequence:1,document:'synthetic-A',generation:1});
 const mac=createHmac('sha256',ledgerKey).update(payload).digest();
 function restore(entry,expectedSequence){
   if(!entry)throw Error('missing ledger');
   const expected=createHmac('sha256',ledgerKey).update(entry.payload).digest();
   if(!timingSafeEqual(expected,entry.mac))throw Error('tamper');
   const record=JSON.parse(entry.payload);assert.equal(record.sequence,expectedSequence);
   const snapshot=new Set(['synthetic-A','synthetic-B']);snapshot.delete(record.document);return [...snapshot];
 }
 const entry={payload,mac};
 assert.deepEqual(restore(entry,1),['synthetic-B']);
 assert.deepEqual(restore(entry,1),restore(entry,1));
 assert.throws(()=>restore(null,1));
 assert.throws(()=>restore({...entry,payload:payload.replace('synthetic-A','synthetic-B')},1));
 assert.throws(()=>restore(entry,2));
 console.log('Key-version/tamper and authenticated replay reference passed; independent durability untested');
});
