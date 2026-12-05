# Changelog

## 1.1.1 (2026-12-05)

### מה חדש
- כל מה שב-1.1.0 (עותק של מפתח החיבור בגיבוי של Homebridge, וטקסט לפני שם כל מתג).
- עדכונים מתפרסמים מעכשיו אוטומטית מ-GitHub (Trusted Publishing).

### What's new
- Everything in 1.1.0 (own copy of the pairing key in the Homebridge backup, and text before every switch name).
- Updates are now published automatically from GitHub (trusted publishing).

## 1.1.0 (2026-12-05)

### מה חדש
- הפלאגין שומר עותק משלו של מפתח החיבור לטלוויזיה, בתוך תיקיית Homebridge. ככה המפתח נכלל בגיבוי של Homebridge, והפלאגין ממשיך לעבוד גם אם מסירים את homebridge-webos-tv.
- הגדרה חדשה: **טקסט לפני שם כל מתג**. למשל LGTV יוצר "LGTV Netflix". שם שכבר מתחיל בטקסט הזה לא משתנה.

### What's new
- The plugin keeps its own copy of the TV pairing key inside the Homebridge folder, so it is included in Homebridge backups and keeps working even if homebridge-webos-tv is removed.
- New option: **Text before every switch name**, for example LGTV gives "LGTV Netflix". Names that already start with it are left as they are.

## 1.0.0 (2026-12-05)

### מה חדש
- גרסה ראשונה: מתג לכל אפליקציה בטלוויזיית LG, כקבוצת מתגים רגילה ויציבה ב-Apple Home.
- הדלקת מתג פותחת את האפליקציה, ומדליקה קודם את הטלוויזיה אם היא כבויה.
- המתג של האפליקציה שפתוחה עכשיו דלוק, וכל השאר כבויים.
- המפתח של homebridge-webos-tv משמש אוטומטית, כך שהטלוויזיה לא מבקשת אישור חיבור מחדש.
- שמות עם סימנים לא חוקיים, כמו "+", מתוקנים אוטומטית (למשל "Disney+" הופך ל-"Disney Plus").

### What's new
- First release: one switch per app on an LG TV, as a regular, stable switch group in Apple Home.
- Turning a switch on opens the app, and turns the TV on first if it is off.
- The switch of the app on screen is on, and all others are off.
- The pairing key of homebridge-webos-tv is reused automatically, so the TV does not ask to pair again.
- Names with invalid symbols such as "+" are fixed automatically ("Disney+" becomes "Disney Plus").
