/**
 * HARMONIE — Gmail transactionnel via Google Apps Script.
 * Déployer comme Web App : exécuter en tant que propriétaire, accès "Tout le monde".
 * Dans Paramètres du projet > Propriétés du script, définir :
 * HARMONIE_SHARED_SECRET = même valeur que GOOGLE_SCRIPT_SECRET côté Cloudflare.
 * Le script ne traite que les actions confirmation et download, jamais de campagnes.
 */
function doPost(e) {
  try {
    const data = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    const secret = PropertiesService.getScriptProperties().getProperty("HARMONIE_SHARED_SECRET");
    if (!secret || data.secret !== secret) return output({ok:false,error:"Unauthorized"});
    const email = String(data.email || "").trim();
    const firstName = String(data.firstName || "Bonjour").trim().slice(0,80);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return output({ok:false,error:"Invalid email"});
    if (data.action === "confirmation") {
      const url = String(data.confirmUrl || "");
      if (!url.startsWith("https://harmonie.pages.dev/api/lead/confirm?token=")) return output({ok:false,error:"Invalid confirmation URL"});
      GmailApp.sendEmail(email,"Confirmez votre adresse — HARMONIE",
        "Bonjour "+firstName+",\n\nPour confirmer votre adresse et recevoir le livre blanc HARMONIE, cliquez sur ce lien (valable 24 heures) :\n"+url+"\n\nSi vous n'êtes pas à l'origine de cette demande, ignorez ce message.\n\nHARMONIE — L'Art de vivre en harmonie",
        {name:"HARMONIE",htmlBody:"<p>Bonjour "+escapeHtml(firstName)+",</p><p>Pour confirmer votre adresse et recevoir le livre blanc HARMONIE, cliquez sur le bouton ci-dessous. Ce lien est valable 24 heures.</p><p><a href='"+url+"' style='display:inline-block;padding:12px 20px;background:#4d9278;color:#fff;text-decoration:none;border-radius:24px'>Confirmer mon adresse</a></p><p>Si vous n'êtes pas à l'origine de cette demande, ignorez ce message.</p><p>HARMONIE — L'Art de vivre en harmonie</p>"});
      return output({ok:true});
    }
    if (data.action === "download") {
      const url = String(data.downloadUrl || "");
      if (!url.startsWith("https://harmonie.pages.dev/api/lead/download?token=")) return output({ok:false,error:"Invalid download URL"});
      GmailApp.sendEmail(email,"Votre livre blanc HARMONIE est prêt",
        "Bonjour "+firstName+",\n\nMerci d'avoir confirmé votre adresse. Téléchargez votre livre blanc ici :\n"+url+"\n\nCe lien personnel est valable 7 jours.\n\nHARMONIE",
        {name:"HARMONIE",htmlBody:"<p>Bonjour "+escapeHtml(firstName)+",</p><p>Merci d'avoir confirmé votre adresse. Votre livre blanc HARMONIE est prêt.</p><p><a href='"+url+"' style='display:inline-block;padding:12px 20px;background:#4d9278;color:#fff;text-decoration:none;border-radius:24px'>Télécharger le livre blanc</a></p><p>Ce lien personnel est valable 7 jours.</p><p>HARMONIE — L'Art de vivre en harmonie</p>"});
      return output({ok:true});
    }
    return output({ok:false,error:"Unknown action"});
  } catch (err) { return output({ok:false,error:String(err)}); }
}
function output(obj){return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
