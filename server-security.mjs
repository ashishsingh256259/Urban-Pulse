import { Buffer } from 'node:buffer';

export async function verifyAvatarOwner({authorization,uid,apiKey,projectId,fetchImpl=fetch}) {
 if(typeof uid!=='string'||! /^[A-Za-z0-9_-]{1,128}$/.test(uid)) return {status:400,error:'Invalid user identifier.'};
 const match=typeof authorization==='string'&&authorization.match(/^Bearer ([A-Za-z0-9._-]{1,8192})$/i);
 if(!match)return {status:401,error:'Authentication required.'};
 if(!apiKey||!projectId)return {status:503,error:'Authentication unavailable.'};
 try {
  // Claims are inspected only after Google validates the exact token.
  const response=await fetchImpl('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key='+encodeURIComponent(apiKey),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({idToken:match[1]}),signal:AbortSignal.timeout(5000)});
  if(!response.ok)return response.status>=500||response.status===429?{status:503,error:'Authentication unavailable.'}:{status:401,error:'Invalid session.'};
  const account=(await response.json()).users?.[0];
  const claims=JSON.parse(Buffer.from(match[1].split('.')[1]||'','base64url').toString('utf8'));
  if(!account?.localId||account.disabled||claims.aud!==projectId||claims.iss!=='https://securetoken.google.com/'+projectId||claims.sub!==account.localId||!Number.isFinite(claims.exp)||claims.exp<=Date.now()/1000)return {status:401,error:'Invalid session.'};
  if(account.localId!==uid)return {status:403,error:'Cannot modify another user avatar.'};
  return {status:200};
 }catch{return {status:503,error:'Authentication unavailable.'};}
}
export function decodeAvatar(data){
 if(typeof data!=='string'||data.length>7*1024*1024)return null;
 const m=data.match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/);
 if(!m||m[2].length%4!==0)return null;
 const buffer=Buffer.from(m[2],'base64');
 if(!buffer.length||buffer.length>5*1024*1024||buffer.toString('base64')!==m[2])return null;
 const jpeg=buffer.length>=4&&buffer[0]===255&&buffer[1]===216&&buffer[2]===255&&buffer[buffer.length-2]===255&&buffer[buffer.length-1]===217;
 const png=buffer.length>=24&&buffer.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))&&buffer.subarray(12,16).toString()==='IHDR';
 const webp=buffer.length>=16&&buffer.subarray(0,4).toString()==='RIFF'&&buffer.subarray(8,12).toString()==='WEBP';
 if(m[1]==='jpeg'&&jpeg)return {buffer,ext:'jpg'};
 if(m[1]==='png'&&png)return {buffer,ext:'png'};
 if(m[1]==='webp'&&webp)return {buffer,ext:'webp'};
 return null;
}
