Gangsta Black — نسخة GitHub Pages (HTML/CSS/JS فقط)

ليش كان يطلع "Failed to fetch" بالأدمن؟
- لأنك فتحت صفحة الأدمن من ملف (file://...) بدون سيرفر.
- النسخة هاي ما فيها Node/Express نهائياً، وكل شيء شغال عبر Firebase مباشرة.

========================
1) جهّز Firebase (مرة واحدة)
========================
1) افتح Firebase Console واعمل Project جديد.
2) اعمل Web App (Add app -> Web).
3) فعّل:
   - Authentication -> Sign-in method -> Email/Password (Enable)
   - Firestore Database (Create database)
   - Storage (Get started)
4) انسخ Firebase Config (apiKey...appId...) وحطه بملف:
   gb-config.js

========================
2) اعمل حساب الأدمن
========================
- من Firebase Console:
  Authentication -> Users -> Add user
  Email = نفس الموجود ب gb-config.js (adminEmail)
  Password = خليها قوية

========================
3) حط قواعد الحماية (Rules)
========================
- افتح ملف:
  FIREBASE_RULES.txt
- انسخ Firestore rules وحطها في:
  Firestore -> Rules
- انسخ Storage rules وحطها في:
  Storage -> Rules
- لا تنسى تعدّل الايميل داخل القواعد لنفس adminEmail.

========================
4) انشر على GitHub Pages
========================
1) اعمل Repository جديد على GitHub.
2) ارفع كل ملفات المشروع (النسخة هاي).
3) روح Settings -> Pages
   - Source: Deploy from a branch
   - Branch: main / root
4) رح يطلعلك رابط الموقع.

========================
5) رابط الأدمن
========================
- افتح:
  https://YOUR-USER.github.io/YOUR-REPO/gb-admin-9xK2pQ.html

========================
ملاحظات مهمة
========================
- المنتجات والطلبات والإعدادات بتتخزن على Firebase.
- الزبون يطلب (الدفع عند الاستلام) مع "معاينة قبل تأكيد الطلب".
- كل طلب بطلعله Order Number وبيوصل فوراً للأدمن.
- من الأدمن بتقدر:
  إضافة/تعديل/حذف/إخفاء منتجات + خصم + رفع 10 صور للمنتج.
  تغيير أرقام التواصل + الإيميل + قيمة الشحن.
