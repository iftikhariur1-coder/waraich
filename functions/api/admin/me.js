import {json,fail,requireAdmin} from '../_utils';
export async function onRequestGet({request,env}){return await requireAdmin(request,env)?json({ok:true}):fail('لاگ اِن درکار ہے',401)}
