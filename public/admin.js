
const $ = id => document.getElementById(id);
const money = n => `Rs ${Number(n || 0).toLocaleString('en-PK')}`;

async function api(url, opts = {}) {
  const r = await fetch(url, {
    headers: {'Content-Type':'application/json',...(opts.headers||{})},
    ...opts
  });
  const d = await r.json().catch(() => ({error:'Invalid response'}));
  if (!r.ok) throw Error(d.error || 'Request failed');
  return d;
}

function msg(id,t,err=false) {
  $(id).textContent=t;
  $(id).className='message '+(err?'error':'success');
}

async function check() {
  try {
    await api('/api/admin/me');
    $('loginPanel').classList.add('hidden');
    $('adminPanel').classList.remove('hidden');
    await refresh();
  } catch(e) {
    $('loginPanel').classList.remove('hidden');
    $('adminPanel').classList.add('hidden');
  }
}

$('loginForm').addEventListener('submit',async e=>{
  e.preventDefault();
  try {
    await api('/api/admin/login',{
      method:'POST',
      body:JSON.stringify({password:$('adminPassword').value})
    });
    msg('loginMessage','لاگ اِن کامیاب');
    await check();
  } catch(e) {
    msg('loginMessage',e.message,true);
  }
});

$('logoutBtn').onclick=async()=>{
  try {
    await api('/api/admin/logout',{method:'POST'});
    check();
  } catch(e) {
    alert(e.message);
  }
};

$('refreshBookings').onclick=()=>refresh();

async function refresh({silent=false} = {}) {
  try {
    const [b,c]=await Promise.all([
      api('/api/admin/bookings'),
      api('/api/config')
    ]);

    window.adminConfig=c;
    handleBookingSnapshot(b.bookings || []);

    $('stats').innerHTML=[
      ['کل بکنگ درخواستیں',b.stats.total],
      ['زیر التوا',b.stats.pending],
      ['منظور شدہ',b.stats.approved],
      ['منظور شدہ کرایہ',money(b.stats.revenue)]
    ].map(x=>`
      <div class="stat">${x[0]}<strong>${x[1]}</strong></div>
    `).join('');

    $('bookingRows').innerHTML=b.bookings.map(x=>{
      const code=esc(x.booking_code);
      return `
      <tr>
        <td><b>${code}</b></td>
        <td>${esc(x.passenger_name)}</td>
        <td>${esc(x.phone)}</td>
        <td>${esc(x.travel_date)}</td>
        <td>${esc(x.from_name)} → ${esc(x.to_name)}</td>
        <td>${esc(x.seat_no)}<br><small>${x.seat_count} سیٹیں</small></td>
        <td><b>${money(x.fare)}</b></td>
        <td>
          ${esc(x.status)}
          <br>
          ${x.status==='pending'?`
            <button class="btn primary"
              onclick="updateBookingStatus('${code}','approved')">منظور کریں</button>
            <button class="btn dark"
              onclick="updateBookingStatus('${code}','rejected')">مسترد کریں</button>
          `:''}
          ${x.status==='approved'?`
            <button class="btn outline"
              onclick="updateBookingStatus('${code}','cancelled')">منسوخ کریں</button>
            <button class="btn primary"
              onclick="adminPrintTicket('${code}')">Download / Print PDF</button>
            <button class="btn dark"
              onclick="adminShareTicketPDF('${code}')">Share PDF on WhatsApp</button>
          `:''}
        </td>
      </tr>`;
    }).join('')||'<tr><td colspan="8">ابھی کوئی بکنگ نہیں</td></tr>';

    renderFare(c);
    await loadBlocks();
  } catch(e) {
    if (!silent) alert('ڈیش بورڈ اپ ڈیٹ نہیں ہوسکا: '+e.message);
  }
}

function esc(v) {
  return String(v??'').replace(/[&<>"']/g,c=>({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
  }[c]));
}

function renderFare(c) {
  $('fareEditor').innerHTML=c.segments.map(s=>`
    <div class="fare-row">
      <b>${esc(s.from_name)} → ${esc(s.to_name)}</b>
      <span>موجودہ: ${money(s.fare)}</span>
      <input type="number" min="0" data-segment="${s.id}" value="${s.fare}">
    </div>
  `).join('');
}

window.updateBookingStatus=async(code,newStatus)=>{
  try {
    await api('/api/admin/bookings/status',{
      method:'POST',
      body:JSON.stringify({booking_code:code,status:newStatus})
    });
    await refresh();
    alert('پوری بکنگ کا اسٹیٹس تبدیل ہوگیا۔');
  } catch(e) {
    alert(e.message);
  }
};

$('saveFares').onclick=async()=>{
  try {
    const fares=[...document.querySelectorAll('[data-segment]')].map(x=>({
      id:Number(x.dataset.segment),
      fare:Number(x.value)
    }));
    await api('/api/admin/fares',{
      method:'POST',
      body:JSON.stringify({fares})
    });
    msg('fareMessage','کرائے محفوظ ہوگئے');
    await refresh();
  } catch(e) {
    msg('fareMessage',e.message,true);
  }
};

async function loadBlocks() {
  const date=$('blockDate').value;
  if(!date)return;
  const d=await api('/api/admin/blocks?date='+encodeURIComponent(date));
  $('blockedList').innerHTML=d.blocks.map(x=>`
    <span class="blocked-chip">سیٹ ${esc(x.seat_no)} — ${esc(x.reason||'بلاک')}</span>
  `).join('');
}

$('blockDate').value=new Date().toISOString().slice(0,10);
$('blockDate').onchange=loadBlocks;

$('blockSeatBtn').onclick=async()=>{
  try {
    await api('/api/admin/blocks',{
      method:'POST',
      body:JSON.stringify({
        seat_no:Number($('blockSeat').value),
        travel_date:$('blockDate').value,
        reason:$('blockReason').value
      })
    });
    msg('blockMessage','سیٹ بلاک ہوگئی');
    await loadBlocks();
  } catch(e) {
    msg('blockMessage',e.message,true);
  }
};

$('unblockSeatBtn').onclick=async()=>{
  try {
    await api('/api/admin/blocks/delete',{
      method:'POST',
      body:JSON.stringify({
        seat_no:Number($('blockSeat').value),
        travel_date:$('blockDate').value
      })
    });
    msg('blockMessage','سیٹ اَن بلاک ہوگئی');
    await loadBlocks();
  } catch(e) {
    msg('blockMessage',e.message,true);
  }
};

/* DATABASE BACKUP */

$('downloadBackup').onclick=async()=>{
  const button=$('downloadBackup');

  try {
    button.disabled=true;
    button.textContent='بیک اپ تیار ہو رہا ہے...';
    msg('backupMessage','ڈیٹابیس سے ڈیٹا حاصل کیا جا رہا ہے۔');

    const response=await fetch('/api/admin/backup',{
      method:'GET',
      credentials:'same-origin'
    });

    if(!response.ok){
      const error=await response.json().catch(()=>({}));
      throw Error(error.error||'بیک اپ ڈاؤن لوڈ نہیں ہوسکا');
    }

    const backup=await response.blob();

    if(!backup.size){
      throw Error('بیک اپ فائل خالی ہے');
    }

    const now=new Date();
    const stamp=[
      now.getFullYear(),
      String(now.getMonth()+1).padStart(2,'0'),
      String(now.getDate()).padStart(2,'0'),
      '-',
      String(now.getHours()).padStart(2,'0'),
      String(now.getMinutes()).padStart(2,'0'),
      String(now.getSeconds()).padStart(2,'0')
    ].join('');

    const filename=`Waraich-Express-Backup-${stamp}.json`;
    const url=URL.createObjectURL(backup);
    const link=document.createElement('a');

    link.href=url;
    link.download=filename;
    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(()=>URL.revokeObjectURL(url),60000);

    msg('backupMessage','بیک اپ کامیابی سے ڈاؤن لوڈ ہوگیا۔ موبائل کے Downloads فولڈر میں چیک کریں۔');

  } catch(e) {
    msg('backupMessage',e.message,true);
  } finally {
    button.disabled=false;
    button.textContent='Download Full Backup';
  }
};

/* PDF receipt functions */

let pdfLibraryPromise;

function loadPDFLibrary() {
  if(window.jspdf?.jsPDF)return Promise.resolve(window.jspdf.jsPDF);
  if(pdfLibraryPromise)return pdfLibraryPromise;

  pdfLibraryPromise=new Promise((resolve,reject)=>{
    const s=document.createElement('script');
    s.src='https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.2/jspdf.umd.min.js';
    s.onload=()=>resolve(window.jspdf.jsPDF);
    s.onerror=()=>reject(Error('PDF library load نہیں ہوسکی'));
    document.head.appendChild(s);
  });
  return pdfLibraryPromise;
}

async function imageData(url) {
  try {
    const r=await fetch(url);
    if(!r.ok)return null;
    const blob=await r.blob();
    return await new Promise(resolve=>{
      const reader=new FileReader();
      reader.onload=()=>resolve(reader.result);
      reader.onerror=()=>resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

async function getAdminGroup(code) {
  const d=await api('/api/bookings/lookup?q='+encodeURIComponent(code));
  const rows=d.bookings.filter(b=>(b.group_code||b.booking_code)===code);

  if(!rows.length)throw Error('Booking not found');
  if(rows.some(b=>b.status!=='approved')) {
    throw Error('تمام سیٹوں کی منظوری ضروری ہے');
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

async function makeAdminPDF(data) {
  const JsPDF=await loadPDFLibrary();
  const doc=new JsPDF({orientation:'portrait',unit:'mm',format:'a4'});
  const logo=await imageData('/assets/waraich-express-logo.png');
  const signature=await imageData('/assets/owner-signature.png');

  const blue=[8,45,114],dark=[30,41,59],grey=[100,116,139];

  doc.setDrawColor(...blue);
  doc.setLineWidth(1.1);
  doc.roundedRect(12,12,186,273,4,4);

  if(logo)doc.addImage(logo,'PNG',65,18,80,30,'logo','FAST');

  doc.setTextColor(...blue);
  doc.setFont('helvetica','bold');
  doc.setFontSize(20);
  doc.text('WARAICH EXPRESS',105,57,{align:'center'});
  doc.setFontSize(12);
  doc.text('TRAVEL TICKET / PAYMENT RECEIPT',105,66,{align:'center'});

  doc.setFillColor(235,241,250);
  doc.roundedRect(20,74,170,13,2,2,'F');
  doc.setFontSize(10);
  doc.text('BOOKING REFERENCE',25,82);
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

  doc.setFillColor(...blue);
  doc.roundedRect(22,y+3,166,20,3,3,'F');
  doc.setTextColor(255,255,255);
  doc.setFont('helvetica','bold');
  doc.setFontSize(11);
  doc.text('TOTAL FARE',29,y+15);
  doc.setFontSize(15);
  doc.text(money(data.total),181,y+15,{align:'right'});

  if(signature)doc.addImage(signature,'PNG',140,y+35,38,20,'signature','FAST');

  doc.setTextColor(...dark);
  doc.setFontSize(9);
  doc.text('Authorized Signature',159,y+60,{align:'center'});
  doc.setTextColor(...grey);
  doc.text('Thank you for choosing Waraich Express.',105,270,{align:'center'});
  doc.text('Have a safe and pleasant journey!',105,276,{align:'center'});

  return doc;
}

function adminPDFName(code) {
  return 'Waraich-Express-'+String(code).replace(/[^a-z0-9-]/gi,'')+'.pdf';
}

window.adminShareTicketPDF=async code=>{
  try {
    const data=await getAdminGroup(code);
    const doc=await makeAdminPDF(data);
    const file=new File([doc.output('blob')],adminPDFName(code),{
      type:'application/pdf'
    });

    if(navigator.share&&navigator.canShare&&navigator.canShare({files:[file]})) {
      await navigator.share({
        files:[file],
        title:'Waraich Express Ticket',
        text:'Waraich Express travel ticket'
      });
    } else {
      doc.save(adminPDFName(code));
      alert('PDF محفوظ ہوگئی۔ اب WhatsApp میں رابطہ منتخب کرکے PDF منسلک کریں۔');
    }
  } catch(e) {
    if(e.name!=='AbortError')alert(e.message);
  }
};

window.adminPrintTicket=async code=>{
  try {
    const data=await getAdminGroup(code);
    const doc=await makeAdminPDF(data);
    const url=URL.createObjectURL(doc.output('blob'));
    const w=window.open(url,'_blank');
    if(!w) {
      doc.save(adminPDFName(code));
      alert('PDF ڈاؤن لوڈ ہوگئی۔');
    }
    setTimeout(()=>URL.revokeObjectURL(url),60000);
  } catch(e) {
    alert(e.message);
  }
};


/* NEW BOOKING NOTIFICATIONS */
let notificationBaselineReady = false;
const seenBookingCodes = new Set();
let notificationAudioContext = null;
let pushRegistration = null;
let pushSubscribed = false;
let bookingPollingStarted = false;

function handleBookingSnapshot(bookings) {
  const current = new Set(
    bookings.map(item => String(item.group_code || item.booking_code || '')).filter(Boolean)
  );

  if (!notificationBaselineReady) {
    current.forEach(code => seenBookingCodes.add(code));
    notificationBaselineReady = true;
    return;
  }

  const newlyArrived = bookings.filter(item => {
    const code = String(item.group_code || item.booking_code || '');
    if (!code || seenBookingCodes.has(code)) return false;
    seenBookingCodes.add(code);
    return true;
  });

  if (newlyArrived.length) {
    newlyArrived.reverse().forEach(item => {
      playNewBookingSound();
      showNewBookingAlert(item);
    });
  }

  current.forEach(code => seenBookingCodes.add(code));
}

function playNewBookingSound() {
  if (!$('soundEnabled')?.checked) return;
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    if (!notificationAudioContext) notificationAudioContext = new AudioContextClass();
    if (notificationAudioContext.state === 'suspended') {
      notificationAudioContext.resume().catch(() => {});
    }
    const oscillator = notificationAudioContext.createOscillator();
    const gain = notificationAudioContext.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.value = 880;
    gain.gain.setValueAtTime(0.0001, notificationAudioContext.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.18, notificationAudioContext.currentTime + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, notificationAudioContext.currentTime + 0.45);
    oscillator.connect(gain);
    gain.connect(notificationAudioContext.destination);
    oscillator.start();
    oscillator.stop(notificationAudioContext.currentTime + 0.46);
  } catch (error) {
    console.warn('Notification sound unavailable:', error);
  }
}

function showNewBookingAlert(item) {
  const code = item.group_code || item.booking_code || '';
  const message = `نئی بکنگ: ${item.passenger_name || ''} | کوڈ: ${code} | سیٹیں: ${item.seat_no || ''}`;
  const alertBox = $('newBookingAlert');
  if (alertBox) {
    alertBox.textContent = message;
    alertBox.className = 'message success';
  }

  if (!pushSubscribed && 'Notification' in window && Notification.permission === 'granted') {
    const options = {
      body: message,
      icon: '/assets/waraich-express-logo.png',
      tag: String(code || Date.now()),
      data: {url: '/admin.html'}
    };
    try { new Notification('Waraich Express — نئی بکنگ', options); } catch {}
  }
}

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - base64String.length % 4) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  return Uint8Array.from([...raw].map(char => char.charCodeAt(0)));
}

async function getPushRegistration() {
  if (!('serviceWorker' in navigator)) throw Error('اس براؤزر میں Service Worker دستیاب نہیں');
  await navigator.serviceWorker.register('/sw.js');
  pushRegistration = await navigator.serviceWorker.ready;
  return pushRegistration;
}

async function enablePushNotifications() {
  const button = $('enablePushBtn');
  button.disabled = true;
  button.textContent = 'فعال کیا جا رہا ہے...';

  try {
    if (!window.isSecureContext) throw Error('Push Notification کے لیے HTTPS ضروری ہے');
    if (!('Notification' in window)) throw Error('اس براؤزر میں Notification API دستیاب نہیں');
    if (!('PushManager' in window)) throw Error('یہ براؤزر Push Notification سپورٹ نہیں کرتا');
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') throw Error('آپ نے Notification کی اجازت نہیں دی');

    const registration = await getPushRegistration();
    const keyResponse = await api('/api/admin/push/key');
    let subscription = await registration.pushManager.getSubscription();

    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(keyResponse.publicKey)
      });
    }

    await api('/api/admin/push/subscribe', {
      method: 'POST',
      body: JSON.stringify(subscription.toJSON())
    });
    pushSubscribed = true;

    if (window.AudioContext || window.webkitAudioContext) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      notificationAudioContext = new AudioContextClass();
      await notificationAudioContext.resume().catch(() => {});
    }

    msg('pushStatus', 'Push Notification اس ڈیوائس پر فعال ہوگئی۔');
    button.textContent = 'اطلاعات فعال ہیں';
  } catch (error) {
    msg('pushStatus', error.message || 'Notification فعال نہیں ہوسکی', true);
    button.textContent = 'دوبارہ کوشش کریں';
  } finally {
    button.disabled = false;
  }
}

$('enablePushBtn')?.addEventListener('click', enablePushNotifications);

async function updatePushStatus() {
  if (!('Notification' in window)) {
    msg('pushStatus', 'اس براؤزر میں Notification API دستیاب نہیں', true);
    return;
  }
  if (Notification.permission === 'granted') {
    msg('pushStatus', 'اس براؤزر میں Notification کی اجازت موجود ہے۔ Push کو سرور سے منسلک کرنے کے لیے بٹن دبائیں۔');
  } else if (Notification.permission === 'denied') {
    msg('pushStatus', 'Notification بلاک ہے۔ براؤزر کی Site Settings میں اجازت دیں۔', true);
  } else {
    msg('pushStatus', 'اطلاعات فعال کرنے کے لیے بٹن دبائیں۔');
  }
}

async function startBookingPolling() {
  if (bookingPollingStarted) return;
  bookingPollingStarted = true;
  try {
    if ('serviceWorker' in navigator) {
      await navigator.serviceWorker.register('/sw.js');
      pushRegistration = await navigator.serviceWorker.ready;
      pushSubscribed = !!(await pushRegistration.pushManager.getSubscription());
      if (pushSubscribed && $('enablePushBtn')) $('enablePushBtn').textContent = 'اطلاعات فعال ہیں';
    }
  } catch (error) {
    console.warn('Could not inspect push subscription:', error);
  }
  await updatePushStatus();
  setInterval(() => {
    if (!$('adminPanel')?.classList.contains('hidden')) {
      refresh({silent: true});
    }
  }, 20000);
}

const originalCheckForNotifications = check;
check = async function() {
  await originalCheckForNotifications();
  if (!$('adminPanel')?.classList.contains('hidden')) {
    startBookingPolling();
  }
};

check();
