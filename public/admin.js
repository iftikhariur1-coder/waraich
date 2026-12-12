
const $ = id => document.getElementById(id);
const money = n => `Rs ${Number(n || 0).toLocaleString('en-PK')}`;

async function api(url, opts = {}) {
  const r = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(opts.headers || {})
    },
    ...opts
  });
  const d = await r.json().catch(() => ({error:'Invalid response'}));
  if (!r.ok) throw Error(d.error || 'Request failed');
  return d;
}

function msg(id, t, err = false) {
  $(id).textContent = t;
  $(id).className = 'message ' + (err ? 'error' : 'success');
}

async function check() {
  try {
    await api('/api/admin/me');
    $('loginPanel').classList.add('hidden');
    $('adminPanel').classList.remove('hidden');
    await refresh();
  } catch (e) {
    $('loginPanel').classList.remove('hidden');
    $('adminPanel').classList.add('hidden');
  }
}

$('loginForm').addEventListener('submit', async e => {
  e.preventDefault();
  try {
    await api('/api/admin/login', {
      method:'POST',
      body:JSON.stringify({password:$('adminPassword').value})
    });
    msg('loginMessage','لاگ اِن کامیاب');
    await check();
  } catch(e) {
    msg('loginMessage',e.message,true);
  }
});

$('logoutBtn').onclick = async () => {
  try {
    await api('/api/admin/logout',{method:'POST'});
    check();
  } catch(e) {
    alert(e.message);
  }
};

$('refreshBookings').onclick = () => refresh();

async function refresh() {
  try {
    const [b,c] = await Promise.all([
      api('/api/admin/bookings'),
      api('/api/config')
    ]);

    window.adminConfig = c;

    $('stats').innerHTML = [
      ['کل بکنگ درخواستیں',b.stats.total],
      ['زیر التوا',b.stats.pending],
      ['منظور شدہ',b.stats.approved],
      ['منظور شدہ کرایہ',money(b.stats.revenue)]
    ].map(x=>`
      <div class="stat">
        ${x[0]}
        <strong>${x[1]}</strong>
      </div>
    `).join('');

    $('bookingRows').innerHTML = b.bookings.map(x=>`
      <tr>
        <td><b>${x.booking_code}</b></td>
        <td>${x.passenger_name}</td>
        <td>${x.phone}</td>
        <td>${x.travel_date}</td>
        <td>${x.from_name} → ${x.to_name}</td>
        <td>
          ${x.seat_no}
          <br>
          <small>${x.seat_count} سیٹیں</small>
        </td>
        <td><b>${money(x.fare)}</b></td>
        <td>
          ${x.status}
          <br>
          ${
            x.status==='pending'
            ?`
              <button class="btn primary"
                onclick="updateBookingStatus('${x.booking_code}','approved')">
                منظور کریں
              </button>
              <button class="btn dark"
                onclick="updateBookingStatus('${x.booking_code}','rejected')">
                مسترد کریں
              </button>
            `:''
          }
          ${
            x.status==='approved'
            ?`
              <button class="btn outline"
                onclick="updateBookingStatus('${x.booking_code}','cancelled')">
                منسوخ کریں
              </button>
            `:''
          }
        </td>
      </tr>
    `).join('') || '<tr><td colspan="8">ابھی کوئی بکنگ نہیں</td></tr>';

    renderFare(c);
    await loadBlocks();

  } catch(e) {
    alert('ڈیش بورڈ اپ ڈیٹ نہیں ہوسکا: '+e.message);
  }
}

function renderFare(c) {
  $('fareEditor').innerHTML = c.segments.map(s=>`
    <div class="fare-row">
      <b>${s.from_name} → ${s.to_name}</b>
      <span>موجودہ: ${money(s.fare)}</span>
      <input type="number" min="0"
        data-segment="${s.id}" value="${s.fare}">
    </div>
  `).join('');
}

window.updateBookingStatus = async (code,newStatus) => {
  try {
    await api('/api/admin/bookings/status',{
      method:'POST',
      body:JSON.stringify({
        booking_code:code,
        status:newStatus
      })
    });

    await refresh();
    alert('پوری بکنگ کا اسٹیٹس تبدیل ہوگیا۔');
  } catch(e) {
    alert(e.message);
  }
};

$('saveFares').onclick = async () => {
  try {
    const fares = [...document.querySelectorAll('[data-segment]')]
      .map(x=>({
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
  const date = $('blockDate').value;
  if(!date)return;

  const d = await api('/api/admin/blocks?date='+date);

  $('blockedList').innerHTML = d.blocks.map(x=>`
    <span class="blocked-chip">
      سیٹ ${x.seat_no} — ${x.reason||'بلاک'}
    </span>
  `).join('');
}

$('blockDate').value = new Date().toISOString().slice(0,10);
$('blockDate').onchange = loadBlocks;

$('blockSeatBtn').onclick = async () => {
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

$('unblockSeatBtn').onclick = async () => {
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

check();
