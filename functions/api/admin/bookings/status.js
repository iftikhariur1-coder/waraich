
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
    const clash=await env.DB.prepare(`
      SELECT b.seat_no
      FROM bookings b
      WHERE b.travel_date=?
        AND b.status='approved'
        AND b.seat_no IN (
          SELECT seat_no
          FROM bookings
          WHERE group_code=? OR booking_code=?
        )
        AND COALESCE(b.group_code,b.booking_code)<>?
      LIMIT 1
    `).bind(
      booking.travel_date,
      groupCode,
      groupCode,
      groupCode
    ).first();

    if(clash){
      return fail(
        `سیٹ نمبر ${clash.seat_no} کی دوسری منظور شدہ بکنگ موجود ہے`,
        409
      );
    }
  }

  try{
    const result=await env.DB.prepare(`
      UPDATE bookings
      SET status=?
      WHERE group_code=? OR booking_code=?
    `).bind(status,groupCode,groupCode).run();

    return json({
      ok:true,
      booking_code:groupCode,
      status,
      updated:result.meta?.changes||0
    });

  }catch(e){
    return fail('بکنگ اسٹیٹس تبدیل نہیں ہوسکا: سیٹ کسی دوسری فعال بکنگ میں استعمال ہو رہی ہے',409);
  }
}
