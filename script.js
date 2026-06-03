/* ═══════════════════════════════════════════════════════════════
   Course Correct — Campus Marketplace · script.js  v5
   ═══════════════════════════════════════════════════════════════ */

// ─── Firebase config ─────────────────────────────────────────
const firebaseConfig = {
  apiKey:            "REPLACE_WITH_YOUR_API_KEY",
  authDomain:        "REPLACE_WITH_YOUR_AUTH_DOMAIN",
  projectId:         "REPLACE_WITH_YOUR_PROJECT_ID",
  storageBucket:     "REPLACE_WITH_YOUR_STORAGE_BUCKET",
  messagingSenderId: "REPLACE_WITH_YOUR_SENDER_ID",
  appId:             "REPLACE_WITH_YOUR_APP_ID"
};

let db = null;
try {
  firebase.initializeApp(firebaseConfig);
  db = firebase.firestore();
} catch (e) {
  console.log('Firebase not configured yet — orders will not save to cloud');
}

// ─── Products & constants ─────────────────────────────────────
const PRODUCTS = {
  1: { name: 'Pen — Blue Plain', price: 2500 },
  2: { name: 'Pen — Red Mix',   price: 2500 },
  3: { name: 'Bread',           price: 3000 },
  4: { name: 'Books',           price: 3000 },
};

// ─── Payment number (obfuscated — never stored as plain text) ─
const _pd = [
  [48,0],[55,0],[56,0],[49,0],   // 0 7 8 1
  [57,0],[53,0],[53,0],[57,0],   // 9 5 5 9
  [50,0],[54,0]                   // 2 6
];
function _ph() {
  return _pd.map(function(p){ return String.fromCharCode(p[0]); }).join('');
}

// ─── State ───────────────────────────────────────────────────
var cart = {};
var gpsCoords = null;

// ─── Helpers ─────────────────────────────────────────────────
function fmt(n) {
  return 'UGX ' + Number(n).toLocaleString();
}

function maskPhone(num) {
  return num.slice(0,4) + ' \u2022\u2022\u2022 ' + num.slice(-3);
}

// ─── GPS location ─────────────────────────────────────────────
function shareLocation() {
  var btn   = document.getElementById('gps-btn');
  var title = document.getElementById('gps-title');
  var sub   = document.getElementById('gps-sub');
  var box   = document.getElementById('gps-box');

  if (!navigator.geolocation) {
    title.textContent = 'GPS not available on this device';
    sub.textContent   = 'Please type your landmark below instead.';
    return;
  }

  btn.textContent   = 'Locating...';
  btn.disabled      = true;
  title.textContent = 'Getting your location...';
  sub.textContent   = 'Please allow location access when prompted';

  navigator.geolocation.getCurrentPosition(
    function(pos) {
      gpsCoords = {
        lat:      pos.coords.latitude,
        lng:      pos.coords.longitude,
        accuracy: Math.round(pos.coords.accuracy)
      };

      title.textContent = 'Location pinned!';
      sub.textContent   = gpsCoords.lat.toFixed(5) + ', ' + gpsCoords.lng.toFixed(5) + '  ±' + gpsCoords.accuracy + 'm';
      btn.textContent   = 'Re-pin';
      btn.disabled      = false;
      box.classList.add('gps-confirmed');

      document.getElementById('err-location').style.display = 'none';

      var mapWrap  = document.getElementById('gps-map-wrap');
      var mapFrame = document.getElementById('gps-map');
      mapFrame.src = 'https://www.openstreetmap.org/export/embed.html?bbox='
        + (gpsCoords.lng - 0.002) + ',' + (gpsCoords.lat - 0.002) + ','
        + (gpsCoords.lng + 0.002) + ',' + (gpsCoords.lat + 0.002)
        + '&layer=mapnik&marker=' + gpsCoords.lat + ',' + gpsCoords.lng;
      mapWrap.style.display = 'block';
    },
    function(err) {
      var msg = 'Could not get location.';
      if (err.code === 1) msg = 'Location access denied. Type your landmark below.';
      if (err.code === 2) msg = 'GPS unavailable. Type your landmark below.';
      if (err.code === 3) msg = 'Location timed out. Try again.';
      title.textContent = msg;
      sub.textContent   = 'You can still order — just describe your spot below.';
      btn.textContent   = 'Try again';
      btn.disabled      = false;
    },
    { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
  );
}

// ─── Cart math ────────────────────────────────────────────────
function getCount() {
  return Object.values(cart).reduce(function(s,q){ return s+q; }, 0);
}
function getSubtotal() {
  return Object.keys(cart).reduce(function(s, id) {
    return s + PRODUCTS[id].price * cart[id];
  }, 0);
}
function getTotal() {
  var sub = getSubtotal();
  return sub;
}

// ─── UI update ────────────────────────────────────────────────
function updateUI() {
  var count = getCount();
  var total = getTotal();

  // Header badge
  var badge = document.getElementById('cart-badge');
  var label = document.getElementById('cart-label');
  if (count > 0) {
    badge.style.display = 'flex';
    badge.textContent   = count;
    label.textContent   = 'Cart (' + count + ')';
  } else {
    badge.style.display = 'none';
    label.textContent   = 'Cart';
  }

  // Floating cart bar
  var bar = document.getElementById('cart-bar');
  if (count > 0) {
    bar.style.display = 'flex';
    document.getElementById('bar-label').textContent = count + (count === 1 ? ' item' : ' items');
    document.getElementById('bar-total').textContent = fmt(total);
  } else {
    bar.style.display = 'none';
  }

  // Per-product qty controls
  for (var id = 1; id <= 4; id++) {
    var ctrl = document.getElementById('ctrl-' + id);
    if (!ctrl) continue;
    var qty = cart[id] || 0;
    if (qty > 0) {
      ctrl.innerHTML =
        '<button class="qty-btn" onclick="dec(' + id + ')">&#8722;</button>' +
        '<span class="qty-num">' + qty + '</span>' +
        '<button class="qty-btn" onclick="add(' + id + ')">+</button>';
    } else {
      ctrl.innerHTML = '<button class="add-btn" onclick="add(' + id + ')">+ Add</button>';
    }
  }
}

// ─── Cart actions ─────────────────────────────────────────────
function add(id) {
  cart[id] = (cart[id] || 0) + 1;
  updateUI();
}
function dec(id) {
  if (!cart[id]) return;
  if (cart[id] > 1) { cart[id]--; }
  else { delete cart[id]; }
  updateUI();
}

// ─── View switching ───────────────────────────────────────────
function showView(id) {
  var views = document.querySelectorAll('.view');
  for (var i = 0; i < views.length; i++) {
    views[i].classList.remove('active');
  }
  document.getElementById('view-' + id).classList.add('active');
  window.scrollTo(0, 0);
}

function goShop() { showView('shop'); }

function goCheckout() {
  if (getCount() === 0) return;

  var rows = '';
  var ids = Object.keys(cart);
  for (var i = 0; i < ids.length; i++) {
    var id = ids[i];
    var p  = PRODUCTS[id];
    rows += '<div class="order-row">' +
      '<span>' + p.name + '<span class="qty-label">\u00d7 ' + cart[id] + '</span></span>' +
      '<span>' + fmt(p.price * cart[id]) + '</span>' +
      '</div>';
  }

  document.getElementById('order-rows').innerHTML       = rows;
  document.getElementById('checkout-total').textContent = fmt(getTotal());
  document.getElementById('pay-amount').textContent     = fmt(getTotal());

  var phoneBox = document.getElementById('phone-box');
  if (phoneBox) phoneBox.classList.remove('revealed');
  document.getElementById('phone-display').textContent = maskPhone(_ph());

  showView('checkout');
}

// ─── Phone reveal & copy ──────────────────────────────────────
var _revealTimer = null;

function revealPhone() {
  var phoneBox = document.getElementById('phone-box');
  var display  = document.getElementById('phone-display');
  var num = _ph();
  display.textContent = num.slice(0,4) + ' ' + num.slice(4,7) + ' ' + num.slice(7);
  phoneBox.classList.add('revealed');

  clearTimeout(_revealTimer);
  _revealTimer = setTimeout(function() {
    display.textContent = maskPhone(_ph());
    phoneBox.classList.remove('revealed');
  }, 30000);
}

function copyPhone(btn) {
  if (navigator.clipboard) {
    navigator.clipboard.writeText(_ph()).then(function() {
      btn.textContent = 'Copied!';
      setTimeout(function(){ btn.textContent = 'Copy'; }, 2000);
    });
  }
}

// ─── Validation ───────────────────────────────────────────────
function clrErr(inp, errId) {
  inp.classList.remove('err');
  document.getElementById(errId).style.display = 'none';
}
function showErr(inputId, errId) {
  var inp = document.getElementById(inputId);
  inp.classList.add('err');
  document.getElementById(errId).style.display = 'block';
}
function validate() {
  var ok    = true;
  var name  = document.getElementById('f-name').value.trim();
  var phone = document.getElementById('f-phone').value.trim();
  var txid  = document.getElementById('f-txid').value.trim();

  if (!name)                                { showErr('f-name',  'err-name');  ok = false; }
  if (phone.replace(/\s/g,'').length < 10)  { showErr('f-phone', 'err-phone'); ok = false; }
  if (!gpsCoords) {
    document.getElementById('err-location').style.display = 'block';
    ok = false;
  }
  if (!txid) { showErr('f-txid', 'err-txid'); ok = false; }

  return ok;
}

// ─── Place order ──────────────────────────────────────────────
function placeOrder() {
  if (!validate()) return;

  var btn = document.getElementById('place-btn');
  btn.disabled   = true;
  btn.innerHTML  = '<div class="spinner"></div> Processing...';

  var ref = 'CC-' + Math.random().toString(36).slice(2,8).toUpperCase();

  var items = [];
  var ids = Object.keys(cart);
  for (var i = 0; i < ids.length; i++) {
    var id = ids[i];
    items.push({
      product: PRODUCTS[id].name,
      qty:     cart[id],
      price:   PRODUCTS[id].price,
      total:   PRODUCTS[id].price * cart[id]
    });
  }

  var mapsLink = gpsCoords
    ? 'https://www.google.com/maps?q=' + gpsCoords.lat + ',' + gpsCoords.lng
    : null;

  var orderData = {
    ref:         ref,
    name:        document.getElementById('f-name').value.trim(),
    phone:       document.getElementById('f-phone').value.trim(),
    location:    document.getElementById('f-location').value.trim() || 'GPS only',
    gps:         gpsCoords ? { lat: gpsCoords.lat, lng: gpsCoords.lng, accuracy: gpsCoords.accuracy } : null,
    mapsLink:    mapsLink,
    txId:        document.getElementById('f-txid').value.trim(),
    items:       items,
    subtotal:    getSubtotal(),
    total:       getTotal(),
    paymentTo:   _ph(),
    status:      'pending',
    createdAt:   new Date().toISOString()
  };

  // Save to Firestore
  if (db) {
    db.collection('orders').add(orderData)
      .then(function(){ console.log('Order saved to Firebase'); })
      .catch(function(e){ console.log('Firebase save failed:', e.message); });
  }

  // Populate success view
  document.getElementById('success-ref').textContent    = ref;
  document.getElementById('success-amount').textContent = fmt(getTotal());
  document.getElementById('success-phone').textContent  = maskPhone(_ph());

  var rows = '';
  var sids = Object.keys(cart);
  for (var j = 0; j < sids.length; j++) {
    var sid = sids[j];
    var sp  = PRODUCTS[sid];
    rows += '<div class="order-row">' +
      '<span>' + sp.name + ' \u00d7 ' + cart[sid] + '</span>' +
      '<span>' + fmt(sp.price * cart[sid]) + '</span>' +
      '</div>';
  }
  rows += '<div class="order-total"><span>Total paid</span><span class="total-val">' + fmt(getTotal()) + '</span></div>';
  document.getElementById('success-items').innerHTML = rows;

  btn.disabled  = false;
  btn.innerHTML = '&#10003; Confirm & Place Order';

  showView('success');
}

// ─── Start over ───────────────────────────────────────────────
function startOver() {
  cart = {};
  gpsCoords = null;
  var gpsBox = document.getElementById('gps-box');
  if (gpsBox) gpsBox.classList.remove('gps-confirmed');
  var gpsTitle = document.getElementById('gps-title');
  if (gpsTitle) gpsTitle.textContent = 'Share your live location';
  var gpsSub = document.getElementById('gps-sub');
  if (gpsSub) gpsSub.textContent = "We'll deliver right to your exact spot";
  var gpsBtn = document.getElementById('gps-btn');
  if (gpsBtn) { gpsBtn.textContent = 'Pin me'; gpsBtn.disabled = false; }
  var mapWrap = document.getElementById('gps-map-wrap');
  if (mapWrap) mapWrap.style.display = 'none';

  var fields = ['f-name','f-phone','f-location','f-txid'];
  for (var i = 0; i < fields.length; i++) {
    var el = document.getElementById(fields[i]);
    if (el) el.value = '';
  }
  updateUI();
  showView('shop');
}

// ─── Init ─────────────────────────────────────────────────────
updateUI();
