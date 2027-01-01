
import {json,fail,body,getFare} from './_utils';
import {sendPushToAdmins} from './_push';

function makeCode(){
  return 'WRX'+Date.now().toString().slice(-8)+
    Math.floor(Math.random()*9000+1000);
}

export async function onRequestPost({request,env}){
  const d=await body(request);

  const name=String(d.passenger_name||'').trim();
  const phone=String(d.phone||'').trim();
  const date=String(d.travel_date||'');
  const from=Number(d.from_stop_id);
  const to=Number(d.to_stop_id);

  let seats=Array.isArray(d.seats)
    ? d.seats.map(Number)
    : [Number(d.seat_no)];

  seats=[...new Set(seats)];

  if(!name||!phone||!date||
     !/^\d{4}-\d{2}-\d{2}$/.test(date)){
    return fail('تمام معلومات درست درج کریں');
  }

  if(!seats.length||
     seats.some(n=>!Number.isInteger(n)||n<1||n>45)){
    return fail('سیٹ نمبر درست منتخب کریں');
  }

  if(seats.length>45){
    return fail('زیادہ سے زیادہ 45 سیٹیں منتخب کر سکتے ہیں');
  }

  const fare=await getFare(env.DB,from,to);

  if(fare===null){
    return fail('منتخب روٹ دستیاب نہیں');
  }

  const stops=await env.DB.prepare(`
    SELECT id,sort_order
    FROM stops
    WHERE id IN (?,?)
  `).bind(from,to).all();

  const start=stops.results.find(x=>Number(x.id)===from);
  const end=stops.results.find(x=>Number(x.id)===to);

  if(!start||!end||start.sort_order>=end.sort_order){
    return fail('منتخب روٹ درست نہیں');
  }

  const groupCode=makeCode();

  const requestedValues=seats
    .map(()=>'(?,?)')
    .join(',');

  const requestedBindings=seats.flatMap((seat,i)=>[
    seat,
    `${groupCode}-${i+1}`
  ]);

  try{
    const result=await env.DB.prepare(`
      WITH requested(seat_no,booking_code) AS (
        VALUES ${requestedValues}
      )

      INSERT INTO bookings
      (
        booking_code,
        passenger_name,
        phone,
        travel_date,
        from_stop_id,
        to_stop_id,
        seat_no,
        fare,
        group_code
      )

      SELECT
        requested.booking_code,
        ?,
        ?,
        ?,
        ?,
        ?,
        requested.seat_no,
        ?,
        ?

      FROM requested

      WHERE NOT EXISTS (
        SELECT 1
        FROM bookings b
        JOIN stops bf ON bf.id=b.from_stop_id
        JOIN stops bt ON bt.id=b.to_stop_id

        WHERE b.travel_date=?
          AND b.status IN ('pending','approved')
          AND b.seat_no IN (
            SELECT seat_no FROM requested
          )
          AND bf.sort_order < ?
          AND bt.sort_order > ?
      )

      AND NOT EXISTS (
        SELECT 1
        FROM seat_blocks sb
        WHERE sb.travel_date=?
          AND sb.seat_no IN (
            SELECT seat_no FROM requested
          )
      )
    `).bind(
      ...requestedBindings,
      name,
      phone,
      date,
      from,
      to,
      fare,
      groupCode,
      date,
      end.sort_order,
      start.sort_order,
      date
    ).run();

    if(Number(result.meta?.changes||0)!==seats.length){
      return fail(
        'منتخب سیٹوں میں سے کوئی سیٹ اس روٹ پر پہلے ہی بک یا پورے دن کے لیے بلاک ہے۔ دوسری سیٹیں منتخب کریں۔',
        409
      );
    }

    try {
      const routeNames=await env.DB.prepare(`
        SELECT a.name AS from_name,b.name AS to_name
        FROM stops a,stops b WHERE a.id=? AND b.id=?
      `).bind(from,to).first();

      await sendPushToAdmins(env,{
        title:'Waraich Express — نئی بکنگ',
        body:`${name} | سیٹیں: ${seats.join(', ')} | ${date}`,
        booking_code:groupCode,
        passenger_name:name,
        phone,
        travel_date:date,
        from_name:routeNames?.from_name||'',
        to_name:routeNames?.to_name||'',
        seats,
        total_fare:fare*seats.length,
        url:'/admin.html'
      });
    } catch (pushError) {
      console.error('Booking saved; push notification failed:',pushError?.message||pushError);
    }

    return json({
      ok:true,
      booking_code:groupCode,
      group_code:groupCode,
      seats,
      seat_count:seats.length,
      fare_per_seat:fare,
      total_fare:fare*seats.length,
      status:'pending'
    },201);

  }catch(e){
    return fail(
      'بکنگ محفوظ نہیں ہوسکی۔ براہِ کرم دوبارہ کوشش کریں۔',
      409
    );
  }
}
