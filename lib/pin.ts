// Server-side credential derivation. Only the hash and salt are persisted.
export const PIN_ITERATIONS = 100_000;
export function validPin(pin:unknown): pin is string { return typeof pin==='string' && /^\d{6,12}$/.test(pin); }
export async function derivePin(pin:string,salt:string,iterations=PIN_ITERATIONS):Promise<string> {
  const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(pin),'PBKDF2',false,['deriveBits']);
  const bytes=Uint8Array.from(salt.match(/.{2}/g)!,h=>parseInt(h,16));
  const result=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:bytes,iterations},key,256);
  return Array.from(new Uint8Array(result),b=>b.toString(16).padStart(2,'0')).join('');
}
export async function makePin(pin:string) {
  if(!validPin(pin))throw new Error('O PIN precisa ter de 6 a 12 números.');
  const salt=Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
  return {salt,hash:await derivePin(pin,salt),iterations:PIN_ITERATIONS};
}
export function equalHash(a:string,b:string) {
  if(a.length!==b.length)return false;
  let difference=0;for(let i=0;i<a.length;i++)difference|=a.charCodeAt(i)^b.charCodeAt(i);
  return difference===0;
}
