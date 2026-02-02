// Gangsta Black — Orders (Track + History)
const CFG = (window.GB && window.GB.config) ? window.GB.config : {};
const FIREBASE_CONFIG = CFG.firebase || {};

const LS = {
  ORDERS_DATA: "gb_orders_data_v1",
  HISTORY: "gb_orders",
};

function loadLS(key, fallback){
  try{ return JSON.parse(localStorage.getItem(key) || JSON.stringify(fallback)); }
  catch(e){ return fallback; }
}
function isConfigured(){
  const k = String(FIREBASE_CONFIG.apiKey || "");
  return !!k && !k.includes("PASTE");
}

let fbReady = false;
let db = null;

let currentLang = localStorage.getItem("gb_lang") || "en";
function setLang(l){
  currentLang = (l === "ar") ? "ar" : "en";
  localStorage.setItem("gb_lang", currentLang);
  document.documentElement.lang = currentLang;
  document.documentElement.dir = currentLang === "ar" ? "rtl" : "ltr";
  applyI18n();
}

function t(key){
  const dict = (window.GB && window.GB.i18n) ? window.GB.i18n : null;
  if(dict && dict[currentLang] && dict[currentLang][key]) return dict[currentLang][key];
  // fallback: minimal built-ins
  const fallback = {
    en: {
      orders_title:"Orders", track_order:"Track Order", previous_orders:"Previous orders on this device",
      order_not_found:"Order not found or phone does not match.",
      status_NEW:"Preparing", status_PROCESSING:"Preparing", status_SHIPPED:"On the way", status_DONE:"Delivered", status_CANCELED:"Canceled"
    },
    ar: {
      orders_title:"الطلبات", track_order:"تتبع الطلب", previous_orders:"طلبات سابقة على نفس الجهاز",
      order_not_found:"الطلب غير موجود أو رقم الهاتف غير مطابق.",
      status_NEW:"قيد التجهيز", status_PROCESSING:"قيد التجهيز", status_SHIPPED:"في الطريق", status_DONE:"تم التوصيل", status_CANCELED:"ملغي"
    }
  };
  return fallback[currentLang]?.[key] || key;
}

function applyI18n(){
  document.querySelectorAll("[data-i18n]").forEach(el=>{
    const key = el.getAttribute("data-i18n");
    const val = t(key);
    if(val) el.textContent = val;
  });
}

function statusLabel(code){
  const k = "status_" + String(code||"").toUpperCase();
  const label = t(k);
  return label && label !== k ? label : String(code||"");
}

function initFirebase(){
  try{
    if(!window.firebase) return false;
    if(!isConfigured()) return false;
    if(!firebase.apps.length) firebase.initializeApp(FIREBASE_CONFIG);
    db = firebase.firestore();
    fbReady = true;
    return true;
  }catch(e){
    console.error(e);
    return false;
  }
}

async function fetchOrder(orderNumber){
  const no = String(orderNumber||"").trim();
  if(!no) return null;
  if(fbReady && db){
    const ref = db.collection("orders").doc(no);
    const doc = await ref.get();
    return doc.exists ? (doc.data() || null) : null;
  }
  const list = loadLS(LS.ORDERS_DATA, []);
  const arr = Array.isArray(list) ? list : [];
  return arr.find(o => String(o.orderNumber||"") === no) || null;
}

function getHistory(){
  try{
    const arr = JSON.parse(localStorage.getItem(LS.HISTORY)||"[]");
    return Array.isArray(arr) ? arr : [];
  }catch(e){ return []; }
}

async function renderHistory(){
  const box = document.getElementById("historyList");
  if(!box) return;
  const history = getHistory();
  if(history.length === 0){
    box.innerHTML = `<div class="text-white/50">—</div>`;
    return;
  }
  box.innerHTML = `<div class="text-white/50">Loading…</div>`;
  const rows = [];
  for(const h of history.slice(0,10)){
    const order = await fetchOrder(h.orderNumber);
    if(!order) continue;
    rows.push(`
      <div class="p-3 rounded bg-white/5 border border-white/10">
        <div class="flex items-center justify-between gap-3">
          <div class="font-mono text-xs">${order.orderNumber}</div>
          <div class="text-xs px-2 py-1 rounded bg-white/10">${statusLabel(order.status)}</div>
        </div>
        <div class="text-white/60 text-xs mt-2">${(order.customer?.city||"")} — ${(order.customer?.address||"")}</div>
        <div class="text-white/80 text-xs mt-2">Total: ${Number(order.totalJOD||0).toFixed(2)} JOD</div>
      </div>
    `);
  }
  box.innerHTML = rows.join("") || `<div class="text-white/50">—</div>`;
}

async function handleTrack(){
  const orderNo = (document.getElementById("orderNo")?.value || "").trim();
  const phone = (document.getElementById("phone")?.value || "").trim();
  const res = document.getElementById("trackResult");
  if(!res) return;

  if(!orderNo || !phone){
    res.textContent = t("order_not_found");
    return;
  }
  res.textContent = "Loading…";
  try{
    const order = await fetchOrder(orderNo);
    if(!order || String(order.customer?.phone||"") !== phone){
      res.textContent = t("order_not_found");
      return;
    }
    const items = Array.isArray(order.items) ? order.items : [];
    const lines = items.map(i => `• ${(currentLang==="ar"?i.name_ar:i.name_en)} × ${i.qty}`).join("<br>");
    res.innerHTML = `
      <div class="p-3 rounded bg-white/5 border border-white/10">
        <div class="flex items-center justify-between gap-3">
          <div class="font-mono text-xs">${order.orderNumber}</div>
          <div class="text-xs px-2 py-1 rounded bg-white/10">${statusLabel(order.status)}</div>
        </div>
        <div class="text-white/60 text-xs mt-2">${lines}</div>
        <div class="text-white/80 text-xs mt-2">Total: ${Number(order.totalJOD||0).toFixed(2)} JOD</div>
      </div>
    `;
  }catch(e){
    console.error(e);
    res.textContent = "Error.";
  }
}

document.addEventListener("DOMContentLoaded", ()=>{
  initFirebase();
  setLang(currentLang);
  document.getElementById("langBtn")?.addEventListener("click", ()=>{
    setLang(currentLang === "en" ? "ar" : "en");
  });
  document.getElementById("trackBtn")?.addEventListener("click", handleTrack);

  // prefill from query
  const params = new URLSearchParams(location.search);
  const qOrder = params.get("order");
  const qPhone = params.get("phone");
  if(qOrder) document.getElementById("orderNo").value = qOrder;
  if(qPhone) document.getElementById("phone").value = qPhone;
  if(qOrder && qPhone) handleTrack();

  renderHistory();
});
