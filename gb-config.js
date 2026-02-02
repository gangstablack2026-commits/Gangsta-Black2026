// Gangsta Black — Public Config (safe to be public)
// 1) Create a Firebase project
// 2) Enable: Firestore Database, Storage, Authentication (Email/Password)
// 3) Paste your Firebase web app config below
// 4) Set your admin email (the admin panel uses this email + password)

window.GB = window.GB || {};
window.GB.config = {
  // Optional: for Local Mode order notifications (used when Firebase is not configured)
  // whatsappNumber: "079XXXXXXX",

  // Firebase web config (paste from Firebase Console)
  firebase: {
    apiKey: "PASTE_YOUR_API_KEY",
    authDomain: "PASTE_YOUR_AUTH_DOMAIN",
    projectId: "PASTE_YOUR_PROJECT_ID",
    storageBucket: "PASTE_YOUR_STORAGE_BUCKET",
    messagingSenderId: "PASTE_YOUR_SENDER_ID",
    appId: "PASTE_YOUR_APP_ID",
  },

  // Admin email (the admin page asks only for the password)
  // IMPORTANT: create an Auth user with this exact email.
  adminEmail: "admin@gangstablack.com",

  // Defaults (used if Firestore settings are not created yet)
  shippingJOD: 2.0,
  defaultContact: {
    phone1: "0799691748",
    phone2: "0791506540",
    email: "info@gangstablack.com", // dummy email (you can change it from Admin)
  },
};
