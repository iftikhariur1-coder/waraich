import {json,fail,requireAdmin} from '../../_utils';

export async function onRequestGet({request,env}) {
  if (!await requireAdmin(request,env)) return fail('لاگ اِن درکار ہے',401);
  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY) {
    return fail('Push keys ابھی Cloudflare میں سیٹ نہیں کی گئیں',503);
  }
  return json({publicKey:env.VAPID_PUBLIC_KEY});
}
