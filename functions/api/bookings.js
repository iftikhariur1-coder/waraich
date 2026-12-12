
import {json,fail,body,getFare} from './_utils';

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

  const groupCode=makeCode();

  try{
    const statements=seats.map((seat,i)=>{
      const bookingCode=`${groupCode}-${i+1}`;

      return env.DB.prepare(`
        INSERT INTO bookings
        (booking_code,passenger_name,phone,travel_date,
         from_stop_id,to_stop_id,seat_no,fare,group_code)
        VALUES(?,?,?,?,?,?,?,?,?)
      `).bind(
        bookingCode,
        name,
        phone,
        date,
        from,
        to,
        seat,
        fare,
        groupCode
      );
    });

    await env.DB.batch(statements);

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
      'منتخب سیٹوں میں سے کوئی سیٹ پہلے ہی بک یا بلاک ہوچکی ہے۔ دوبارہ سیٹیں منتخب کریں۔',
      409
    );
  }
}
