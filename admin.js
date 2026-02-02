/*
  Gangsta Black — Admin Panel (Pure JS)
  Uses Firebase (Auth + Firestore + Storage)

  NOTE:
  - Admin email is set in gb-config.js (adminEmail)
  - Admin page asks only for password (email is fixed)
*/

const CFG = (window.GB && window.GB.config) ? window.GB.config : {};
const FIREBASE_CONFIG = CFG.firebase || {};
const ADMIN_EMAIL = String(CFG.adminEmail || "admin@gangstablack.com").trim();

const DEFAULT_CONTACT = (CFG.defaultContact || {
  phone1: "0799691748",
  phone2: "0791506540",
  email: "info@gangstablack.com",
});

const LS = {
  PRODUCTS: "gb_products_v3",
  ORDERS_DATA: "gb_orders_data_v1",
  SETTINGS: "gb_settings_v1",
};

function loadLS(key, fallback){
  try{ return JSON.parse(localStorage.getItem(key) || JSON.stringify(fallback)); }
  catch(e){ return fallback; }
}
function saveLS(key, val){
  localStorage.setItem(key, JSON.stringify(val));
}

function fmt(n){
  return `${Number(n||0).toFixed(2)} JOD`;
}

function esc(v){
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function isConfigured(){
  const k = String(FIREBASE_CONFIG.apiKey || "");
  return !!k && !k.includes("PASTE_");
}

let fbReady = false;
let db = null;
let auth = null;
let storage = null;

function setStatus(msg, type="info"){
  const bar = document.getElementById("statusBar");
  if(!bar) return;
  bar.textContent = msg || "";
  bar.className = "mb-6 text-sm " + (type==="error" ? "text-red-400" : type==="ok" ? "text-emerald-400" : "text-white/60");
}

function initFirebase(){
  if(!window.firebase){
    setStatus("Firebase library not loaded.", "error");
    return;
  }
  if(!isConfigured()){
    setStatus("Firebase is NOT configured. Edit gb-config.js and paste your Firebase config.", "error");
    return;
  }
  try{
    if(!firebase.apps || !firebase.apps.length){
      firebase.initializeApp(FIREBASE_CONFIG);
    }
    db = firebase.firestore();
    auth = firebase.auth();
    storage = firebase.storage();
    fbReady = true;
    setStatus("Firebase connected.", "ok");
  }catch(e){
    console.error(e);
    setStatus("Firebase init failed: " + (e.message||e), "error");
  }
}

/* =========================
   UI STATE
========================= */
const authBox = document.getElementById("authBox");
const panel = document.getElementById("panel");
const logoutBtn = document.getElementById("logoutBtn");

const adminEmailText = document.getElementById("adminEmailText");
if(adminEmailText) adminEmailText.textContent = ADMIN_EMAIL || "—";

function showPanel(){
  authBox?.classList.add("hidden");
  panel?.classList.remove("hidden");
  logoutBtn?.classList.remove("hidden");
}

function showAuth(){
  authBox?.classList.remove("hidden");
  panel?.classList.add("hidden");
  logoutBtn?.classList.add("hidden");
}

/* =========================
   TABS
========================= */
function setTab(tab){
  document.querySelectorAll(".tabBtn").forEach(b=>{
    const on = b.getAttribute("data-tab") === tab;
    b.classList.toggle("bg-white/10", on);
  });
  document.querySelectorAll("[id^='tab-']").forEach(sec=>sec.classList.add("hidden"));
  document.getElementById("tab-"+tab)?.classList.remove("hidden");
}

document.querySelectorAll(".tabBtn").forEach(b=>{
  b.addEventListener("click", ()=>setTab(b.getAttribute("data-tab")));
});

/* =========================
   AUTH
========================= */
async function login(){
  if(!fbReady || !auth){
    alert("Firebase not configured.");
    return;
  }
  const pass = document.getElementById("adminPass")?.value || "";
  if(!pass){
    alert("Enter password");
    return;
  }
  try{
    await auth.signInWithEmailAndPassword(ADMIN_EMAIL, pass);
  }catch(e){
    console.error(e);
    alert("Login failed: " + (e?.message || e));
  }
}

document.getElementById("loginBtn")?.addEventListener("click", login);

document.getElementById("adminPass")?.addEventListener("keydown", (e)=>{
  if(e.key === "Enter") login();
});

logoutBtn?.addEventListener("click", async ()=>{
  try{ await auth.signOut(); }catch{}
});

function isAdminUser(user){
  return !!user && String(user.email||"").toLowerCase() === String(ADMIN_EMAIL||"").toLowerCase();
}

/* =========================
   SETTINGS
========================= */
async function ensurePublicSettingsDoc(){
  if(localMode){
    const cur = loadLS(LS.SETTINGS, null);
    if(cur) return;
    saveLS(LS.SETTINGS, {
      phone1: DEFAULT_CONTACT.phone1,
      phone2: DEFAULT_CONTACT.phone2,
      email: DEFAULT_CONTACT.email,
      shippingJOD: Number(CFG.shippingJOD ?? 2.0),
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    });
    return;
  }
  if(!db) return;
  const ref = db.collection("settings").doc("public");
  const doc = await ref.get();
  if(doc.exists) return;
  await ref.set({
    phone1: DEFAULT_CONTACT.phone1,
    phone2: DEFAULT_CONTACT.phone2,
    email: DEFAULT_CONTACT.email,
    shippingJOD: Number(CFG.shippingJOD ?? 2.0),
    createdAtMs: Date.now(),
    updatedAtMs: Date.now(),
  });
}

async function loadSettingsToForm(){
  let data = {};
  if(localMode){
    data = loadLS(LS.SETTINGS, {}) || {};
  } else {
    if(!db) return;
    const ref = db.collection("settings").doc("public");
    const doc = await ref.get();
    data = doc.exists ? (doc.data()||{}) : {};
  }
  document.getElementById("setPhone1").value = data.phone1 || DEFAULT_CONTACT.phone1 || "";
  document.getElementById("setPhone2").value = data.phone2 || DEFAULT_CONTACT.phone2 || "";
  document.getElementById("setEmail").value = data.email || DEFAULT_CONTACT.email || "";
  document.getElementById("setShipping").value = (data.shippingJOD ?? (CFG.shippingJOD ?? 2.0));
}

document.getElementById("saveSettingsBtn")?.addEventListener("click", async ()=>{
  if(!localMode && !db) return;
  const phone1 = String(document.getElementById("setPhone1").value||"").trim();
  const phone2 = String(document.getElementById("setPhone2").value||"").trim();
  const email = String(document.getElementById("setEmail").value||"").trim();
  const shippingJOD = Number(document.getElementById("setShipping").value||2);
  try{
    if(localMode){
      saveLS(LS.SETTINGS, { phone1, phone2, email, shippingJOD: Number.isFinite(shippingJOD) ? shippingJOD : 2, updatedAtMs: Date.now() });
    } else {
      await db.collection("settings").doc("public").set({
      phone1, phone2, email,
      shippingJOD: Number.isFinite(shippingJOD) ? shippingJOD : 2,
      updatedAtMs: Date.now(),
      }, { merge: true });
    }
    setStatus("Settings saved.", "ok");
  }catch(e){
    console.error(e);
    alert("Save settings failed: " + (e?.message||e));
  }
});

/* =========================
   PRODUCTS
========================= */
let productsCache = [];
let unsubProducts = null;
let localMode = false;

async function refreshProducts(){
  if(localMode){
    const list = loadLS(LS.PRODUCTS, []);
    productsCache = Array.isArray(list) ? list : [];
    productsCache.sort((a,b)=>(Number(b.createdAtMs||0)-Number(a.createdAtMs||0)));
    renderProductsTable();
    return;
  }
  if(!db) return;
  const snap = await db.collection("products").get();
  productsCache = snap.docs.map(d=>({ id:d.id, ...(d.data()||{}) }));
  productsCache.sort((a,b)=>(Number(b.createdAtMs||0)-Number(a.createdAtMs||0)));
  renderProductsTable();
}

function getImgUrl(img){
  if(!img) return "";
  if(typeof img === "string") return img;
  if(typeof img === "object" && img.url) return img.url;
  return "";
}

function discountLabel(p){
  const t = p.discountType || "none";
  const v = Number(p.discountValue||0);
  if(t === "percent") return `${v}%`;
  if(t === "fixed") return `-${v} JOD`;
  return "—";
}

function renderProductsTable(){
  const tbody = document.getElementById("productsTbody");
  if(!tbody) return;
  if(!productsCache.length){
    tbody.innerHTML = `<tr><td class="py-4 text-white/60" colspan="8">No products</td></tr>`;
    return;
  }
  tbody.innerHTML = productsCache.map(p=>{
    const cover = getImgUrl(Array.isArray(p.images) ? p.images[0] : null);
    const active = p.isActive === false ? "Hidden" : "Active";
    const activeCls = p.isActive === false ? "bg-red-600/30 border-red-600/40" : "bg-emerald-600/30 border-emerald-600/40";
    return `
      <tr class="border-t border-white/10 align-top">
        <td class="py-3 pr-2">
          <div class="w-14 h-14 rounded overflow-hidden border border-white/10 bg-black/40 flex items-center justify-center">
            ${cover ? `<img src="${esc(cover)}" class="w-full h-full object-cover"/>` : `<span class="font-bold text-white/40">GB</span>`}
          </div>
        </td>
        <td class="py-3">${esc(p.name_en||"")}</td>
        <td class="py-3">${esc(p.name_ar||"")}</td>
        <td class="py-3">${fmt(p.price)}</td>
        <td class="py-3">${esc(p.category||"")}</td>
        <td class="py-3">${esc(discountLabel(p))}</td>
        <td class="py-3"><span class="text-[10px] px-2 py-0.5 rounded-full border ${activeCls}">${active}</span></td>
        <td class="py-3">
          <div class="flex flex-wrap gap-2">
            <button class="px-3 py-1 rounded bg-white/10" data-act="edit" data-id="${esc(p.id)}">Edit</button>
            <button class="px-3 py-1 rounded bg-white/10" data-act="toggle" data-id="${esc(p.id)}">${p.isActive===false?"Show":"Hide"}</button>
            <button class="px-3 py-1 rounded bg-red-600" data-act="delete" data-id="${esc(p.id)}">Delete</button>
          </div>
        </td>
      </tr>
    `;
  }).join("");
}

function watchProducts(){
  if(!db) return;
  if(unsubProducts) return;
  unsubProducts = db.collection("products").onSnapshot((snap)=>{
    productsCache = snap.docs.map(d=>({ id:d.id, ...(d.data()||{}) }));
    // sort newest first
    productsCache.sort((a,b)=>(Number(b.createdAtMs||0)-Number(a.createdAtMs||0)));
    renderProductsTable();
  }, (err)=>{
    console.warn(err);
    setStatus("Products listener error.", "error");
  });
}

// Product modal state
let editId = null;
let existingImages = []; // [{url,path}]
let deletePaths = [];
let newFiles = [];

function openProductModal(mode, product=null){
  const modal = document.getElementById("productModal");
  if(!modal) return;
  editId = null;
  existingImages = [];
  deletePaths = [];
  newFiles = [];

  document.getElementById("productModalTitle").textContent = mode === "edit" ? "Edit Product" : "Add Product";

  document.getElementById("pNameEn").value = product?.name_en || "";
  document.getElementById("pNameAr").value = product?.name_ar || "";
  document.getElementById("pPrice").value = product?.price ?? "";
  document.getElementById("pCategory").value = product?.category || "hoodies";
  document.getElementById("pDiscountType").value = product?.discountType || "none";
  document.getElementById("pDiscountValue").value = product?.discountValue ?? 0;
  document.getElementById("pActive").value = (product?.isActive === false) ? "false" : "true";

  const imgs = Array.isArray(product?.images) ? product.images : [];
  existingImages = imgs.map(i=>{
    if(typeof i === "string") return { url: i, path: "" };
    return { url: String(i.url||""), path: String(i.path||"") };
  }).filter(x=>x.url);

  editId = product?.id || null;

  // reset file input
  const inp = document.getElementById("pImages");
  if(inp) inp.value = "";

  renderExistingImages();
  renderNewImagesPreview();

  modal.classList.remove("hidden");
  document.body.style.overflow = "hidden";
}

function closeProductModal(){
  document.getElementById("productModal")?.classList.add("hidden");
  document.body.style.overflow = "";
}

function renderExistingImages(){
  const box = document.getElementById("existingImages");
  if(!box) return;
  if(!existingImages.length){
    box.innerHTML = `<div class="text-white/40 text-sm">No images</div>`;
    return;
  }

  box.innerHTML = existingImages.map((img, idx)=>`
    <div class="relative w-20 h-20 rounded overflow-hidden border border-white/10 bg-black/40">
      <img src="${esc(img.url)}" class="w-full h-full object-cover"/>
      <div class="absolute inset-0 flex items-end justify-between p-1 bg-black/40">
        <button type="button" class="text-[10px] px-1 rounded bg-white/10" onclick="adminMoveImg(${idx}, -1)">↑</button>
        <button type="button" class="text-[10px] px-1 rounded bg-white/10" onclick="adminMoveImg(${idx}, 1)">↓</button>
        <button type="button" class="text-[10px] px-1 rounded bg-red-600" onclick="adminRemoveImg(${idx})">✕</button>
      </div>
    </div>
  `).join("");
}

function renderNewImagesPreview(){
  const box = document.getElementById("newImagesPreview");
  if(!box) return;
  if(!newFiles.length){
    box.innerHTML = `<div class="text-white/40 text-sm">No new images selected</div>`;
    return;
  }
  box.innerHTML = newFiles.map((file, idx)=>{
    const url = URL.createObjectURL(file);
    return `
      <div class="relative w-20 h-20 rounded overflow-hidden border border-white/10 bg-black/40">
        <img src="${url}" class="w-full h-full object-cover"/>
        <button type="button" class="absolute top-1 right-1 text-[10px] px-1 rounded bg-red-600" onclick="adminRemoveNewFile(${idx})">✕</button>
      </div>
    `;
  }).join("");
}

window.adminRemoveImg = function(idx){
  const img = existingImages[idx];
  if(!img) return;
  if(img.path) deletePaths.push(img.path);
  existingImages.splice(idx,1);
  renderExistingImages();
}

window.adminMoveImg = function(idx, delta){
  const j = idx + delta;
  if(j < 0 || j >= existingImages.length) return;
  const tmp = existingImages[idx];
  existingImages[idx] = existingImages[j];
  existingImages[j] = tmp;
  renderExistingImages();
}

window.adminRemoveNewFile = function(idx){
  newFiles.splice(idx,1);
  renderNewImagesPreview();
}

document.getElementById("productModalClose")?.addEventListener("click", closeProductModal);
document.getElementById("cancelProductBtn")?.addEventListener("click", closeProductModal);

document.getElementById("pImages")?.addEventListener("change", (e)=>{
  const files = Array.from(e.target.files || []);
  newFiles = files;
  renderNewImagesPreview();
});

async function fileToDataUrl(file){
  const dataUrl = await new Promise((resolve,reject)=>{
    const r = new FileReader();
    r.onload = ()=>resolve(String(r.result||""));
    r.onerror = ()=>reject(r.error);
    r.readAsDataURL(file);
  });
  const img = await new Promise((resolve,reject)=>{
    const im = new Image();
    im.onload = ()=>resolve(im);
    im.onerror = reject;
    im.src = dataUrl;
  });
  const maxSide = 1200;
  let w = img.width, h = img.height;
  const scale = Math.min(1, maxSide / Math.max(w,h));
  w = Math.round(w*scale); h = Math.round(h*scale);
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img,0,0,w,h);
  return canvas.toDataURL('image/jpeg', 0.82);
}

async function uploadFiles(productId, files){
  const out = [];
  for(let i=0;i<files.length;i++){
    const f = files[i];
    if(localMode){
      const url = await fileToDataUrl(f);
      out.push({ url, path: "" });
      continue;
    }
    const safeName = String(f.name||"img").replace(/[^a-zA-Z0-9._-]/g, "_");
    const path = `products/${productId}/${Date.now()}_${i}_${safeName}`;
    const ref = storage.ref().child(path);
    const snap = await ref.put(f);
    const url = await snap.ref.getDownloadURL();
    out.push({ url, path });
  }
  return out;
}

async function deleteStoragePaths(paths){
  if(localMode) return;
  if(!storage) return;
  for(const p of paths){
    if(!p) continue;
    try{ await storage.ref().child(p).delete(); }catch(e){ console.warn("delete failed", p, e); }
  }
}

async function saveProduct(e){
  e.preventDefault();
  if(!localMode && (!db || !storage)) return;

  const name_en = String(document.getElementById("pNameEn").value||"").trim();
  const name_ar = String(document.getElementById("pNameAr").value||"").trim();
  const price = Number(document.getElementById("pPrice").value||0);
  const category = String(document.getElementById("pCategory").value||"hoodies").trim();
  const discountType = String(document.getElementById("pDiscountType").value||"none").trim();
  const discountValue = Number(document.getElementById("pDiscountValue").value||0);
  const isActive = String(document.getElementById("pActive").value||"true") === "true";

  if(!name_en || !name_ar || !Number.isFinite(price) || price <= 0){
    alert("Fill the required fields.");
    return;
  }

  const totalImgsCount = existingImages.length + newFiles.length;
  if(totalImgsCount > 10){
    alert("Max 10 images per product.");
    return;
  }
  if(!editId && totalImgsCount < 1){
    alert("Please select at least 1 image.");
    return;
  }

  const btn = document.getElementById("saveProductBtn");
  const oldText = btn?.textContent;
  if(btn){ btn.disabled = true; btn.textContent = "Saving..."; btn.classList.add("opacity-60"); }

  try{
    let id = editId;
    let ref = null;
    if(!id){
      id = localMode ? (`p_${Date.now().toString(36)}`) : db.collection("products").doc().id;
    }
    if(!localMode){
      ref = db.collection("products").doc(id);
    }

    // Upload new images
    let uploaded = [];
    if(newFiles.length){
      uploaded = await uploadFiles(id, newFiles);
    }

    const images = [...existingImages, ...uploaded];

    const payload = {
      name_en, name_ar, price, category,
      discountType: discountType || "none",
      discountValue: Number.isFinite(discountValue) ? discountValue : 0,
      isActive,
      images,
      updatedAtMs: Date.now(),
      ...(editId ? {} : { createdAtMs: Date.now() }),
    };

    if(localMode){
      const list = loadLS(LS.PRODUCTS, []);
      const arr = Array.isArray(list) ? list : [];
      const idx = arr.findIndex(x=>String(x.id)===String(id));
      const full = { id, ...payload };
      if(idx >= 0) arr[idx] = full; else arr.unshift(full);
      saveLS(LS.PRODUCTS, arr.slice(0, 500));
      productsCache = arr;
      renderProductsTable();
    } else {
      await ref.set(payload, { merge: true });
      // delete removed images
      await deleteStoragePaths(deletePaths);
    }

    closeProductModal();
    setStatus("Product saved.", "ok");
  }catch(e){
    console.error(e);
    alert("Save failed: " + (e?.message||e));
  }finally{
    if(btn){ btn.disabled = false; btn.textContent = oldText || "Save"; btn.classList.remove("opacity-60"); }
  }
}

document.getElementById("productForm")?.addEventListener("submit", saveProduct);

// Add product

document.getElementById("addProductBtn")?.addEventListener("click", ()=>openProductModal("add"));

// Product actions (edit/toggle/delete)
document.getElementById("productsTbody")?.addEventListener("click", async (e)=>{
  const btn = e.target.closest("button");
  if(!btn) return;
  const act = btn.getAttribute("data-act");
  const id = btn.getAttribute("data-id");
  if(!act || !id) return;

  const p = productsCache.find(x=>x.id===id);

  if(act === "edit"){
    openProductModal("edit", p);
    return;
  }

  if(act === "toggle"){
    if(!p) return;
    try{
      if(localMode){
        p.isActive = !(p.isActive === false);
        p.updatedAtMs = Date.now();
        const list = loadLS(LS.PRODUCTS, []);
        const arr = Array.isArray(list)?list:[];
        const idx = arr.findIndex(x=>String(x.id)===String(id));
        if(idx>=0) arr[idx]=p;
        saveLS(LS.PRODUCTS, arr);
        productsCache = arr;
        renderProductsTable();
      }else{
        await db.collection("products").doc(id).set({ isActive: p.isActive === false, updatedAtMs: Date.now() }, { merge: true });
      }
    }catch(err){
      alert("Toggle failed: " + (err?.message||err));
    }
    return;
  }

  if(act === "delete"){
    if(!p) return;
    if(!confirm("Delete product?")) return;
    try{
      if(localMode){
        const list = loadLS(LS.PRODUCTS, []);
        const arr = Array.isArray(list)?list:[];
        const next = arr.filter(x=>String(x.id)!==String(id));
        saveLS(LS.PRODUCTS, next);
        productsCache = next;
        renderProductsTable();
      }else{
        // delete images from storage
        const paths = (Array.isArray(p.images)?p.images:[])
          .map(x=> (typeof x === "object" && x.path) ? x.path : "")
          .filter(Boolean);
        await db.collection("products").doc(id).delete();
        await deleteStoragePaths(paths);
      }
    }catch(err){
      alert("Delete failed: " + (err?.message||err));
    }
    return;
  }
});

/* =========================
   ORDERS
========================= */
let unsubOrders = null;
let ordersCache = [];

async function refreshOrders(){
  if(localMode){
    const list = loadLS(LS.ORDERS_DATA, []);
    ordersCache = Array.isArray(list) ? list : [];
    ordersCache.sort((a,b)=>(Number(b.createdAtMs||0)-Number(a.createdAtMs||0)));
    renderOrders();
    return;
  }
  if(!db) return;
  const snap = await db.collection("orders").orderBy("createdAtMs","desc").limit(200).get();
  ordersCache = snap.docs.map(d=>({ id:d.id, ...(d.data()||{}) }));
  renderOrders();
}

function renderOrders(){
  const box = document.getElementById("ordersBox");
  if(!box) return;
  if(!ordersCache.length){
    box.innerHTML = `<div class="text-white/60">No orders yet.</div>`;
    return;
  }

  const statusOptions = ["NEW","PROCESSING","SHIPPED","DONE","CANCELED"]; 

  box.innerHTML = ordersCache.map(o=>{
    const items = Array.isArray(o.items) ? o.items : [];
    return `
      <div class="border border-white/10 rounded-lg p-4">
        <div class="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
          <div class="min-w-0">
            <div class="font-semibold break-all">${esc(o.orderNumber||o.id)} <span class="text-white/40 text-xs">(${new Date(Number(o.createdAtMs||Date.now())).toLocaleString()})</span></div>
            <div class="text-white/60 text-sm mt-1">${esc(o.customer?.name || "—")}</div>
            <div class="text-white/60 text-sm">${esc(o.customer?.phone || "—")} <span class="text-white/40">(backup: ${esc(o.customer?.phone2 || "—")})</span></div>
            <div class="text-white/60 text-sm">${esc(o.customer?.city || "—")} — ${esc(o.customer?.address || "—")}</div>
            ${o.customer?.notes ? `<div class="text-white/40 text-xs mt-1">Notes: ${esc(o.customer.notes)}</div>` : ""}
          </div>
          <div class="text-right shrink-0">
            <div class="font-semibold">${fmt(o.totalJOD)}</div>
            <div class="text-white/50 text-xs">Subtotal: ${fmt(o.subtotalJOD)} | Shipping: ${fmt(o.shippingJOD)}</div>
            <div class="text-white/50 text-xs mt-1">Payment: ${esc(o.payment||"COD")}</div>
            <div class="mt-2">
              <select class="bg-[#0a0a0a] border border-white/10 rounded px-3 py-2 text-sm" onchange="adminUpdateOrderStatus('${esc(o.orderNumber||o.id)}', this.value)">
                ${statusOptions.map(s=>`<option value="${s}" ${String(o.status||"").toUpperCase()===s?"selected":""}>${s}</option>`).join("")}
              </select>
            </div>
            <button class="mt-2 px-3 py-1.5 rounded bg-red-600 text-sm" onclick="adminDeleteOrder('${esc(o.orderNumber||o.id)}')">Delete</button>
          </div>
        </div>

        <div class="mt-4 text-sm">
          <div class="text-white/60 mb-1">Items:</div>
          <ul class="list-disc ml-5 text-white/80">
            ${items.map(i=>`<li>${esc(i.name_en)} / ${esc(i.name_ar)} × ${Number(i.qty||0)} — ${fmt(i.unitPrice)} each (line: ${fmt(i.lineTotal)})</li>`).join("")}
          </ul>
        </div>
      </div>
    `;
  }).join("");
}

function watchOrders(){
  if(!db) return;
  if(unsubOrders) return;
  unsubOrders = db.collection("orders").orderBy("createdAtMs", "desc").limit(200).onSnapshot((snap)=>{
    ordersCache = snap.docs.map(d=>({ id:d.id, ...(d.data()||{}) }));
    renderOrders();
  }, (err)=>{
    console.warn(err);
    setStatus("Orders listener error.", "error");
  });
}

window.adminUpdateOrderStatus = async function(orderNumber, status){
  try{
    const st = String(status||"").toUpperCase();
    if(localMode){
      const list = loadLS(LS.ORDERS_DATA, []);
      const arr = Array.isArray(list)?list:[];
      const idx = arr.findIndex(o=>String(o.orderNumber||o.id)===String(orderNumber));
      if(idx>=0){
        arr[idx].status = st;
        arr[idx].updatedAtMs = Date.now();
        saveLS(LS.ORDERS_DATA, arr);
        ordersCache = arr;
        renderOrders();
      }
      return;
    }
    await db.collection("orders").doc(orderNumber).set({ status: st, updatedAtMs: Date.now() }, { merge: true });
  }catch(e){
    alert("Status update failed: " + (e?.message||e));
  }
}

window.adminDeleteOrder = async function(orderNumber){
  if(!confirm("Delete this order?")) return;
  try{
    if(localMode){
      const list = loadLS(LS.ORDERS_DATA, []);
      const arr = Array.isArray(list)?list:[];
      const next = arr.filter(o=>String(o.orderNumber||o.id)!==String(orderNumber));
      saveLS(LS.ORDERS_DATA, next);
      ordersCache = next;
      renderOrders();
      return;
    }
    await db.collection("orders").doc(orderNumber).delete();
  }catch(e){
    alert("Delete failed: " + (e?.message||e));
  }
}

async function clearOrders(){
  if(!confirm("Clear ALL orders? (cannot be undone)")) return;
  try{
    setStatus("Clearing orders...", "info");
    if(localMode){
      saveLS(LS.ORDERS_DATA, []);
      ordersCache = [];
      renderOrders();
      setStatus("Orders cleared.", "ok");
      return;
    }
    const snap = await db.collection("orders").get();
    let batch = db.batch();
    let count = 0;
    for(const doc of snap.docs){
      batch.delete(doc.ref);
      count++;
      if(count % 400 === 0){
        await batch.commit();
        batch = db.batch();
      }
    }
    await batch.commit();
    setStatus("Orders cleared.", "ok");
  }catch(e){
    console.error(e);
    alert("Clear orders failed: " + (e?.message||e));
  }
}

document.getElementById("clearOrdersBtn")?.addEventListener("click", clearOrders);

/* =========================
   INIT
========================= */

document.addEventListener("DOMContentLoaded", async ()=>{
  initFirebase();

  // default tab
  setTab("products");

  if(!fbReady || !db){
    localMode = true;
    showPanel();
    setStatus("Local Mode: Firebase is not configured. Products & orders are saved in this browser only.", "info");
  } else {
    // NO LOGIN (public admin). Anyone can access this panel if you deploy it publicly.
    showPanel();
    setStatus("Admin panel loaded (no login).", "ok");
  }

  try{
    await ensurePublicSettingsDoc();
    await loadSettingsToForm();
    await refreshProducts();
    await refreshOrders();
  }catch(e){
    console.error(e);
  }

  // periodic refresh
  setInterval(()=>{ refreshOrders().catch(()=>{}); }, 8000);
});
