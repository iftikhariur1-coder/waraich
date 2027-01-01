import {json,fail,body,requireAdmin} from '../../_utils';

export async function onRequestPost({request,env}) {
  if (!await requireAdmin(request,env)) return fail('لاگ اِن درکار ہے',401);
  const data=await body(request);
  const endpoint=String(data.endpoint||'');
  const p256dh=String(data.keys?.p256dh||'');
  const auth=String(data.keys?.auth||'');

  if (!endpoint || !p256dh || !auth) return fail('Push subscription نامکمل ہے');
  let parsed;
  try { parsed=new URL(endpoint); } catch { return fail('Push endpoint درست نہیں'); }
  if (parsed.protocol!=='https:') return fail('Push endpoint محفوظ HTTPS ہونا چاہیے');
  if (endpoint.length>2048 || p256dh.length>256 || auth.length>128) {
    return fail('Push subscription کی معلومات درست نہیں');
  }

  try {
    await env.DB.prepare(`
      INSERT INTO push_subscriptions(endpoint,p256dh,auth,created_at)
      VALUES(?,?,?,CURRENT_TIMESTAMP)
      ON CONFLICT(endpoint) DO UPDATE SET
        p256dh=excluded.p256dh,
        auth=excluded.auth,
        created_at=CURRENT_TIMESTAMP
    `).bind(endpoint,p256dh,auth).run();
    return json({ok:true});
  } catch (error) {
    console.error('Could not save push subscription:',error?.message||error);
    return fail('Notification subscription محفوظ نہیں ہوسکی',500);
  }
}
