/*
  Gangsta Black Store — Pure HTML/CSS/JS (GitHub Pages Ready)
  - Products / Orders / Settings stored in Firebase (Firestore + Storage)
  - Cart stored in LocalStorage
  - Payment: Cash on Delivery (COD)

  IMPORTANT:
  - Configure Firebase in gb-config.js
*/

/* =========================
   CONFIG + STORAGE
========================= */
const CFG = (window.GB && window.GB.config) ? window.GB.config : {};

let SHIPPING_JOD = Number(CFG.shippingJOD ?? 2.0);

const STORAGE = {
  PRODUCTS: "gb_products_v3",
  ORDERS_DATA: "gb_orders_data_v1",
  SETTINGS: "gb_settings_v1",
  CART: "gb_cart_v2",
  THEME: "gb_theme_v1",
  LANG: "gb_lang_v1",
};

const fmt = (n) => `${Number(n || 0).toFixed(2)} JOD`;

const defaultProducts = [];

function load(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key) || JSON.stringify(fallback));
  } catch {
    return fallback;
  }
}

function save(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function applyDiscount(product, basePrice) {
  const t = product.discountType || "none";
  const v = Number(product.discountValue || 0);
  if (t === "percent") return Math.max(0, basePrice - (basePrice * v) / 100);
  if (t === "fixed") return Math.max(0, basePrice - v);
  return basePrice;
}

function getImgUrl(img) {
  if (!img) return "";
  if (typeof img === "string") return img;
  if (typeof img === "object") return img.url || "";
  return "";
}

/* =========================
   FIREBASE (optional)
========================= */
let db = null;
let fbReady = false;

function isFirebaseConfigured() {
  const c = CFG.firebase || {};
  const apiKey = String(c.apiKey || "");
  return !!(
    window.firebase &&
    apiKey &&
    !apiKey.includes("PASTE") &&
    c.projectId &&
    c.storageBucket
  );
}

function initFirebase() {
  if (!isFirebaseConfigured()) return false;
  try {
    // prevent double-init
    if (!firebase.apps || !firebase.apps.length) {
      firebase.initializeApp(CFG.firebase);
    }
    db = firebase.firestore();
    fbReady = true;
    return true;
  } catch (e) {
    console.error("Firebase init failed", e);
    db = null;
    fbReady = false;
    return false;
  }
}

/* =========================
   DATA FETCH (Products + Settings)
========================= */
let productsCache = [];
let settingsCache = load(STORAGE.SETTINGS, {
  contact: CFG.defaultContact || { phone1: "0799691748", phone2: "0791506540", email: "info@gangstablack.com" },
  shippingJOD: Number(CFG.shippingJOD ?? 2.0),
});

async function fetchSettings() {
  // fallback defaults
  SHIPPING_JOD = Number(settingsCache.shippingJOD ?? 2.0);
  updateContactUI(settingsCache.contact);

  if (!fbReady || !db) return settingsCache;

  try {
    const ref = db.collection("settings").doc("public");
    const doc = await ref.get();
    if (doc.exists) {
      const data = doc.data() || {};
      const contact = {
        phone1: String(data.phone1 || settingsCache.contact.phone1 || ""),
        phone2: String(data.phone2 || settingsCache.contact.phone2 || ""),
        email: String(data.email || settingsCache.contact.email || ""),
      };
      const shippingJOD = Number(data.shippingJOD ?? settingsCache.shippingJOD ?? 2.0);
      settingsCache = { contact, shippingJOD };
      save(STORAGE.SETTINGS, settingsCache);
      SHIPPING_JOD = shippingJOD;
      updateContactUI(contact);
    }
  } catch (e) {
    console.warn("Settings fetch failed", e);
  }

  return settingsCache;
}

async function fetchProducts() {
  // Default (offline) fallback
  productsCache = load(STORAGE.PRODUCTS, defaultProducts);

  if (!fbReady || !db) {
    return productsCache;
  }

  try {
    const snap = await db.collection("products").where("isActive", "==", true).get();
    const products = snap.docs.map((d) => ({ id: d.id, ...(d.data() || {}) }));
    productsCache = Array.isArray(products) ? products : [];
    save(STORAGE.PRODUCTS, productsCache);
    return productsCache;
  } catch (e) {
    console.warn("Products fetch failed", e);
    productsCache = load(STORAGE.PRODUCTS, defaultProducts);
    return productsCache;
  }
}



// Realtime listeners (optional)
let _unsubProducts = null;
let _unsubSettings = null;

function watchProducts() {
  if (!fbReady || !db) return;
  if (_unsubProducts) return;
  try {
    _unsubProducts = db.collection("products").where("isActive", "==", true).onSnapshot(
      (snap) => {
        const products = snap.docs.map((d) => ({ id: d.id, ...(d.data() || {}) }));
        productsCache = Array.isArray(products) ? products : [];
        save(STORAGE.PRODUCTS, productsCache);
        renderProducts();
        syncCartUI();
      },
      (err) => {
        console.warn("Products realtime failed", err);
      }
    );
  } catch (e) {
    console.warn("watchProducts init failed", e);
  }
}

function watchSettings() {
  if (!fbReady || !db) return;
  if (_unsubSettings) return;
  try {
    _unsubSettings = db.collection("settings").doc("public").onSnapshot(
      (doc) => {
        if (!doc.exists) return;
        const data = doc.data() || {};
        const contact = {
          phone1: String(data.phone1 || settingsCache.contact.phone1 || ""),
          phone2: String(data.phone2 || settingsCache.contact.phone2 || ""),
          email: String(data.email || settingsCache.contact.email || ""),
        };
        const shippingJOD = Number(data.shippingJOD ?? settingsCache.shippingJOD ?? 2.0);
        settingsCache = { contact, shippingJOD };
      save(STORAGE.SETTINGS, settingsCache);
        SHIPPING_JOD = shippingJOD;
        updateContactUI(contact);
        syncCartUI();
      },
      (err) => {
        console.warn("Settings realtime failed", err);
      }
    );
  } catch (e) {
    console.warn("watchSettings init failed", e);
  }
}

function getProducts() {
  return Array.isArray(productsCache) ? productsCache : [];
}

function updateContactUI(contact) {
  const c = contact || {};
  const p1 = String(c.phone1 || "").trim();
  const p2 = String(c.phone2 || "").trim();
  const em = String(c.email || "").trim();

  const a1 = document.getElementById("contactPhone1");
  const a2 = document.getElementById("contactPhone2");
  const ae = document.getElementById("contactEmailLink");

  if (a1) {
    a1.textContent = p1 || "—";
    a1.href = p1 ? `tel:${p1}` : "#";
  }
  if (a2) {
    a2.textContent = p2 || "—";
    a2.href = p2 ? `tel:${p2}` : "#";
  }
  if (ae) {
    ae.textContent = em || "—";
    ae.href = em ? `mailto:${em}` : "#";
  }
}

/* =========================
   TOAST
========================= */
function showToast(id) {
  const toast = document.getElementById(id);
  if (!toast) return;
  toast.classList.remove("translate-y-20", "opacity-0");
  setTimeout(() => toast.classList.add("translate-y-20", "opacity-0"), 1800);
}

/* =========================
   I18N
========================= */
const i18n = {
  en: {
    hero_title: "GANGSTA BLACK<br>HAS ARRIVED.",
    hero_tag: "Luxury Streetwear",
    hero_sub: "Not for everyone. Built for the real ones.",
    hero_cta: "Shop Now",
    nav_home: "Home",
    nav_collection: "Collection",
    nav_shop: "Shop",
    nav_about: "About",
    nav_contact: "Contact",
    nav_orders: "Orders",
    orders_title: "Orders",
    track_order: "Track Order",
    previous_orders: "Previous orders on this device",
    open_orders_page: "View order status",
    send_whatsapp: "Send on WhatsApp",
    order_not_found: "Order not found or phone does not match.",
    status_NEW: "Preparing",
    status_PROCESSING: "Preparing",
    status_SHIPPED: "On the way",
    status_DONE: "Delivered",
    status_CANCELED: "Canceled",

    featured: "Featured",
    collection_title: "The Collection",
    black_edition: "Black Edition",
    white_edition: "White Edition",
    olive_edition: "Olive Edition",
    limited_line: "Limited drops only.",
    clean_line: "Clean. Bold. Premium.",
    rare_line: "Rare color. Fast sellout.",
    our_story: "Our Story",
    about_title: "About Us",
    about_p1: "Gangsta Black is more than clothing — it's a lifestyle. Street luxury, limited drops, made for those who stand apart.",
    about_p2: "We don’t follow trends — we set them.",
    est: "Est. 2024",
    all_products: "All Products",
    shop_title: "Shop",
    cat_all: "All",
    cat_hoodies: "Hoodies",
    cat_tracksuits: "Tracksuits",
    cat_limited: "Limited",
    checkout: "Checkout",
    your_cart: "Your Cart",
    edit_cart: "Edit cart",
    subtotal: "Subtotal",
    shipping: "Shipping (Jordan)",
    total: "Total",
    place_order: "Place Order (Cash on Delivery)",
    placing_order: "Placing order…",
    phone_hint: "Phones must be Jordan format: 07XXXXXXXX",
    get_in_touch: "Get In Touch",
    contact_title: "Contact",
    follow: "Follow",
    phones: "Phones",
    email: "Email",
    admin_tip: "Admin panel is included in this project.",
    send: "Send Message",
    limited_drops: "Limited Drops Only",
    copyright: "© 2026 Gangsta Black. All rights reserved.",

    ph_name: "Full name",
    ph_phone: "Phone (Jordan) 07XXXXXXXX",
    ph_phone2: "Backup phone 07XXXXXXXX",
    ph_city: "City",
    ph_address: "Full address",
    ph_notes: "Notes (optional)",
    ph_contact_name: "Name",
    ph_contact_email: "Email",
    ph_contact_msg: "Message",

    add_to_cart: "Add to Cart",
    sale: "SALE",
    cart_ok: "Added to cart!",
    msg_ok: "Sent!",
    cart: "Cart",
    cart_empty: "Your cart is empty.",
    clear_cart: "Clear",
    go_checkout: "Checkout",
    remove: "Remove",
    continue_shopping: "Continue",
    close: "Close",

    preview_title: "Order Preview",
    preview_sub: "Preview before confirming. Payment is Cash on Delivery.",
    preview_confirm: "Confirm Order",
    preview_back: "Back",

    order_success_title: "Order Confirmed",
    order_success_sub: "We received your order. We will contact you to confirm.",
    order_number: "Order Number",
    copy: "Copy",
    copied: "Copied!",

    cart_is_empty_alert: "Cart is empty.",
    firebase_not_configured: "Store is not configured yet (Firebase).",
    invalid_phone_alert: "Phone must be 07XXXXXXXX",
    missing_fields_alert: "Please fill all required fields.",
  },
  ar: {
    hero_title: "جانغستا بلاك<br>وصل.",
    hero_tag: "ستريت وير فاخر",
    hero_sub: "مش للجميع. صُنع للحقيقيين.",
    hero_cta: "تسوق الآن",
    nav_home: "الرئيسية",
    nav_collection: "المجموعة",
    nav_shop: "المتجر",
    nav_about: "عنّا",
    nav_contact: "تواصل",
    nav_orders: "الطلبات",
    orders_title: "الطلبات",
    track_order: "تتبع الطلب",
    previous_orders: "طلبات سابقة على نفس الجهاز",
    open_orders_page: "عرض حالة الطلب",
    send_whatsapp: "إرسال على واتساب",
    order_not_found: "الطلب غير موجود أو رقم الهاتف غير مطابق.",
    status_NEW: "قيد التجهيز",
    status_PROCESSING: "قيد التجهيز",
    status_SHIPPED: "في الطريق",
    status_DONE: "تم التوصيل",
    status_CANCELED: "ملغي",

    featured: "مميز",
    collection_title: "المجموعة",
    black_edition: "إصدار الأسود",
    white_edition: "إصدار الأبيض",
    olive_edition: "إصدار الزيتوني",
    limited_line: "إصدارات محدودة فقط.",
    clean_line: "نظيف. جريء. بريميوم.",
    rare_line: "لون نادر. بيخلص بسرعة.",
    our_story: "قصتنا",
    about_title: "من نحن",
    about_p1: "Gangsta Black أكثر من ملابس — أسلوب حياة. فخامة الشارع، إصدارات محدودة، للناس اللي بتميّزوا.",
    about_p2: "إحنا ما بنمشي ورا الترند — إحنا بنعمله.",
    est: "تأسست ٢٠٢٤",
    all_products: "جميع المنتجات",
    shop_title: "المتجر",
    cat_all: "الكل",
    cat_hoodies: "هوديز",
    cat_tracksuits: "أطقم",
    cat_limited: "محدود",
    checkout: "إتمام الطلب",
    your_cart: "محتويات السلة",
    edit_cart: "تعديل السلة",
    subtotal: "المجموع الفرعي",
    shipping: "شحن داخل الأردن",
    total: "المجموع",
    place_order: "إرسال الطلب (الدفع عند الاستلام)",
    placing_order: "جاري إرسال الطلب…",
    phone_hint: "أرقام الهاتف لازم تكون: 07XXXXXXXX",
    get_in_touch: "تواصل معنا",
    contact_title: "اتصل بنا",
    follow: "تابعنا",
    phones: "أرقام التواصل",
    email: "البريد",
    admin_tip: "لوحة الأدمن موجودة بالمشروع.",
    send: "إرسال",
    limited_drops: "إصدارات محدودة فقط",
    copyright: "© ٢٠٢٦ جانغستا بلاك. جميع الحقوق محفوظة.",

    ph_name: "الاسم الكامل",
    ph_phone: "رقم الهاتف (الأردن) 07XXXXXXXX",
    ph_phone2: "رقم هاتف احتياطي 07XXXXXXXX",
    ph_city: "المدينة",
    ph_address: "العنوان الكامل",
    ph_notes: "ملاحظات (اختياري)",
    ph_contact_name: "الاسم",
    ph_contact_email: "البريد الإلكتروني",
    ph_contact_msg: "الرسالة",

    add_to_cart: "أضف للسلة",
    sale: "خصم",
    cart_ok: "تمت الإضافة للسلة!",
    msg_ok: "تم الإرسال!",
    cart: "السلة",
    cart_empty: "سلتك فاضية.",
    clear_cart: "تفريغ",
    go_checkout: "إتمام الطلب",
    remove: "حذف",
    continue_shopping: "متابعة",
    close: "إغلاق",

    preview_title: "معاينة الطلب",
    preview_sub: "معاينة قبل التأكيد. الدفع عند الاستلام.",
    preview_confirm: "تأكيد الطلب",
    preview_back: "رجوع",

    order_success_title: "تم تأكيد الطلب",
    order_success_sub: "وصلنا طلبك. رح نتواصل معك لتأكيده.",
    order_number: "رقم الطلب",
    copy: "نسخ",
    copied: "تم النسخ!",

    cart_is_empty_alert: "السلة فاضية.",
    firebase_not_configured: "المتجر مش مهيأ حالياً (Firebase).",
    invalid_phone_alert: "رقم الهاتف لازم يكون 07XXXXXXXX",
    missing_fields_alert: "عبّي جميع الحقول المطلوبة.",
  },
};

window.GB = window.GB || {};
window.GB.i18n = i18n;

let currentLang = localStorage.getItem(STORAGE.LANG) || "en";

function t(key, fallback) {
  return i18n[currentLang]?.[key] || fallback || key;
}

function positionCartPanel() {
  const panel = document.getElementById("cartPanel");
  if (!panel) return;
  if (document.documentElement.dir === "rtl") {
    panel.classList.remove("right-0", "border-l");
    panel.classList.add("left-0", "border-r");
  } else {
    panel.classList.remove("left-0", "border-r");
    panel.classList.add("right-0", "border-l");
  }
}

function setLang(lang) {
  currentLang = lang;
  localStorage.setItem(STORAGE.LANG, lang);
  const isAr = lang === "ar";
  document.documentElement.lang = isAr ? "ar" : "en";
  document.documentElement.dir = isAr ? "rtl" : "ltr";
  document.body.classList.toggle("font-ar", isAr);

  document.getElementById("heroTitle").innerHTML = i18n[lang].hero_title;

  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const k = el.getAttribute("data-i18n");
    if (i18n[lang][k]) el.textContent = i18n[lang][k];
  });

  document.querySelectorAll("[data-ph]").forEach((el) => {
    const k = el.getAttribute("data-ph");
    if (i18n[lang][k]) el.placeholder = i18n[lang][k];
  });

  // toasts
  const cartToast = document.getElementById("cart-toast");
  const formToast = document.getElementById("form-toast");
  if (cartToast) cartToast.textContent = i18n[lang].cart_ok;
  if (formToast) formToast.textContent = i18n[lang].msg_ok;

  positionCartPanel();
  renderProducts();
  syncCartUI();
}

/* =========================
   THEME
========================= */
function applyTheme(mode) {
  if (mode === "light") {
    document.documentElement.style.setProperty("--bg", "#f7f7f7");
    document.documentElement.style.setProperty("--surface", "#ffffff");
    document.documentElement.style.setProperty("--text", "#0a0a0a");
    document.documentElement.style.setProperty("--secondary", "#d0d0d0");
  } else {
    document.documentElement.style.setProperty("--bg", "#0a0a0a");
    document.documentElement.style.setProperty("--surface", "#141414");
    document.documentElement.style.setProperty("--text", "#ffffff");
    document.documentElement.style.setProperty("--secondary", "#3a3a3a");
  }

  // theme icons (SVG)
  const moon = document.getElementById("themeMoonIcon");
  const sun = document.getElementById("themeSunIcon");
  if (moon && sun) {
    if (mode === "light") {
      moon.classList.add("opacity-40");
      sun.classList.remove("opacity-40");
    } else {
      sun.classList.add("opacity-40");
      moon.classList.remove("opacity-40");
    }
  }
}

function toggleTheme() {
  const cur = localStorage.getItem(STORAGE.THEME) || "dark";
  const next = cur === "dark" ? "light" : "dark";
  localStorage.setItem(STORAGE.THEME, next);
  applyTheme(next);
}

/* =========================
   CART
========================= */
function loadCart() {
  return load(STORAGE.CART, []);
}

function saveCart(c) {
  save(STORAGE.CART, c);
}

function normalizeCart(cart) {
  const out = [];
  for (const it of Array.isArray(cart) ? cart : []) {
    const productId = String(it.productId || "").trim();
    const qty = Number(it.qty || 0);
    if (!productId || !Number.isFinite(qty) || qty <= 0) continue;
    out.push({ productId, qty: Math.min(50, Math.floor(qty)) });
  }
  return out;
}

function cartItemCount(cart) {
  return (Array.isArray(cart) ? cart : []).reduce((sum, it) => sum + Number(it.qty || 0), 0);
}

function calcTotals(products, cart) {
  let subtotal = 0;
  for (const item of cart) {
    const p = products.find((x) => x.id === item.productId && x.isActive !== false);
    if (!p) continue;
    const base = Number(p.price || 0);
    const unit = applyDiscount(p, base);
    subtotal += unit * Number(item.qty || 0);
  }
  subtotal = Number(subtotal.toFixed(2));
  const shipping = cart.length ? Number(SHIPPING_JOD || 0) : 0;
  const total = Number((subtotal + shipping).toFixed(2));
  return { subtotal, shipping, total };
}

function updateCartCountBadge() {
  const badge = document.getElementById("cartCount");
  if (!badge) return;
  const count = cartItemCount(loadCart());
  badge.textContent = String(count);
  badge.classList.toggle("hidden", count <= 0);
}

function openCart() {
  const drawer = document.getElementById("cartDrawer");
  if (!drawer) return;
  drawer.classList.remove("hidden");
  document.body.style.overflow = "hidden";
  syncCartUI();
}

function closeCart() {
  const drawer = document.getElementById("cartDrawer");
  if (!drawer) return;
  drawer.classList.add("hidden");
  document.body.style.overflow = "";
}

function renderCartDrawer(products, cart) {
  const itemsBox = document.getElementById("cartItems");
  const emptyHint = document.getElementById("cartEmptyHint");
  if (!itemsBox || !emptyHint) return;

  if (!cart.length) {
    itemsBox.innerHTML = `<div class="text-white/50 text-sm">${t("cart_empty")}</div>`;
    emptyHint.classList.remove("hidden");
    return;
  }

  emptyHint.classList.add("hidden");

  itemsBox.innerHTML = cart
    .map((item) => {
      const p = products.find((x) => x.id === item.productId);
      if (!p) {
        return `
          <div class="border border-white/10 rounded-lg p-3">
            <div class="flex items-center justify-between gap-3">
              <div class="text-sm text-white/70">Unknown product</div>
              <button class="text-xs underline text-white/50 hover:text-white" onclick="removeFromCart('${item.productId}')">${t("remove")}</button>
            </div>
          </div>
        `;
      }
      const name = currentLang === "ar" ? p.name_ar : p.name_en;
      const base = Number(p.price || 0);
      const unit = Number(applyDiscount(p, base).toFixed(2));
      const line = Number((unit * item.qty).toFixed(2));

      const cover = getImgUrl(Array.isArray(p.images) ? p.images[0] : null);

      return `
        <div class="border border-white/10 rounded-lg p-3">
          <div class="flex gap-3">
            <div class="w-14 h-14 rounded border border-white/10 overflow-hidden bg-black/30 flex items-center justify-center">
              ${cover ? `<img src="${cover}" alt="" class="w-full h-full object-cover"/>` : `<span class="font-display text-lg tracking-wider text-white/70">GB</span>`}
            </div>
            <div class="flex-1 min-w-0">
              <div class="flex items-start justify-between gap-3">
                <div class="min-w-0">
                  <div class="text-sm font-medium truncate">${name}</div>
                  <div class="text-xs text-white/50">${fmt(unit)} × ${item.qty}</div>
                </div>
                <button class="text-xs underline text-white/50 hover:text-white" onclick="removeFromCart('${p.id}')">${t("remove")}</button>
              </div>

              <div class="mt-3 flex items-center justify-between gap-3">
                <div class="flex items-center border border-white/10 rounded overflow-hidden">
                  <button class="px-3 py-1 hover:bg-white/5 transition-colors" onclick="changeQty('${p.id}', -1)">−</button>
                  <span class="px-3 text-sm">${item.qty}</span>
                  <button class="px-3 py-1 hover:bg-white/5 transition-colors" onclick="changeQty('${p.id}', 1)">+</button>
                </div>
                <div class="text-sm font-semibold">${fmt(line)}</div>
              </div>
            </div>
          </div>
        </div>
      `;
    })
    .join("");
}

function renderCheckoutCartSummary(products, cart) {
  const box = document.getElementById("checkoutCartItems");
  const empty = document.getElementById("checkoutCartEmpty");
  if (!box || !empty) return;

  if (!cart.length) {
    box.innerHTML = "";
    empty.classList.remove("hidden");
    return;
  }
  empty.classList.add("hidden");

  box.innerHTML = cart
    .map((item) => {
      const p = products.find((x) => x.id === item.productId);
      if (!p) return "";
      const name = currentLang === "ar" ? p.name_ar : p.name_en;
      const unit = Number(applyDiscount(p, Number(p.price || 0)).toFixed(2));
      return `
        <div class="flex items-center justify-between gap-3 text-white/80">
          <div class="truncate">${name} <span class="text-white/40">× ${item.qty}</span></div>
          <div class="text-white/60 text-xs">${fmt(unit)}</div>
        </div>
      `;
    })
    .join("");
}

function syncCartUI() {
  const products = getProducts();
  const cart = normalizeCart(loadCart());
  saveCart(cart);

  updateCartCountBadge();

  const { subtotal, shipping, total } = calcTotals(products, cart);

  const checkoutSubtotalEl = document.getElementById("checkout-subtotal");
  const checkoutTotalEl = document.getElementById("checkout-total");
  const shippingFeeEl = document.getElementById("shipping-fee");
  if (checkoutSubtotalEl) checkoutSubtotalEl.textContent = fmt(subtotal);
  if (checkoutTotalEl) checkoutTotalEl.textContent = fmt(total);
  if (shippingFeeEl) shippingFeeEl.textContent = fmt(shipping);

  const cartSubtotalEl = document.getElementById("cartSubtotal");
  const cartTotalEl = document.getElementById("cartTotal");
  const cartShippingEl = document.getElementById("cartShipping");
  if (cartSubtotalEl) cartSubtotalEl.textContent = fmt(subtotal);
  if (cartTotalEl) cartTotalEl.textContent = fmt(total);
  if (cartShippingEl) cartShippingEl.textContent = fmt(shipping);

  renderCartDrawer(products, cart);
  renderCheckoutCartSummary(products, cart);
}

function addToCart(productId) {
  const cart = normalizeCart(loadCart());
  const found = cart.find((x) => x.productId === productId);
  if (found) found.qty += 1;
  else cart.push({ productId, qty: 1 });
  saveCart(cart);
  syncCartUI();
  showToast("cart-toast");
}

function changeQty(productId, delta) {
  const cart = normalizeCart(loadCart());
  const found = cart.find((x) => x.productId === productId);
  if (!found) return;
  found.qty += Number(delta || 0);
  if (found.qty <= 0) {
    saveCart(cart.filter((x) => x.productId !== productId));
  } else {
    saveCart(cart);
  }
  syncCartUI();
}

function removeFromCart(productId) {
  const cart = normalizeCart(loadCart()).filter((x) => x.productId !== productId);
  saveCart(cart);
  syncCartUI();
}

function clearCart() {
  saveCart([]);
  syncCartUI();
}

// Expose for inline onclick handlers
window.addToCart = addToCart;
window.changeQty = changeQty;
window.removeFromCart = removeFromCart;

/* =========================
   PRODUCTS GRID
========================= */
let currentCategory = "all";

function renderProducts() {
  const grid = document.getElementById("products-grid");
  if (!grid) return;

  const products = getProducts().filter((p) => p.isActive !== false);
  const filtered = currentCategory === "all" ? products : products.filter((p) => p.category === currentCategory);

  if (!filtered.length) {
    grid.innerHTML = `<div class="text-white/50">No products</div>`;
    return;
  }

  grid.innerHTML = filtered
    .map((p) => {
      const name = currentLang === "ar" ? p.name_ar : p.name_en;
      const base = Number(p.price);
      const after = applyDiscount(p, base);
      const hasDisc = after !== base;
      const cover = getImgUrl(Array.isArray(p.images) ? p.images[0] : null);

      return `
        <div class="cardHover group">
          <div class="relative aspect-[3/4] rounded-lg overflow-hidden mb-3 border border-white/10 bg-black/30" onclick="openProduct('${p.id}')">
            ${cover ? `<img src="${cover}" alt="${name}" class="absolute inset-0 w-full h-full object-cover"/>` : ``}
            ${!cover ? `<div class="absolute inset-0 flex items-center justify-center"><span class="font-display text-2xl tracking-wider text-white/65">GB</span></div>` : ``}

            ${hasDisc ? `<div class="absolute top-2 right-2 bg-[color:var(--primary)] text-white text-[10px] tracking-widest uppercase px-2 py-1 rounded-full">${t("sale")}</div>` : ""}

            <div class="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
              <button class="btnShine bg-white text-black text-[10px] sm:text-xs tracking-widest uppercase px-4 sm:px-6 py-2 sm:py-3 transform translate-y-4 group-hover:translate-y-0 transition-transform rounded"
                onclick="event.stopPropagation(); addToCart('${p.id}')">${t("add_to_cart")}</button>
            </div>
          </div>

          <h3 class="font-medium text-xs sm:text-sm mb-1">${name}</h3>
          <div class="text-xs sm:text-sm">
            ${hasDisc ? `<span class="text-white/40 line-through mr-2">${fmt(base)}</span>` : ``}
            <span class="text-white/80">${fmt(after)}</span>
          </div>
        </div>
      `;
    })
    .join("");
}

/* =========================
   PRODUCT MODAL (Carousel)
========================= */
let pmProduct = null;
let pmIndex = 0;

function openProduct(productId) {
  const p = getProducts().find((x) => x.id === productId);
  if (!p) return;
  pmProduct = p;
  pmIndex = 0;

  const modal = document.getElementById("productModal");
  if (!modal) return;

  document.getElementById("pmName").textContent = currentLang === "ar" ? (p.name_ar || "—") : (p.name_en || "—");

  const base = Number(p.price || 0);
  const after = Number(applyDiscount(p, base).toFixed(2));
  const hasDisc = after !== base;

  document.getElementById("pmPrice").innerHTML = hasDisc
    ? `<span class="text-white/40 line-through mr-2">${fmt(base)}</span><span class="text-white">${fmt(after)}</span>`
    : `<span class="text-white">${fmt(after)}</span>`;

  const discTag = document.getElementById("pmDiscount");
  if (discTag) discTag.classList.toggle("hidden", !hasDisc);

  const meta = document.getElementById("pmMeta");
  if (meta) {
    const cat = String(p.category || "—");
    meta.textContent = (currentLang === "ar") ? `التصنيف: ${cat}` : `Category: ${cat}`;
  }

  const addBtn = document.getElementById("pmAddBtn");
  if (addBtn) {
    addBtn.onclick = () => addToCart(p.id);
  }

  renderProductModalImages();

  modal.classList.remove("hidden");
  document.body.style.overflow = "hidden";
}

function closeProductModal() {
  const modal = document.getElementById("productModal");
  if (!modal) return;
  modal.classList.add("hidden");
  document.body.style.overflow = "";
}

function renderProductModalImages() {
  const imgEl = document.getElementById("pmMainImg");
  const noImg = document.getElementById("pmNoImg");
  const thumbs = document.getElementById("pmThumbs");
  if (!imgEl || !thumbs || !noImg) return;

  const images = Array.isArray(pmProduct?.images) ? pmProduct.images : [];
  const urls = images.map(getImgUrl).filter(Boolean);

  if (!urls.length) {
    imgEl.src = "";
    imgEl.classList.add("hidden");
    noImg.classList.remove("hidden");
    noImg.classList.add("flex");
    thumbs.innerHTML = `<div class="text-white/40 text-xs">No images</div>`;
    return;
  }

  noImg.classList.add("hidden");
  noImg.classList.remove("flex");
  imgEl.classList.remove("hidden");

  pmIndex = Math.max(0, Math.min(pmIndex, urls.length - 1));
  imgEl.src = urls[pmIndex];

  thumbs.innerHTML = urls
    .map((u, idx) => {
      const active = idx === pmIndex;
      return `
        <button class="shrink-0 w-16 h-16 rounded border ${active ? "border-[color:var(--primary)]" : "border-white/10"} overflow-hidden" onclick="setPmIndex(${idx})" type="button">
          <img src="${u}" alt="" class="w-full h-full object-cover"/>
        </button>
      `;
    })
    .join("");
}

function setPmIndex(idx) {
  pmIndex = idx;
  renderProductModalImages();
}

function pmNext() {
  const images = Array.isArray(pmProduct?.images) ? pmProduct.images : [];
  const urls = images.map(getImgUrl).filter(Boolean);
  if (!urls.length) return;
  pmIndex = (pmIndex + 1) % urls.length;
  renderProductModalImages();
}

function pmPrev() {
  const images = Array.isArray(pmProduct?.images) ? pmProduct.images : [];
  const urls = images.map(getImgUrl).filter(Boolean);
  if (!urls.length) return;
  pmIndex = (pmIndex - 1 + urls.length) % urls.length;
  renderProductModalImages();
}

window.openProduct = openProduct;
window.setPmIndex = setPmIndex;

/* =========================
   ORDER FLOW (Preview + Firestore)
========================= */
function isJordanMobile(phone) {
  return /^07\d{8}$/.test(String(phone || "").trim());
}

function generateOrderNumber() {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const mi = String(d.getMinutes()).padStart(2, "0");
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `GB-${yyyy}${mm}${dd}-${hh}${mi}-${rand}`;
}


function saveOrderToLocalHistory(orderNumber, phone){
  try{
    const key="gb_orders";
    const arr=JSON.parse(localStorage.getItem(key)||"[]");
    const cleaned=Array.isArray(arr)?arr:[];
    const item={ orderNumber: String(orderNumber||""), phone: String(phone||""), createdAtMs: Date.now() };
    // avoid duplicates
    const exists=cleaned.some(x=>x && x.orderNumber===item.orderNumber);
    if(!exists){
      cleaned.unshift(item);
      localStorage.setItem(key, JSON.stringify(cleaned.slice(0,50)));
    }
  }catch(e){}
}

function statusLabel(code){
  const k = "status_" + String(code||"").toUpperCase();
  const label = t(k);
  return label && label !== k ? label : String(code||"");
}

function openOrderModal(order) {
  const modal = document.getElementById("orderModal");
  if (!modal) return;
  const numEl = document.getElementById("orderNumberText");
  const summaryEl = document.getElementById("orderSummary");
  if (numEl) numEl.textContent = order?.orderNumber || "—";
  const openBtn = document.getElementById("openOrdersPageBtn");
  if(openBtn){
    const phone = order?.customer?.phone || "";
    openBtn.href = `orders.html?order=${encodeURIComponent(order?.orderNumber||"")}&phone=${encodeURIComponent(phone)}`;
  }
  // Optional WhatsApp share (useful in local/offline mode)
  const waBtn = document.getElementById("sendWhatsAppBtn");
  if (waBtn) {
    const storePhone = String((settingsCache?.contact?.phone1 || CFG.whatsappNumber || "")).trim();
    if (!fbReady && storePhone) {
      const digits = storePhone.replace(/\D/g, "");
      // Jordan: convert 07XXXXXXXX -> 9627XXXXXXXX
      const waNumber = digits.startsWith("07") ? ("962" + digits.slice(1)) : (digits.startsWith("7") ? ("962" + digits) : digits);
      const msgLines = [
        "NEW ORDER — Gangsta Black",
        `Order: ${order?.orderNumber || ""}`,
        `Name: ${order?.customer?.name || ""}`,
        `Phone: ${order?.customer?.phone || ""} (backup: ${order?.customer?.phone2 || ""})`,
        `City: ${order?.customer?.city || ""}`,
        `Address: ${order?.customer?.address || ""}`,
        order?.customer?.notes ? `Notes: ${order.customer.notes}` : "",
        "",
        "Items:",
        ...(Array.isArray(order?.items) ? order.items.map(i => `- ${(currentLang==="ar"?i.name_ar:i.name_en)} x${i.qty} = ${fmt(i.lineTotal)}`) : []),
        "",
        `Total: ${fmt(order?.totalJOD || 0)}`,
      ].filter(Boolean).join("\n");
      waBtn.href = `https://wa.me/${encodeURIComponent(waNumber)}?text=${encodeURIComponent(msgLines)}`;
      waBtn.classList.remove("hidden");
    } else {
      waBtn.classList.add("hidden");
    }
  }

  if (summaryEl) {
    const items = Array.isArray(order?.items) ? order.items : [];
    const lines = items
      .map((i) => `• ${(currentLang === "ar" ? i.name_ar : i.name_en)} × ${i.qty}`)
      .join("<br>");
    summaryEl.innerHTML = `
      <div class="text-white/60 text-sm">${t("total")}: <span class="text-white">${fmt(order?.totalJOD || 0)}</span></div>
      <div class="mt-2 text-xs text-white/50">${lines}</div>
    `;
  }
  modal.classList.remove("hidden");
  document.body.style.overflow = "hidden";
}

function closeOrderModal() {
  const modal = document.getElementById("orderModal");
  if (!modal) return;
  modal.classList.add("hidden");
  document.body.style.overflow = "";
}

let pendingOrder = null;

function openPreviewModal(order) {
  pendingOrder = order;
  const modal = document.getElementById("previewModal");
  if (!modal) return;

  const body = document.getElementById("previewBody");
  if (body) {
    const c = order.customer;
    const itemsHtml = order.items
      .map((i) => {
        const nm = currentLang === "ar" ? i.name_ar : i.name_en;
        return `<div class="flex items-center justify-between gap-3"><div class="truncate">${nm} <span class="text-white/40">× ${i.qty}</span></div><div class="text-white/60 text-xs">${fmt(i.lineTotal)}</div></div>`;
      })
      .join("");

    body.innerHTML = `
      <div class="text-white/60">${currentLang === "ar" ? "معلومات الزبون" : "Customer"}:</div>
      <div class="text-white/80 text-sm">
        <div>${c.name}</div>
        <div>${c.phone} <span class="text-white/40">(backup: ${c.phone2})</span></div>
        <div>${c.city} — ${c.address}</div>
        ${c.notes ? `<div class="text-white/40 text-xs mt-1">${currentLang === "ar" ? "ملاحظات" : "Notes"}: ${c.notes}</div>` : ``}
      </div>

      <div class="mt-4 pt-4 border-t border-white/10">
        <div class="text-white/60 mb-2">${currentLang === "ar" ? "المنتجات" : "Items"}:</div>
        <div class="space-y-2">${itemsHtml}</div>
      </div>

      <div class="mt-4 pt-4 border-t border-white/10 space-y-2">
        <div class="flex items-center justify-between"><div class="text-white/60">${t("subtotal")}</div><div>${fmt(order.subtotalJOD)}</div></div>
        <div class="flex items-center justify-between"><div class="text-white/60">${t("shipping")}</div><div>${fmt(order.shippingJOD)}</div></div>
        <div class="flex items-center justify-between font-semibold"><div>${t("total")}</div><div>${fmt(order.totalJOD)}</div></div>
        <div class="text-xs text-white/40 mt-1">${currentLang === "ar" ? "الدفع عند الاستلام" : "Payment: Cash on Delivery"}</div>
      </div>
    `;
  }

  modal.classList.remove("hidden");
  document.body.style.overflow = "hidden";
}

function closePreviewModal() {
  const modal = document.getElementById("previewModal");
  if (!modal) return;
  modal.classList.add("hidden");
  document.body.style.overflow = "";
}

async function submitOrderToFirestore(order) {
  // Firebase mode
  if (fbReady && db) {
    const orderNumber = order.orderNumber || generateOrderNumber();
    const ref = db.collection("orders").doc(orderNumber);

    const payload = {
      orderNumber,
      createdAtMs: order.createdAtMs || Date.now(),
      createdAt: firebase.firestore.FieldValue.serverTimestamp(),
      status: "NEW",
      payment: "COD",
      customer: order.customer,
      items: order.items,
      subtotalJOD: Number(order.subtotalJOD || 0),
      shippingJOD: Number(order.shippingJOD || 0),
      totalJOD: Number(order.totalJOD || 0),
    };

    await ref.set(payload);
    return payload;
  }

  // Local/offline mode (no Firebase)
  const orderNumber = order.orderNumber || generateOrderNumber();
  const payload = {
    orderNumber,
    createdAtMs: order.createdAtMs || Date.now(),
    status: "NEW",
    payment: "COD",
    customer: order.customer,
    items: order.items,
    subtotalJOD: Number(order.subtotalJOD || 0),
    shippingJOD: Number(order.shippingJOD || 0),
    totalJOD: Number(order.totalJOD || 0),
    _local: true,
  };

  try {
    const arr = load(STORAGE.ORDERS_DATA, []);
    const list = Array.isArray(arr) ? arr : [];
    list.unshift(payload);
    save(STORAGE.ORDERS_DATA, list.slice(0, 500));
  } catch (e) {
    console.warn("Local order save failed", e);
  }

  return payload;
}

function buildOrderFromForm() {
  const cart = normalizeCart(loadCart());
  if (!cart.length) {
    alert(t("cart_is_empty_alert"));
    return null;
  }

  const name = document.getElementById("c-name")?.value.trim();
  const phone = document.getElementById("c-phone")?.value.trim();
  const phone2 = document.getElementById("c-phone2")?.value.trim();
  const city = document.getElementById("c-city")?.value.trim();
  const address = document.getElementById("c-address")?.value.trim();
  const notes = document.getElementById("c-notes")?.value.trim();

  if (!name || !phone || !phone2 || !city || !address) {
    alert(t("missing_fields_alert"));
    return null;
  }
  if (!isJordanMobile(phone) || !isJordanMobile(phone2)) {
    alert(t("invalid_phone_alert"));
    return null;
  }

  const products = getProducts();
  const items = cart
    .map((ci) => {
      const p = products.find((x) => x.id === ci.productId);
      if (!p) return null;
      const base = Number(p.price || 0);
      const unitPrice = Number(applyDiscount(p, base).toFixed(2));
      const lineTotal = Number((unitPrice * Number(ci.qty || 0)).toFixed(2));
      return {
        productId: p.id,
        name_en: String(p.name_en || ""),
        name_ar: String(p.name_ar || ""),
        qty: Number(ci.qty || 0),
        unitPrice,
        lineTotal,
      };
    })
    .filter(Boolean);

  const { subtotal, shipping, total } = calcTotals(products, cart);

  return {
    orderNumber: generateOrderNumber(),
    createdAtMs: Date.now(),
    customer: { name, phone, phone2, city, address, notes },
    items,
    subtotalJOD: subtotal,
    shippingJOD: shipping,
    totalJOD: total,
  };
}

async function onCheckoutSubmit(e) {
  e.preventDefault();
  const order = buildOrderFromForm();
  if (!order) return;
  openPreviewModal(order);
}

async function confirmPreviewOrder() {
  if (!pendingOrder) return;

  const confirmBtn = document.getElementById("previewConfirmBtn");
  const oldText = confirmBtn ? confirmBtn.textContent : "";

  if (confirmBtn) {
    confirmBtn.disabled = true;
    confirmBtn.classList.add("opacity-60", "cursor-not-allowed");
    confirmBtn.textContent = t("placing_order");
  }

  try {
    const saved = await submitOrderToFirestore(pendingOrder);
    if (!saved) return;

    closePreviewModal();

    clearCart();
    document.getElementById("checkout-form")?.reset();

    saveOrderToLocalHistory(saved.orderNumber, pendingOrder?.customer?.phone || "");
    openOrderModal(saved);
  } catch (e) {
    console.error(e);
    alert("Failed to place order.");
  } finally {
    if (confirmBtn) {
      confirmBtn.disabled = false;
      confirmBtn.classList.remove("opacity-60", "cursor-not-allowed");
      confirmBtn.textContent = oldText || t("preview_confirm");
    }
  }
}

/* =========================
   INIT
========================= */
document.addEventListener("DOMContentLoaded", async () => {
  // theme
  applyTheme(localStorage.getItem(STORAGE.THEME) || "dark");

  // init firebase (if configured)
  initFirebase();

  // load settings
  await fetchSettings();

  // products
  await fetchProducts();

  // realtime (optional)
  watchSettings();
  watchProducts();

  // lang
  setLang(currentLang);

  // mobile menu
  const menuBtn = document.getElementById("menuBtn");
  const mobileMenu = document.getElementById("mobileMenu");
  const closeMenu = document.getElementById("closeMenu");
  if (menuBtn && mobileMenu && closeMenu) {
    menuBtn.addEventListener("click", () => mobileMenu.classList.remove("hidden"));
    closeMenu.addEventListener("click", () => mobileMenu.classList.add("hidden"));
    mobileMenu.querySelectorAll("a").forEach((a) => a.addEventListener("click", () => mobileMenu.classList.add("hidden")));
  }

  // smooth scroll
  document.querySelectorAll('a[href^="#"]').forEach((a) => {
    a.addEventListener("click", (ev) => {
      ev.preventDefault();
      const target = document.querySelector(a.getAttribute("href"));
      if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  });

  // theme toggle
  document.getElementById("themeBtn")?.addEventListener("click", toggleTheme);

  // lang toggle
  document.getElementById("langBtn")?.addEventListener("click", () => setLang(currentLang === "en" ? "ar" : "en"));

  // category tabs
  document.querySelectorAll(".category-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      document.querySelectorAll(".category-tab").forEach((t2) => {
        t2.classList.remove("active", "opacity-100", "border-white");
        t2.classList.add("opacity-50", "border-transparent");
      });
      tab.classList.add("active", "opacity-100", "border-white");
      tab.classList.remove("opacity-50", "border-transparent");
      currentCategory = tab.getAttribute("data-category") || "all";
      renderProducts();
    });
  });

  // cart drawer
  document.getElementById("cartBtn")?.addEventListener("click", openCart);
  document.getElementById("cartCloseBtn")?.addEventListener("click", closeCart);
  document.getElementById("cartBackdrop")?.addEventListener("click", closeCart);
  document.getElementById("clearCartBtn")?.addEventListener("click", clearCart);
  document.getElementById("goCheckoutBtn")?.addEventListener("click", () => {
    closeCart();
    const el = document.getElementById("checkoutBox") || document.getElementById("shop");
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  });
  document.getElementById("openCartFromCheckout")?.addEventListener("click", openCart);

  // product modal
  document.getElementById("pmClose")?.addEventListener("click", closeProductModal);
  document.getElementById("pmNext")?.addEventListener("click", pmNext);
  document.getElementById("pmPrev")?.addEventListener("click", pmPrev);
  document.getElementById("productModal")?.addEventListener("click", (ev) => {
    // close when clicking backdrop
    if (ev.target && ev.target.id === "productModal") closeProductModal();
  });

  // preview modal
  document.getElementById("previewClose")?.addEventListener("click", closePreviewModal);
  document.getElementById("previewCancelBtn")?.addEventListener("click", closePreviewModal);
  document.getElementById("previewConfirmBtn")?.addEventListener("click", confirmPreviewOrder);
  document.getElementById("previewModal")?.addEventListener("click", (ev) => {
    if (ev.target && ev.target.id === "previewModal") closePreviewModal();
  });

  // order modal
  document.getElementById("orderModalClose")?.addEventListener("click", closeOrderModal);
  document.getElementById("orderCloseBtn")?.addEventListener("click", closeOrderModal);
  document.getElementById("orderContinueBtn")?.addEventListener("click", () => {
    closeOrderModal();
    const el = document.getElementById("shop");
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  });

  document.getElementById("copyOrderBtn")?.addEventListener("click", async () => {
    const txt = document.getElementById("orderNumberText")?.textContent || "";
    try {
      await navigator.clipboard.writeText(txt);
      const btn = document.getElementById("copyOrderBtn");
      if (!btn) return;
      const old = btn.textContent;
      btn.textContent = t("copied");
      setTimeout(() => (btn.textContent = old), 1200);
    } catch {
      alert(txt);
    }
  });

  // contact form (demo)
  document.getElementById("contact-form")?.addEventListener("submit", (ev) => {
    ev.preventDefault();
    ev.target.reset();
    showToast("form-toast");
  });

  // checkout submit => preview
  document.getElementById("checkout-form")?.addEventListener("submit", onCheckoutSubmit);

  // initial
  syncCartUI();
});
