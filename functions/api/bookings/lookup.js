
import {json} from '../_utils';

export async function onRequestGet({request,env}){
  const q=(new URL(request.url).searchParams.get('q')||'').trim();

  if(!q)return json({bookings:[]});

  const d=await env.DB.prepare(`
    SELECT
      b.*,
      a.name AS from_name,
      c.name AS to_name
    FROM bookings b
    JOIN stops a ON a.id=b.from_stop_id
    JOIN stops c ON c.id=b.to_stop_id
    WHERE b.group_code=?
       OR b.booking_code=?
       OR b.phone=?
    ORDER BY b.created_at DESC,b.seat_no ASC
    LIMIT 200
  `).bind(q,q,q).all();

  return json({bookings:d.results});
}
