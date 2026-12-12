import {json,fail,body,requireAdmin} from '../../_utils';
export async function onRequestPost({request,env}){if(!await requireAdmin(request,env))return fail('لاگ اِن درکار ہے',401);let d=await body(request);await env.DB.prepare('DELETE FROM seat_blocks WHERE seat_no=? AND travel_date=?').bind(Number(d.seat_no),d.travel_date).run();return json({ok:true})}
