<p align="center">
  <img src="https://raw.githubusercontent.com/homebridge/branding/latest/logos/homebridge-color-round-stylized.png" height="120">
</p>

# LG TV Controls

[![npm](https://badgen.net/npm/v/homebridge-lgtv-controls?icon=npm)](https://www.npmjs.com/package/homebridge-lgtv-controls)
[![donate](https://badgen.net/badge/donate/PayPal/red)](https://paypal.me/orenasher)

[עברית](#עברית) | [English](#english)

---

<div dir="rtl">

## עברית

### מה הפלאגין עושה
מתג ב-Apple Home לכל אפליקציה בטלוויזיית LG (webOS): נטפליקס, יוטיוב, דיסני ועוד.
- **הדלקת מתג** פותחת את האפליקציה. אם הטלוויזיה כבויה, הפלאגין מדליק אותה קודם (Wake-on-LAN).
- **המתג של האפליקציה שפתוחה עכשיו דלוק**, וכל השאר כבויים. אפשר להשתמש בזה כטריגר לאוטומציות, למשל "כשנטפליקס נפתח, להחשיך את האור".
- כל טלוויזיה מופיעה ב-Home כ**קבוצת מתגים אחת**, למשל "LG Salon App".

### למה עוד פלאגין?
בפלאגינים של טלוויזיה, מתגי האפליקציות יושבים **בתוך אביזר הטלוויזיה**. אפליקציית Home לא תמיד מטפלת בזה טוב: מדי פעם המתגים נעלמים, ואיתם כל האוטומציות שבנית עליהם.
כאן המתגים הם **אביזר רגיל ונפרד**, כמו כל מתג אחר בבית, ולכן הם יציבים.

הפלאגין עובד לצד [homebridge-webos-tv](https://github.com/merdok/homebridge-webos-tv), שממשיך לנהל את הטלוויזיה עצמה (הדלקה, ווליום, כניסות). הטלוויזיה מקבלת כמה חיבורים במקביל, אז אין התנגשות.

### התקנה, צעד אחר צעד
1. ב-Homebridge UI נכנסים ל**פלאגינים**, מחפשים `LG TV Controls` ולוחצים **התקנה**.
2. בהגדרות הפלאגין לוחצים **הוסף טלוויזיה** וממלאים:
   - **שם קבוצת המתגים:** השם שיופיע ב-Home, למשל `LG Salon App`.
   - **כתובת IP** ו-**כתובת MAC** של הטלוויזיה. כדאי לקבע לטלוויזיה כתובת IP בראוטר.
3. בוחרים **הוסף אפליקציה** לכל אפליקציה וממלאים **שם** ו-**App ID**. ה-App ID של כל אפליקציה מופיע בלוג של homebridge-webos-tv, בשורה "App launched, current appId: …", כשפותחים אותה בטלוויזיה.
4. מומלץ להריץ את הפלאגין כ-**Child Bridge**.
5. שומרים ומפעילים מחדש את Homebridge.
6. **חיבור לטלוויזיה:** אם homebridge-webos-tv כבר מחובר לאותה טלוויזיה, המפתח שלו נמצא ומשמש אוטומטית, וזה הכל. הפלאגין שומר עותק של המפתח בתיקיית Homebridge, כך שהוא נכלל בגיבוי. אחרת, מופיעה בטלוויזיה בקשת חיבור, ומאשרים אותה בשלט פעם אחת.
7. אם צריך, מוסיפים את ה-Child Bridge באפליקציית Home עם הקוד שמופיע ב-Homebridge UI.

### מעבר מ-appButtons של homebridge-webos-tv
1. מגדירים את האפליקציות בפלאגין הזה, באותם שמות ו-App ID.
2. מוודאים שהמתגים החדשים עובדים ב-Home, ובונים עליהם את האוטומציות.
3. מוחקים את ה-`appButtons` מההגדרות של homebridge-webos-tv ומפעילים מחדש.

### הגדרות נוספות
| הגדרה | מה זה |
|---|---|
| טקסט לפני שם כל מתג | למשל `LGTV` יוצר "LGTV Netflix" |
| כשמכבים מתג | **לא לעשות כלום** (ברירת מחדל, המתג חוזר למצב דלוק), **לחזור למסך הבית**, או **לכבות את הטלוויזיה** |
| חיבור מאובטח | אוטומטי (ברירת מחדל). בטלוויזיות חדשות אפשר לבחור "תמיד" |
| כתובת שידור ל-Wake-on-LAN | ברירת מחדל `255.255.255.255` |
| זמן המתנה להדלקה | כמה שניות לחכות שהטלוויזיה תידלק לפני פתיחת האפליקציה (ברירת מחדל 30) |

### מה מתוכנן
- אביזר טלוויזיה (הדלקה וכיבוי)
- הודעות על מסך הטלוויזיה
- שליטה בעוצמת הקול

### תמיכה
אם הפלאגין עוזר לך, אפשר לתמוך ב-[PayPal](https://paypal.me/orenasher) ❤️

</div>

---

## English

### What it does
One Apple Home switch per app on your LG webOS TV (Netflix, YouTube, Disney Plus…).
- **Turning a switch on** opens the app. If the TV is off, it is turned on first with Wake-on-LAN.
- **The switch of the app currently on screen is on**, and all others are off. You can use this as an automation trigger, for example "when Netflix opens, dim the lights".
- Each TV appears in Home as **one group of switches**, for example "LG Salon App".

### Why another plugin?
TV plugins usually put the app switches **inside the Television accessory**. Apple Home does not always handle that well: now and then the switches disappear, together with every automation built on them.
Here the switches are a **regular, separate accessory**, like any other switch in your home, so they stay stable.

It works alongside [homebridge-webos-tv](https://github.com/merdok/homebridge-webos-tv), which keeps handling the TV itself (power, volume, inputs). The TV accepts several connections at once, so the two plugins don't conflict.

### Installation, step by step
1. In the Homebridge UI open **Plugins**, search for `LG TV Controls` and click **Install**.
2. In the plugin settings click **Add TV** and fill in:
   - **Switch group name:** the name shown in Home, for example `LG Salon App`.
   - The TV's **IP address** and **MAC address**. Reserving a fixed IP for the TV in your router is recommended.
3. Click **Add app** for each app and enter a **Name** and **App ID**. To find an app's App ID, open it on the TV and look in the homebridge-webos-tv log for "App launched, current appId: …".
4. Running the plugin as a **Child Bridge** is recommended.
5. Save and restart Homebridge.
6. **Pairing:** if homebridge-webos-tv is already paired with the same TV, its key is found and reused automatically, and you're done. The plugin keeps a copy of the key in the Homebridge folder, so it is part of your Homebridge backup. Otherwise the TV shows a connection request: accept it once with the remote.
7. If needed, add the Child Bridge in the Home app with the code shown in the Homebridge UI.

### Moving from homebridge-webos-tv appButtons
1. Add the same apps here, with the same names and App IDs.
2. Check that the new switches work in Home and build your automations on them.
3. Remove `appButtons` from the homebridge-webos-tv settings and restart.

### Options
| Option | Meaning |
|---|---|
| Text before every switch name | For example `LGTV` gives "LGTV Netflix" |
| When a switch is turned off | **Do nothing** (default, the switch returns to on), **Go to the TV home screen**, or **Turn the TV off** |
| Secure connection | Automatic (default). Choose "Always" for newer TVs if needed |
| Wake-on-LAN broadcast address | Default `255.255.255.255` |
| Seconds to wait for the TV to turn on | How long to wait for the TV before opening the app (default 30) |

### Example config
```json
{
  "platform": "LGTVControls",
  "name": "LG TV Controls",
  "tvs": [
    {
      "name": "LG Salon App",
      "ip": "192.168.1.50",
      "mac": "A8:23:FE:5C:D9:26",
      "offAction": "none",
      "apps": [
        { "name": "Netflix", "appId": "netflix" },
        { "name": "YouTube", "appId": "youtube.leanback.v4" },
        { "name": "Disney Plus", "appId": "com.disney.disneyplus-prod" }
      ]
    }
  ]
}
```

### Roadmap
- TV accessory (power on and off)
- Notifications on the TV screen
- Volume control

### Credits
The webOS pairing manifest comes from [homebridge-webos-tv](https://github.com/merdok/homebridge-webos-tv) by merdok (MIT). Using the same manifest is what lets this plugin reuse that plugin's pairing key.

### Support
If this plugin helps you, you can support it on [PayPal](https://paypal.me/orenasher) ❤️

Tested on an LG webOS 4.0 TV.
