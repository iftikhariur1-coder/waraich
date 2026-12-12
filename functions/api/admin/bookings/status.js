
import {json,fail,body,requireAdmin} from '../../_utils';

export async function onRequestPost({request,env}){
  if(!await requireAdmin(request,env)){
    return fail('لاگ اِن درکار ہے',401);
  }

  const d=await body(request);
  const status=String(d.status||'');
  const code=String(d.booking_code||d.group_code||'').trim();

  if(!code)return fail('بکنگ کوڈ ضروری ہے');

  if(!['approved','rejected','cancelled'].includes(status)){
    return fail('Invalid status');
  }

  const booking=await env.DB.prepare(`
    SELECT *
    FROM bookings
    WHERE group_code=? OR booking_code=?
    LIMIT 1
  `).bind(code,code).first();

  if(!booking)return fail('Booking not found',404);

  const groupCode=booking.group_code||booking.booking_code;

  if(status==='approved'){

    const route=await env.DB.prepare(`
      SELECT id,sort_order
      FROM stops
      WHERE id IN (?,?)
    `).bind(
      booking.from_stop_id,
      booking.to_stop_id
    ).all();

    const start=route.results.find(
      x=>Number(x.id)===Number(booking.from_stop_id)
    );

    const end=route.results.find(
      x=>Number(x.id)===Number(booking.to_stop_id)
    );

    if(!start||!end||start.sort_order>=end.sort_order){
      return fail('بکنگ کا روٹ درست نہیں');
    }

    const clash=await env.DB.prepare(`
      SELECT b.seat_no
      FROM bookings b

      JOIN stops bf ON bf.id=b.from_stop_id
      JOIN stops bt ON bt.id=b.to_stop_id

      WHERE b.travel_date=?
        AND b.status='approved'

        AND b.seat_no IN (
          SELECT seat_no
          FROM bookings
          WHERE group_code=? OR booking_code=?
        )

        AND bf.sort_order < ?
        AND bt.sort_order > ?

        AND COALESCE(b.group_code,b.booking_code)<>?

      LIMIT 1
    `).bind(
      booking.travel_date,
      groupCode,
      groupCode,
      end.sort_order,
      start.sort_order,
      groupCode
    ).first();

    if(clash){
      return fail(
        `سیٹ نمبر ${clash.seat_no} اسی روٹ کے کسی حصے پر پہلے سے منظور شدہ ہے`,
        409
      );
    }

    const blocked=await env.DB.prepare(`
      SELECT seat_no
      FROM seat_blocks
      WHERE travel_date=?
        AND seat_no IN (
          SELECT seat_no
          FROM bookings
          WHERE group_code=? OR booking_code=?
        )
      LIMIT 1
    `).bind(
      booking.travel_date,
      groupCode,
      groupCode
    ).first();

    if(blocked){
      return fail(
        `سیٹ نمبر ${blocked.seat_no} ایڈمن نے بلاک کی ہوئی ہے`,
        409
      );
    }
  }

  try{
    const result=await env.DB.prepare(`
      UPDATE bookings
      SET status=?
      WHERE group_code=? OR booking_code=?
    `).bind(
      status,
      groupCode,
      groupCode
    ).run();

    return json({
      ok:true,
      booking_code:groupCode,
      status,
      updated:result.meta?.changes||0
    });

  }catch(e){
    return fail('بکنگ اسٹیٹس تبدیل نہیں ہوسکا',409);
  }
}
