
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

function esc(v){
  return String(v??'').replace(/[&<>"']/g,c=>({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
  }[c]));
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
      `<option value="${s.id}">${esc(s.name)}</option>`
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
      <span>${esc(s.from_name)} → ${esc(s.to_name)}</span>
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

/* Route-based seat availability */
async function searchSeats(e){
  if(e)e.preventDefault();

  const date=$('travelDate').value;
  const from=$('fromStop').value;
  const to=$('toStop').value;

  if(!date){
    alert('سفر کی تاریخ منتخب کریں');
    return;
  }

  if(calcFare(from,to)===null){
    alert('براہ کرم درست روٹ منتخب کریں');
    return;
  }

  const url=
    `/api/bookings/seats?date=${encodeURIComponent(date)}`+
    `&from=${encodeURIComponent(from)}`+
    `&to=${encodeURIComponent(to)}`;

  const d=await api(url);

  availableSeats=d.unavailable.map(Number);
  selectedSeats=[];

  $('seatMap').innerHTML=seatMarkup();
  $('seatSection').classList.remove('hidden');

  updateSelectedText();
}

$('seatMap').addEventListener('click',e=>{
  const b=e.target.closest('[data-seat]');
  if(!b||b.disabled)return;

  const seat=Number(b.dataset.seat);

  selectedSeats=selectedSeats.includes(seat)
    ?selectedSeats.filter(n=>n!==seat)
    :[...selectedSeats,seat];

  $('seatMap').innerHTML=seatMarkup();
  updateSelectedText();
});

/* Reset selected seats when route or date changes */
function resetSeatSelection(){
  selectedSeats=[];
  availableSeats=[];
  $('seatSection').classList.add('hidden');
  updateSelectedText();
}

$('fromStop').addEventListener('change',()=>{
  resetSeatSelection();
  updateFare();
});

$('toStop').addEventListener('change',()=>{
  resetSeatSelection();
  updateFare();
});

$('travelDate').addEventListener('change',resetSeatSelection);

$('searchForm').addEventListener('submit',e=>
  searchSeats(e).catch(err=>alert(err.message))
);

/* Submit multi-seat booking */
$('bookingForm').addEventListener('submit',async e=>{
  e.preventDefault();

  if(!selectedSeats.length){
    showMessage(
      $('bookingMessage'),
      'پہلے ایک یا زیادہ سیٹیں منتخب کریں',
      'error'
    );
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
      `درخواست موصول ہوگئی۔ بکنگ کوڈ: ${d.booking_code}۔ سیٹیں: ${d.seats.join(', ')}۔ کل کرایہ: ${money(d.total_fare)}۔ منظوری کے بعد PDF رسید دستیاب ہوگی۔`
    );

    selectedSeats=[];
    await searchSeats();

  }catch(err){
    showMessage($('bookingMessage'),err.message,'error');
  }
});

/* Load PDF library */
let pdfLibraryPromise;

function loadPDFLibrary(){
  if(window.jspdf?.jsPDF)return Promise.resolve(window.jspdf.jsPDF);
  if(pdfLibraryPromise)return pdfLibraryPromise;

  pdfLibraryPromise=new Promise((resolve,reject)=>{
    const s=document.createElement('script');

    s.src='https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.2/jspdf.umd.min.js';

    s.onload=()=>resolve(window.jspdf.jsPDF);

    s.onerror=()=>reject(
      Error('PDF library could not be loaded. Check internet connection.')
    );

    document.head.appendChild(s);
  });

  return pdfLibraryPromise;
}

async function imageData(url){
  try{
    const r=await fetch(url);
    if(!r.ok)return null;

    const blob=await r.blob();

    return await new Promise(resolve=>{
      const reader=new FileReader();
      reader.onload=()=>resolve(reader.result);
      reader.onerror=()=>resolve(null);
      reader.readAsDataURL(blob);
    });

  }catch{
    return null;
  }
}

async function getGroup(code){
  const d=await api(
    '/api/bookings/lookup?q='+encodeURIComponent(code)
  );

  const rows=d.bookings.filter(
    b=>(b.group_code||b.booking_code)===code
  );

  if(!rows.length)throw Error('Booking not found');

  if(rows.some(b=>b.status!=='approved')){
    throw Error(
      'All seats in this booking must be approved before issuing a receipt.'
    );
  }

  const first=rows[0];

  return {
    code,
    passenger:first.passenger_name,
    phone:first.phone,
    date:first.travel_date,
    from:first.from_name,
    to:first.to_name,
    seats:rows.map(x=>Number(x.seat_no)).sort((a,b)=>a-b),
    count:rows.length,
    perSeat:Number(first.fare),
    total:rows.reduce((sum,x)=>sum+Number(x.fare),0)
  };
}

async function createReceiptPDF(data){
  const JsPDF=await loadPDFLibrary();

  const doc=new JsPDF({
    orientation:'portrait',
    unit:'mm',
    format:'a4'
  });

  const logo=await imageData('/assets/waraich-express-logo.png');
  const signature=await imageData('/assets/owner-signature.png');

  const blue=[8,45,114];
  const dark=[30,41,59];
  const grey=[100,116,139];
  const pageW=210;

  doc.setDrawColor(...blue);
  doc.setLineWidth(1.1);
  doc.roundedRect(12,12,186,273,4,4);

  if(logo){
    doc.addImage(logo,'PNG',65,18,80,30,'logo','FAST');
  }

  doc.setTextColor(...blue);
  doc.setFont('helvetica','bold');
  doc.setFontSize(20);
  doc.text('WARAICH EXPRESS',pageW/2,57,{align:'center'});

  doc.setFontSize(12);
  doc.text(
    'TRAVEL TICKET / PAYMENT RECEIPT',
    pageW/2,
    66,
    {align:'center'}
  );

  doc.setFillColor(235,241,250);
  doc.roundedRect(20,74,170,13,2,2,'F');

  doc.setFontSize(10);
  doc.setTextColor(...blue);
  doc.text('BOOKING REFERENCE',25,82);

  doc.setFont('helvetica','bold');
  doc.text(data.code,185,82,{align:'right'});

  const rows=[
    ['BOOKING STATUS','APPROVED'],
    ['PASSENGER NAME',data.passenger],
    ['PHONE NUMBER',data.phone],
    ['TRAVEL DATE',data.date],
    ['DEPARTURE',data.from],
    ['DESTINATION',data.to],
    ['SEAT NUMBERS',data.seats.join(', ')],
    ['TOTAL SEATS',String(data.count)],
    ['FARE PER SEAT',money(data.perSeat)]
  ];

  let y=101;

  rows.forEach(([label,value])=>{
    doc.setDrawColor(220,226,235);
    doc.line(22,y+5,188,y+5);

    doc.setFont('helvetica','bold');
    doc.setFontSize(9);
    doc.setTextColor(...grey);
    doc.text(label,25,y);

    doc.setFont('helvetica','normal');
    doc.setFontSize(10);
    doc.setTextColor(...dark);

    const lines=doc.splitTextToSize(String(value),85);
    doc.text(lines,185,y,{align:'right'});

    y+=Math.max(13,lines.length*5+5);
  });

  doc.setFillColor(8,45,114);
  doc.roundedRect(22,y+3,166,20,3,3,'F');

  doc.setTextColor(255,255,255);
  doc.setFont('helvetica','bold');
  doc.setFontSize(11);
  doc.text('TOTAL FARE',29,y+15);

  doc.setFontSize(15);
  doc.text(money(data.total),181,y+15,{align:'right'});

  if(signature){
    doc.addImage(signature,'PNG',140,y+35,38,20,'signature','FAST');
  }

  doc.setTextColor(...dark);
  doc.setFontSize(9);
  doc.text('Authorized Signature',159,y+60,{align:'center'});

  doc.setTextColor(...grey);
  doc.setFontSize(9);
  doc.text(
    'Thank you for choosing Waraich Express.',
    pageW/2,
    270,
    {align:'center'}
  );

  doc.text(
    'Have a safe and pleasant journey!',
    pageW/2,
    276,
    {align:'center'}
  );

  return doc;
}

function fileName(code){
  return `Waraich-Express-${String(code).replace(/[^a-z0-9-]/gi,'')}.pdf`;
}

async function shareTicketPDF(code){
  try{
    const data=await getGroup(code);
    const doc=await createReceiptPDF(data);
    const blob=doc.output('blob');

    const file=new File(
      [blob],
      fileName(code),
      {type:'application/pdf'}
    );

    if(
      navigator.canShare&&
      navigator.canShare({files:[file]})&&
      navigator.share
    ){
      await navigator.share({
        files:[file],
        title:'Waraich Express Ticket',
        text:'Waraich Express travel ticket'
      });
    }else{
      doc.save(fileName(code));

      alert(
        'Your PDF has been downloaded. Open WhatsApp, select the contact, and attach this PDF.'
      );
    }

  }catch(err){
    if(err.name!=='AbortError'){
      alert(err.message||'PDF sharing failed');
    }
  }
}

async function printTicket(code){
  try{
    const data=await getGroup(code);
    const doc=await createReceiptPDF(data);
    const blob=doc.output('blob');
    const url=URL.createObjectURL(blob);

    const w=window.open(url,'_blank');

    if(!w){
      doc.save(fileName(code));
      alert('PDF downloaded. Open it to print.');
      return;
    }

    setTimeout(()=>URL.revokeObjectURL(url),60000);

  }catch(err){
    alert(err.message||'Could not create PDF');
  }
}

window.printTicket=printTicket;
window.shareTicketPDF=shareTicketPDF;

/* Booking lookup */
$('lookupForm').addEventListener('submit',async e=>{
  e.preventDefault();

  try{
    const d=await api(
      '/api/bookings/lookup?q='+
      encodeURIComponent($('lookupCode').value)
    );

    const groups=new Map();

    d.bookings.forEach(b=>{
      const code=b.group_code||b.booking_code;

      if(!groups.has(code))groups.set(code,[]);
      groups.get(code).push(b);
    });

    $('lookupResult').innerHTML=[...groups.entries()]
      .map(([code,rows])=>{
        const b=rows[0];
        const approved=rows.every(x=>x.status==='approved');

        return `<div class="panel">
          <b>${esc(code)}</b> — ${esc(approved?'approved':b.status)}
          <p>${esc(b.passenger_name)} | Seats: ${rows.map(x=>esc(x.seat_no)).join(', ')} | ${money(rows.reduce((s,x)=>s+Number(x.fare),0))}</p>

          ${approved?`
            <button class="btn primary"
              onclick="printTicket('${esc(code)}')">
              Download / Print PDF
            </button>

            <button class="btn dark"
              onclick="shareTicketPDF('${esc(code)}')">
              Share PDF on WhatsApp
            </button>
          `:''}
        </div>`;
      }).join('')||'کوئی ریکارڈ نہیں ملا';

  }catch(err){
    $('lookupResult').textContent=err.message;
  }
});

$('travelDate').min=new Date().toISOString().slice(0,10);
$('travelDate').value=$('travelDate').min;

loadConfig().catch(e=>{
  document.querySelector('#booking').insertAdjacentHTML(
    'beforeend',
    `<p class="error">${esc(e.message)} — Cloudflare D1 setup چیک کریں۔</p>`
  );
});
