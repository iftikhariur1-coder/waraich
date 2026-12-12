
const $=id=>document.getElementById(id);
let stops=[],segments=[],selectedSeats=[],availableSeats=[];
const money=n=>`Rs ${Number(n||0).toLocaleString('en-PK')}`;

async function api(url,opts={}){
  const r=await fetch(url,{
    headers:{'Content-Type':'application/json',...(opts.headers||{})},
    ...opts
  });
  const d=await r.json().catch(()=>({error:'Invalid server response'}));
  if(!r.ok)throw Error(d.error||'Request failed');
  return d;
}

function showMessage(el,msg,type='success'){
  el.textContent=msg;
  el.className='message '+type;
}

async function loadConfig(){
  const d=await api('/api/config');
  stops=d.stops;
  segments=d.segments;

  ['fromStop','toStop'].forEach(id=>{
    $(id).innerHTML=stops.map(s=>
      `<option value="${s.id}">${s.name}</option>`
    ).join('');
  });

  $('fromStop').value=stops[0].id;
  $('toStop').value=stops.at(-1).id;
  renderRoutes();
  updateFare();
}

function calcFare(from,to){
  let a=stops.findIndex(s=>s.id==from);
  let b=stops.findIndex(s=>s.id==to);
  if(a<0||b<=a)return null;

  let total=0;
  for(let i=a;i<b;i++){
    let seg=segments.find(x=>
      x.from_stop_id==stops[i].id&&
      x.to_stop_id==stops[i+1].id
    );
    if(!seg)return null;
    total+=Number(seg.fare);
  }
  return total;
}

function updateFare(){
  let f=calcFare($('fromStop').value,$('toStop').value);
  $('fareDisplay').textContent=
    f===null?'درست منزل منتخب کریں':money(f);
  updateSelectedText();
}

function renderRoutes(){
  $('routeTable').innerHTML=segments.map(s=>
    `<div class="route-item">
      <span>${s.from_name} → ${s.to_name}</span>
      <b>${money(s.fare)}</b>
    </div>`
  ).join('');
}

function updateSelectedText(){
  const fare=calcFare($('fromStop').value,$('toStop').value);
  const total=selectedSeats.length*(fare||0);

  $('selectedSeatText').textContent=selectedSeats.length
    ?`سیٹیں: ${selectedSeats.sort((a,b)=>a-b).join(', ')} | تعداد: ${selectedSeats.length} | کل کرایہ: ${money(total)}`
    :'کوئی سیٹ منتخب نہیں';
}

function seatMarkup(){
  let html='';

  for(let start=1;start<=37;start+=4){
    html+='<div class="seat-row">';
    for(let n=start;n<start+4;n++){
      const disabled=availableSeats.includes(n);
      html+=`<button type="button"
        class="seat ${selectedSeats.includes(n)?'selected':''}"
        data-seat="${n}" ${disabled?'disabled':''}>${n}</button>`;
    }
    html+='</div>';
  }

  html+='<div class="seat-row last-row">';
  for(let n=41;n<=45;n++){
    const disabled=availableSeats.includes(n);
    html+=`<button type="button"
      class="seat ${selectedSeats.includes(n)?'selected':''}"
      data-seat="${n}" ${disabled?'disabled':''}>${n}</button>`;
  }

  return html+'</div>';
}

async function searchSeats(e){
  if(e)e.preventDefault();

  if(calcFare($('fromStop').value,$('toStop').value)===null){
    alert('براہ کرم درست روٹ منتخب کریں');
    return;
  }

  const d=await api(
    `/api/bookings/seats?date=${encodeURIComponent($('travelDate').value)}`
  );

  availableSeats=d.unavailable;
  selectedSeats=[];
  $('seatMap').innerHTML=seatMarkup();
  $('seatSection').classList.remove('hidden');
  updateSelectedText();
}

$('seatMap').addEventListener('click',e=>{
  const b=e.target.closest('[data-seat]');
  if(!b||b.disabled)return;

  const seat=Number(b.dataset.seat);
  if(selectedSeats.includes(seat)){
    selectedSeats=selectedSeats.filter(n=>n!==seat);
  }else{
    selectedSeats.push(seat);
  }

  $('seatMap').innerHTML=seatMarkup();
  updateSelectedText();
});

$('fromStop').addEventListener('change',updateFare);
$('toStop').addEventListener('change',updateFare);

$('searchForm').addEventListener('submit',e=>
  searchSeats(e).catch(err=>alert(err.message))
);

$('bookingForm').addEventListener('submit',async e=>{
  e.preventDefault();

  if(!selectedSeats.length){
    showMessage($('bookingMessage'),'پہلے ایک یا زیادہ سیٹیں منتخب کریں','error');
    return;
  }

  try{
    const d=await api('/api/bookings',{
      method:'POST',
      body:JSON.stringify({
        passenger_name:$('passengerName').value,
        phone:$('passengerPhone').value,
        travel_date:$('travelDate').value,
        from_stop_id:Number($('fromStop').value),
        to_stop_id:Number($('toStop').value),
        seats:selectedSeats
      })
    });

    showMessage(
      $('bookingMessage'),
      `درخواست موصول ہوگئی۔ بکنگ کوڈ: ${d.booking_code}۔ سیٹیں: ${d.seats.join(', ')}۔ کل کرایہ: ${money(d.total_fare)}۔ منظوری کے بعد رسید جاری ہوگی۔`
    );

    selectedSeats=[];
    await searchSeats();

  }catch(err){
    showMessage($('bookingMessage'),err.message,'error');
  }
});

$('lookupForm').addEventListener('submit',async e=>{
  e.preventDefault();

  try{
    const d=await api(
      '/api/bookings/lookup?q='+encodeURIComponent($('lookupCode').value)
    );

    $('lookupResult').innerHTML=d.bookings.map(b=>
      `<div class="panel">
        <b>${b.group_code||b.booking_code}</b> — ${b.status}
        <p>${b.passenger_name} | سیٹ ${b.seat_no} | ${money(b.fare)}</p>
        ${b.status==='approved'
          ?`<button class="btn primary" onclick="printTicket('${b.group_code||b.booking_code}')">رسید پرنٹ کریں</button>`
          :''}
      </div>`
    ).join('')||'کوئی ریکارڈ نہیں ملا';

  }catch(err){
    $('lookupResult').textContent=err.message;
  }
});

window.printTicket=async code=>{
  const d=await api(
    '/api/bookings/lookup?q='+encodeURIComponent(code)
  );

  const bookings=d.bookings.filter(b=>
    (b.group_code||b.booking_code)===code
  );

  if(!bookings.length)return;

  if(bookings.some(b=>b.status!=='approved')){
    alert('رسید کے لیے تمام سیٹوں کی منظوری ضروری ہے');
    return;
  }

  const b=bookings[0];
  const total=bookings.reduce((sum,x)=>sum+Number(x.fare),0);
  const seats=bookings.map(x=>x.seat_no).sort((a,b)=>a-b);

  const w=window.open('','_blank');
  if(!w){
    alert('رسید کھولنے کے لیے Pop-ups کی اجازت دیں');
    return;
  }

  w.document.write(`
    <!doctype html>
    <html lang="ur" dir="rtl">
    <head>
      <meta charset="utf-8">
      <title>Waraich Express Ticket</title>
      <style>
        body{font-family:Arial,sans-serif;padding:30px;color:#172033}
        .ticket{max-width:650px;margin:auto;border:2px solid #082d72;padding:25px;border-radius:15px}
        .logo{width:230px;max-height:100px;object-fit:contain}
        h2{text-align:center;color:#082d72}
        .line{border-bottom:1px solid #ddd;padding:9px 0}
        .total{font-size:22px;color:#e51d2a;font-weight:bold}
        .signature{width:170px;max-height:90px;object-fit:contain}
        @media print{button{display:none}}
      </style>
    </head>
    <body>
      <div class="ticket">
        <center><img class="logo" src="/assets/waraich-express-logo.png"></center>
        <h2>سفر کی رسید / ٹکٹ</h2>
        <div class="line">بکنگ کوڈ: ${code}</div>
        <div class="line">مسافر: ${b.passenger_name}</div>
        <div class="line">موبائل: ${b.phone}</div>
        <div class="line">تاریخ سفر: ${b.travel_date}</div>
        <div class="line">روٹ: ${b.from_name} → ${b.to_name}</div>
        <div class="line">سیٹ نمبر: ${seats.join(', ')}</div>
        <div class="line">کل سیٹیں: ${seats.length}</div>
        <div class="line total">کل کرایہ: ${money(total)}</div>
        <br>
        <center>
          <img class="signature" src="/assets/owner-signature.png">
          <p>دستخط / انتظامیہ</p>
        </center>
        <center><button onclick="window.print()">پرنٹ / PDF محفوظ کریں</button></center>
      </div>
    </body>
    </html>
  `);

  w.document.close();
};

$('travelDate').min=new Date().toISOString().slice(0,10);
$('travelDate').value=$('travelDate').min;

loadConfig().catch(e=>{
  document.querySelector('#booking').insertAdjacentHTML(
    'beforeend',
    `<p class="error">${e.message} — Cloudflare D1 setup چیک کریں۔</p>`
  );
});
