# 🎬 Rooya Inventory Rental

**سامانه اجاره تجهیزات دانشجویی دانشگاه صدا و سیما**

سیستم مدیریت اجاره تجهیزات تولید دانشجویی با قابلیت ویرایش بصری قالب PDF تعهدنامه، مدیریت درخواست‌ها، و تولید خودکار اسناد.

---

## ✨ امکانات

### مدیریت تجهیزات
- ثبت، ویرایش و حذف تجهیزات
- دسته‌بندی برند، مدل و شماره اموال
- جستجوی سریع تجهیزات

### سامانه درخواست
- فرم درخواست اجاره تجهیزات
- انتخاب تاریخ شمسی (شروع و پایان)
- مدیریت وضعیت درخواست‌ها (در انتظار، تایید، رد شده)

### تولید PDF تعهدنامه
- تولید خودکار PDF تعهدنامه با اطلاعات دانشجو
- جدول تجهیزات با اطلاعات کامل
- بخش امضا (دانشجو، استاد راهنما، مسئول تحویل)
- فونت وزیرمتن (فارسی)

### ویرایشگر بصری قالب
-drag-and-drop المان‌ها روی صفحه A4
- تغییر اندازه، رنگ، فونت و تراز متن
- آپلود فونت سفارشی
- پیش‌نمایش زنده

### مدیریت کاربران
- ورود مدیر با رمز عبور
- پنل دانشجو برای مشاهده درخواست‌ها
- پنل مدیر برای مدیریت درخواست‌ها و تجهیزات

---

## 🛠️ تکنولوژی‌ها

| لایه | تکنولوژی |
|------|----------|
| فریم‌ورک | React 19 + TypeScript |
| باندلر | Vite 6.2 |
| CSS | Tailwind CSS v4 |
| PDF | jsPDF + jspdf-autotable |
| تقویم | react-modern-calendar-datepicker (شمسی) |
| فونت | وزیرمتن (Vazirmatn) |
| آیکون‌ها | Heroicons (SVG سفارشی) |

---

## 🚀 نصب و اجرا

### پیش‌نیازها
- Node.js 18+
- npm یا yarn

### مراحل نصب

```bash
# کلون کردن پروژه
git clone https://github.com/amire3m/Rooya-Inventory-Rental.git
cd Rooya-Inventory-Rental

# نصب وابستگی‌ها
npm install

# اجرای سرور توسعه
npm run dev
```

برنامه در `http://localhost:5173` اجرا می‌شود.

### بیلد برای تولید

```bash
npm run build
npm run preview
```

---

## 🔐 رمزهای پیش‌فرض

| کاربر | نام کاربری | رمز عبور |
|-------|-----------|----------|
| مدیر | admin | 123456 |

> ⚠️ در محیط تولید حتماً رمز عبور را تغییر دهید.

---

## 📁 ساختار پروژه

```
├── components/
│   ├── Modal.tsx           # کامپوننت مودال
│   ├── TemplateEditor.tsx  # ویرایشگر بصری قالب PDF
│   └── icons.tsx           # آیکون‌های SVG سفارشی
├── services/
│   ├── fontData.ts         # فونت وزیرمتن (Base64)
│   ├── logoData.ts         # لوگوهای پروژه (Base64)
│   ├── pdfService.ts       # تولید PDF تعهدنامه
│   └── templateService.ts  # مدیریت قالب PDF
├── index.tsx               # کامپوننت اصلی اپلیکیشن
├── types.ts                # تایپ‌ها و اینترفیس‌ها
├── constants.ts            # ثابت‌ها و متن‌های رابط کاربری
└── vite.config.ts          # تنظیمات Vite
```

---

## 🤱 مشارکت

1. Fork کنید
2. Branch جدید بسازید (`git checkout -b feature/amazing-feature`)
3. Commit کنید (`git commit -m 'Add amazing feature'`)
4. Push کنید (`git push origin feature/amazing-feature`)
5. Pull Request بزنید

---

## 📄 مجوز

این پروژه متعلق به **دانشگاه صدا و سیما** می‌باشد.

---

<p align="center">ساخته شده با ❤️ برای دانشجویان دانشگاه صدا و سیما</p>

---

## 👤 سازنده

**AmirHossein Esmaeilbeigi (amire3m)** — Television Director, Film Editor, Musician, Developer — Tehran, Iran.

- 🌐 وب‌سایت رسمی: https://amire3m.github.io
- 📸 اینستاگرام: https://www.instagram.com/amire3m/
- ▶️ یوتیوب: https://www.youtube.com/@amire3m
