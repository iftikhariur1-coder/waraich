import {json,cookie} from '../_utils';
export async function onRequestPost(){return new Response(JSON.stringify({ok:true}),{headers:{'Content-Type':'application/json','Set-Cookie':cookie('',0)}})}
