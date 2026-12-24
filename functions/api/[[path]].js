// Cloudflare Pages Function catch-all: functions/api/[[path]].js
// Bindings: HARMONIE_DB (D1), LEAD_MAGNET_FILES (private R2)
// Secrets: GOOGLE_SCRIPT_URL, GOOGLE_SCRIPT_SECRET, ADMIN_API_TOKEN
// Vars: PUBLIC_SITE_URL, RATE_LIMIT_SALT
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff"}});
const hex=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,"0")).join("");
async function token(){const b=new Uint8Array(32);crypto.getRandomValues(b);return [...b].map(x=>x.toString(16).padStart(2,"0")).join("");}
async function hash(s){return hex(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s)));}
function validEmail(s){return typeof s==="string"&&s.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);}
function site(env){return (env.PUBLIC_SITE_URL||"https://harmonie.pages.dev").replace(/\/$/,"");}
async function sendMail(env,action,payload){
 if(!env.GOOGLE_SCRIPT_URL||!env.GOOGLE_SCRIPT_SECRET)throw new Error("Service Gmail non configuré");
 const r=await fetch(env.GOOGLE_SCRIPT_URL,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({secret:env.GOOGLE_SCRIPT_SECRET,action,...payload})});
 if(!r.ok)throw new Error("Échec du service Gmail ("+r.status+")");
 const d=await r.json().catch(()=>({}));if(!d.ok)throw new Error(d.error||"Échec de l'envoi Gmail");return d;
}
async function requestLead(req,env){
 if(env.LEAD_MAGNET_ENABLED!=="true")return json({error:"Le livre blanc sera bientôt disponible."},503);
 if(req.method!=="POST")return json({error:"Méthode non autorisée"},405);
 const origin=req.headers.get("Origin");if(origin&&new URL(origin).host!==new URL(site(env)).host)return json({error:"Origine non autorisée"},403);
 let body;try{body=await req.json();}catch{return json({error:"Requête invalide"},400);}
 if(String(body.website||"").trim())return json({ok:true});
 const firstName=String(body.firstName||"").trim().slice(0,80),email=String(body.email||"").trim().toLowerCase();
 if(!firstName||!validEmail(email)||body.consent!==true)return json({error:"Prénom, adresse e-mail valide et consentement requis."},400);
 const ip=req.headers.get("CF-Connecting-IP")||"unknown",now=Math.floor(Date.now()/1000),hour=3600,bucket=await hash(ip+(env.RATE_LIMIT_SALT||"harmonie-lead-v1")+":"+Math.floor(now/hour));
 await env.HARMONIE_DB.prepare(`INSERT INTO lead_request_limits(bucket_key,window_start,request_count) VALUES(?,?,1)
 ON CONFLICT(bucket_key) DO UPDATE SET request_count=CASE WHEN window_start<? THEN 1 ELSE request_count+1 END,window_start=CASE WHEN window_start<? THEN excluded.window_start ELSE window_start END`).bind(bucket,now,now-hour,now-hour).run();
 await env.HARMONIE_DB.prepare("DELETE FROM lead_request_limits WHERE window_start<?").bind(now-86400).run();
 const limit=await env.HARMONIE_DB.prepare("SELECT request_count FROM lead_request_limits WHERE bucket_key=?").bind(bucket).first();
 if(limit&&limit.request_count>5)return json({error:"Trop de demandes depuis cette connexion. Réessayez plus tard."},429);
 const recent=await env.HARMONIE_DB.prepare("SELECT created_at FROM lead_contacts WHERE email=? AND created_at>=datetime('now','-60 seconds')").bind(email).first();
 if(recent)return json({ok:true});
 if(!env.LEAD_MAGNET_FILES||!(await env.LEAD_MAGNET_FILES.head("livre-blanc-harmonie.pdf")))return json({error:"Le livre blanc est en cours de préparation."},503);
 const raw=await token(),tokenHash=await hash(raw),expires=now+86400;
 await env.HARMONIE_DB.prepare(`INSERT INTO lead_contacts (id,first_name,email,consent_at,confirmation_token_hash,confirmation_expires_at,created_at,updated_at)
 VALUES (lower(hex(randomblob(16))),?,?,?,?,?,datetime('now'),datetime('now'))
 ON CONFLICT(email) DO UPDATE SET first_name=excluded.first_name,consent_at=excluded.consent_at,confirmed_at=NULL,confirmation_token_hash=excluded.confirmation_token_hash,confirmation_expires_at=excluded.confirmation_expires_at,download_token_hash=NULL,download_expires_at=NULL,updated_at=datetime('now')`).bind(firstName,email,new Date().toISOString(),tokenHash,expires).run();
 await sendMail(env,"confirmation",{firstName,email,confirmUrl:site(env)+"/api/lead/confirm?token="+raw});
 return json({ok:true});
}
async function confirmLead(url,env){
 const raw=url.searchParams.get("token");if(!raw||raw.length!==64)return new Response("Lien invalide ou incomplet.",{status:400});
 const h=await hash(raw),row=await env.HARMONIE_DB.prepare("SELECT id,first_name,email FROM lead_contacts WHERE confirmation_token_hash=? AND confirmation_expires_at>=?").bind(h,Math.floor(Date.now()/1000)).first();
 if(!row)return new Response("Ce lien de confirmation est invalide ou a expiré. Vous pouvez recommencer votre inscription depuis la bibliothèque HARMONIE.",{status:410,headers:{"content-type":"text/plain; charset=utf-8"}});
 const dl=await token(),dlHash=await hash(dl),dlExp=Math.floor(Date.now()/1000)+7*86400;
 await env.HARMONIE_DB.prepare("UPDATE lead_contacts SET confirmed_at=datetime('now'),confirmation_token_hash=NULL,confirmation_expires_at=NULL,download_token_hash=?,download_expires_at=?,updated_at=datetime('now') WHERE id=?").bind(dlHash,dlExp,row.id).run();
 try{await sendMail(env,"download",{firstName:row.first_name,email:row.email,downloadUrl:site(env)+"/api/lead/download?token="+dl});}
 catch(e){console.error("Gmail delivery error",e);return new Response("Votre adresse est confirmée, mais l'envoi du lien a échoué. Merci de contacter HARMONIE.",{status:502,headers:{"content-type":"text/plain; charset=utf-8"}});}
 return new Response("<!doctype html><html lang='fr'><meta charset='utf-8'><meta name='viewport' content='width=device-width'><title>Adresse confirmée — HARMONIE</title><body style='font:17px system-ui;max-width:680px;margin:12vh auto;padding:24px;color:#35443b;background:#fffdf6'><h1>Merci, votre adresse est confirmée.</h1><p>Un e-mail contenant votre lien personnel de téléchargement vient de vous être envoyé. Pensez à vérifier vos courriers indésirables.</p><p><a href='/bibliotheque.html'>Retour à la bibliothèque HARMONIE</a></p></body></html>",{headers:{"content-type":"text/html; charset=utf-8","cache-control":"no-store"}});
}
async function download(url,env){
 const raw=url.searchParams.get("token");if(!raw||raw.length!==64)return new Response("Lien invalide.",{status:400});
 const h=await hash(raw),row=await env.HARMONIE_DB.prepare("SELECT id FROM lead_contacts WHERE download_token_hash=? AND download_expires_at>=? AND confirmed_at IS NOT NULL").bind(h,Math.floor(Date.now()/1000)).first();
 if(!row)return new Response("Ce lien a expiré ou n'est plus valide. Contactez HARMONIE pour obtenir de l'aide.",{status:410});
 if(!env.LEAD_MAGNET_FILES)return new Response("Le stockage du livre blanc n'est pas encore configuré.",{status:503});
 const object=await env.LEAD_MAGNET_FILES.get("livre-blanc-harmonie.pdf");
 if(!object)return new Response("Le livre blanc est en cours de préparation.",{status:503});
 const consumed=await env.HARMONIE_DB.prepare("UPDATE lead_contacts SET download_token_hash=NULL,download_expires_at=NULL,download_count=download_count+1,updated_at=datetime('now') WHERE id=? AND download_token_hash=? AND download_expires_at>=?").bind(row.id,h,Math.floor(Date.now()/1000)).run();
 if(!consumed.meta||consumed.meta.changes!==1)return new Response("Ce lien a déjà été utilisé ou n'est plus valide.",{status:410,headers:{"cache-control":"no-store","content-type":"text/plain; charset=utf-8"}});
 const headers=new Headers({"content-type":"application/pdf","content-disposition":'attachment; filename="livre-blanc-harmonie.pdf"',"cache-control":"private, no-store","x-content-type-options":"nosniff"});
 object.writeHttpMetadata(headers);headers.set("content-type","application/pdf");headers.set("content-disposition",'attachment; filename="livre-blanc-harmonie.pdf"');headers.set("cache-control","private, no-store");
 return new Response(object.body,{headers});
}
async function admin(req,env){
 if((req.headers.get("Authorization")||"")!=="Bearer "+env.ADMIN_API_TOKEN||!env.ADMIN_API_TOKEN)return json({error:"Non autorisé"},401);
 if(req.method!=="GET")return json({error:"Méthode non autorisée"},405);
 const rows=await env.HARMONIE_DB.prepare("SELECT id,first_name,email,created_at,confirmed_at,download_count FROM lead_contacts ORDER BY created_at DESC LIMIT 500").all();
 const stats=await env.HARMONIE_DB.prepare("SELECT COUNT(*) total,COALESCE(SUM(CASE WHEN confirmed_at IS NOT NULL THEN 1 ELSE 0 END),0) confirmed FROM lead_contacts").first();
 return json({stats,contacts:rows.results||[]});
}
export async function onRequest({request,env}){
 const url=new URL(request.url),p=url.pathname;
 try{
  if(p==="/api/lead/request")return await requestLead(request,env);
  if(p==="/api/lead/confirm"&&request.method==="GET")return await confirmLead(url,env);
  if(p==="/api/lead/download"&&request.method==="GET")return await download(url,env);
  if(p==="/api/admin/contacts")return await admin(request,env);
  return json({error:"Route introuvable"},404);
 }catch(e){console.error("HARMONIE API error",e);return json({error:"Le service est momentanément indisponible. Réessayez plus tard."},500);}
}
