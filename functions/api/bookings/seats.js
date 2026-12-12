
import {json,fail} from '../_utils';

export async function onRequestGet({request,env}){
  const url=new URL(request.url);

  const date=url.searchParams.get('date');
  const from=Number(url.searchParams.get('from'));
  const to=Number(url.searchParams.get('to'));

  if(!date)return fail('Travel date required');
  if(!Number.isInteger(from)||!Number.isInteger(to)||from===to){
    return fail('Valid travel route required');
  }

  const [route,blocks]=await Promise.all([
    env.DB.prepare(`
      SELECT id,sort_order
      FROM stops
      WHERE id IN (?,?)
    `).bind(from,to).all(),

    env.DB.prepare(`
      SELECT seat_no
      FROM seat_blocks
      WHERE travel_date=?
    `).bind(date).all()
  ]);

  const start=route.results.find(x=>x.id===from);
  const end=route.results.find(x=>x.id===to);

  if(!start||!end||start.sort_order>=end.sort_order){
    return fail('Invalid travel route');
  }

  const bookings=await env.DB.prepare(`
    SELECT DISTINCT b.seat_no
    FROM bookings b
    JOIN stops booking_from
      ON booking_from.id=b.from_stop_id
    JOIN stops booking_to
      ON booking_to.id=b.to_stop_id
    WHERE b.travel_date=?
      AND b.status IN ('pending','approved')
      AND booking_from.sort_order < ?
      AND booking_to.sort_order > ?
  `).bind(
    date,
    end.sort_order,
    start.sort_order
  ).all();

  const unavailable=[
    ...new Set([
      ...bookings.results.map(x=>Number(x.seat_no)),
      ...blocks.results.map(x=>Number(x.seat_no))
    ])
  ];

  return json({unavailable});
}
