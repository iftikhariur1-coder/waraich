import {json,fail,body,requireAdmin} from '../../_utils';

export async function onRequestPost({request,env}) {
  if (!await requireAdmin(request,env)) return fail('لاگ اِن درکار ہے',401);
  const data=await body(request);
  const endpoint=String(data.endpoint||'');
  if (!endpoint) return fail('Subscription endpoint ضروری ہے');
  await env.DB.prepare('DELETE FROM push_subscriptions WHERE endpoint=?').bind(endpoint).run();
  return json({ok:true});
}
