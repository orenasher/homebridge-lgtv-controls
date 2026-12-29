<p align="center">
  <img src="https://raw.githubusercontent.com/orenasher/homebridge-lgtv-controls/main/icon-512.png" height="120">
</p>

# LG TV Controls

[![npm](https://badgen.net/npm/v/homebridge-lgtv-controls?icon=npm)](https://www.npmjs.com/package/homebridge-lgtv-controls)
[![donate](https://badgen.net/badge/donate/PayPal/red)](https://paypal.me/orenasher)

[English](#english) | [עברית](#עברית)

---

<!-- community-links:start -->
<div align="center">

<a href="https://whatsapp.com/channel/0029VaLzt1m77qVO7DFHaY2M"><img alt="Follow the WhatsApp channel" src="https://img.shields.io/badge/Follow%20the%20WhatsApp%20channel-25D366?style=for-the-badge&logo=whatsapp&logoColor=white" height="64"></a>

<h3>Apple Home Israel · בית חכם</h3>

<b>New plugins, updates and smart-home tips – first on the WhatsApp channel</b><br>
<b>פלאגינים חדשים, עדכונים וטיפים לבית החכם – קודם כל בערוץ הוואטסאפ</b>

<a href="https://whatsapp.com/channel/0029VaLzt1m77qVO7DFHaY2M"><b>👈 לחצו כאן ועקבו אחרי הערוץ בוואטסאפ 👉</b></a>

<a href="https://chat.whatsapp.com/CeHGsakbDbu6c12ygPSpp5"><img alt="WhatsApp community" src="https://img.shields.io/badge/WhatsApp%20community-128C7E?style=for-the-badge&logo=whatsapp&logoColor=white"></a>
<a href="https://www.facebook.com/share/g/1DbzBW7MWB/"><img alt="Facebook group" src="https://img.shields.io/badge/Facebook%20group-1877F2?style=for-the-badge&logo=facebook&logoColor=white"></a>
<a href="https://www.facebook.com/share/18DkzAx47R/"><img alt="Facebook page" src="https://img.shields.io/badge/Facebook%20page-0866FF?style=for-the-badge&logo=facebook&logoColor=white"></a>
<a href="https://t.me/homekitisrael"><img alt="Telegram" src="https://img.shields.io/badge/Telegram-229ED9?style=for-the-badge&logo=telegram&logoColor=white"></a>
<a href="https://www.instagram.com/homekitisrael"><img alt="Instagram" src="https://img.shields.io/badge/Instagram-E4405F?style=for-the-badge&logo=instagram&logoColor=white"></a>
<a href="https://www.tiktok.com/@homekitisrael"><img alt="TikTok" src="https://img.shields.io/badge/TikTok-000000?style=for-the-badge&logo=tiktok&logoColor=white"></a>

</div>
<!-- community-links:end -->

## English

### What it does
LG webOS TVs in Apple Home, in four parts. Each one can be turned on per TV:
- **TV accessory:** power, the iPhone remote and input selection. **Inputs are learned automatically** from the apps installed on the TV, and a newly installed app is added by itself.
- **"עוצמת הקול" volume dimmer:** brightness is the volume, off is mute. Inside the TV accessory or as its own accessory.
- **On-screen messages:** one switch per message; turning it on shows the message on the TV. Inside the TV accessory or as its own group.
- **App switches:** a regular switch group, one switch per app (details below).

**App switches:** one Apple Home switch per app on your LG webOS TV (Netflix, YouTube, Disney Plus…).
- **Turning a switch on** opens the app. If the TV is off, it is turned on first with Wake-on-LAN.
- **The switch of the app currently on screen is on**, and all others are off. You can use this as an automation trigger, for example "when Netflix opens, dim the lights".
- Each TV appears in Home as **one group of switches**, for example "LG Salon App".

**More controls (off by default, turn on per TV in the settings).** Each one shows in Home as its own group:
- 🔊 **Sound output:** a switch per output (TV speakers, HDMI ARC, optical, Bluetooth, headphones...). The switch of the current output is on.
- 🔇 **Mute switch:** on = the TV is muted.
- 🖼️ **Picture mode:** a switch per mode (standard, vivid, cinema, sports, game, filmmaker...).
- 🌑 **Screen off, sound on:** turns only the screen off, for music or radio. Turn the switch off to bring the screen back.
- 📡 **Channels:** a switch per channel. It types the number on the remote (works in any app, for example STING TV or yes+), or uses the TV's own tuner. If the TV is off, it turns on first.
- 🖥️ **Screen saver sensor:** an occupancy sensor that is "detected" while the screen saver is on. Good for automations, for example "when the screen saver starts, turn off the lights".

**👨‍👩‍👦 App limits for kids (off by default).** For each app you choose:
- **Minutes per day**, for example YouTube for one hour. A message warns a few minutes before the time is up, and then the TV goes back to the home screen. Opening the app again the same day closes it again. The time starts over every day at midnight.
- **Blocked hours**, for example no Netflix between 21:00 and 07:00.
- One switch in Home ("App limits") turns all the limits on and off, for example from a parent's automation.

**📊 Viewing report (always on).** At the top of the settings screen: how long each TV was on and how long each app was on the screen, for today, yesterday, 7 days or 30 days, with a chart by day. Kept only on your Homebridge computer, for 35 days.

**More switches and sensors (off by default, each in its own group):**
- 🎬 **A sensor per app:** "detected" while the app is open, for example "Netflix opens → dim the lights".
- ⏯️ **Playing and paused sensors** (newer webOS), for example "paused → turn a light on".
- 👀 **Watching sensor:** only while the TV is on with a picture (no screen saver, screen not off).
- 📺 **A switch per HDMI input**, with your own names (for example PS5). It turns the TV on if needed.
- ⌨️ **Button sequences as switches**, for example "Sports 1" = `BACK WAIT1 5 0`.
- 🎮 **Remote buttons as switches:** home, back, OK, play, pause, arrows, channel up/down and more.
- 💡 **Screen backlight as a dimmer** (0–100).
- 🌿 **Energy saving switch**, with the level you choose.

**🖼️ A picture next to a message.** In the message list, tap 🖼️ and enter a picture address (`https://…`, for example a camera snapshot address) or a file on the Homebridge computer (for example `/var/lib/homebridge/door.jpg`). PNG or JPG, up to 512 KB. The TV shows it small, next to the message.

**🌐 Settings screen languages:** 🇺🇸 English (default), 🇮🇱 Hebrew, 🇸🇦 Arabic, 🇫🇷 French, 🇩🇪 German, 🇪🇸 Spanish, 🇧🇷 Portuguese, 🇷🇺 Russian, 🇺🇦 Ukrainian, 🇬🇷 Greek, 🇬🇪 Georgian, 🇮🇳 Hindi, 🇨🇳 Chinese and 🇯🇵 Japanese.

### Why another plugin?
TV plugins usually put the app switches **inside the Television accessory**. Apple Home does not always handle that well: now and then the switches disappear, together with every automation built on them.
Here the switches are a **regular, separate accessory**, like any other switch in your home, so they stay stable.

Since 2.0 the plugin fully replaces [homebridge-webos-tv](https://github.com/merdok/homebridge-webos-tv), with a migration tool that keeps all your automations (see below).

### Settings screen
Homebridge UI → Plugins → LG TV Controls → Settings:
1. **Find TVs** finds the LG TVs on your network. Tap **Add**.
2. In each TV's card, switch on what you want: **TV accessory**, **Volume**, **On-screen messages**, **App switches**.
3. For volume and messages: **Inside the TV accessory** on = inside the TV, off = its own group.
4. **Rename** shows a field for a new name.
5. **Name in the plugin** is only for you (settings screen and log). **Name in Apple Home** is what Home shows.
5b. **Start with an app:** switch it on and pick an app. Every time the TV turns on, it opens that app. Off = the home screen.
5c. **Remote buttons after turning on:** pick buttons (e.g. BACK, or a channel number "1 2"), an app and how many seconds to wait. A few seconds after the TV turns on, the plugin presses them.
6. **Sleep timer:** switch it on and choose the minutes. Each duration becomes a switch in the "Sleep timer" group.
7. **Bedtime:** choose the hours, the nights and the message. A "Bedtime" switch in Home turns the limit on and off.
8. For app switches, tick apps from the list.
   - On-screen messages: tap ⏱ next to a message to make it stay on the screen longer (an alert with an OK button that closes by itself after 20 seconds). The list fills in by itself once the TV has been on with the plugin running.
9. Tap **Save** and restart Homebridge.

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


> 📢 **Stay updated:** [follow the WhatsApp channel](https://whatsapp.com/channel/0029VaLzt1m77qVO7DFHaY2M) for new plugins and updates first. Need help? Ask in the [WhatsApp community](https://chat.whatsapp.com/CeHGsakbDbu6c12ygPSpp5), the [Facebook group](https://www.facebook.com/share/g/1DbzBW7MWB/) or on [Telegram](https://t.me/homekitisrael). Also on [Instagram](https://www.instagram.com/homekitisrael) and [TikTok](https://www.tiktok.com/@homekitisrael).

### Moving from homebridge-webos-tv without rebuilding automations
The TV accessory is built with **exactly the same identity** as in the old plugin: same id (from MAC and IP), same services and same input numbers. Home sees the very same TVs, in the same rooms, with the same automations.
1. Back up Homebridge (Settings → Backup).
2. Install LG TV Controls 2.0 and make sure it runs as a Child Bridge.
3. Run one command in the Homebridge UI terminal. It moves every TV from the old settings to the new ones and keeps a backup of config.json:
   ```
   node /var/lib/homebridge/node_modules/homebridge-lgtv-controls/bin/migrate.js /var/lib/homebridge
   ```
4. Restart Homebridge. The TVs show up in Home as before.
5. Once everything works, uninstall homebridge-webos-tv.

**Important:** both plugins must never publish the same TV at the same time. The command removes the TVs from the old plugin's settings in the same step.
After the move you can switch volume and messages to their own accessories (**Its own accessory** / **Their own group**). Automations that used the volume dimmer or message switches inside the TV will then need them picked again.

### Options
| Option | Meaning |
|---|---|
| TV accessory | Power, inputs and remote |
| Volume dimmer | None, **Its own accessory** or **Inside the TV accessory**. Default name "עוצמת הקול" |
| On-screen messages | List of messages, as **their own group** or **inside the TV accessory** |
| App switches group name | For example `LG Salon App` |
| Max inputs | Default 45. The migration keeps the old plugin's number |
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
      "name": "LG TV",
      "ip": "192.168.1.50",
      "mac": "A8:23:FE:5C:D9:26",
      "tvAccessory": true,
      "volume": "separate",
      "notifications": ["Dinner is ready"],
      "notificationsMode": "separate",
      "appsName": "LG Salon App",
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
- Ideas? Open an issue on GitHub.

### Credits
The webOS pairing manifest, and the HomeKit layout of the TV accessory (so migrations keep automations), come from [homebridge-webos-tv](https://github.com/merdok/homebridge-webos-tv) by merdok (MIT). Using the same manifest is what lets this plugin reuse that plugin's pairing key.

### Support
If this plugin helps you, you can support it on [PayPal](https://paypal.me/orenasher) ❤️

Tested on an LG webOS 4.0 TV.

---

<div dir="rtl">

## עברית

### מה הפלאגין עושה
טלוויזיות LG (webOS) ב-Apple Home, עם ארבעה חלקים. כל אחד מהם אפשר להפעיל לכל טלוויזיה בנפרד:
- **אביזר טלוויזיה:** הדלקה וכיבוי, שלט ב-iPhone, ובחירת מקור. **המקורות נלמדים לבד** מהאפליקציות שמותקנות בטלוויזיה, ואפליקציה חדשה שמתקינים נוספת אוטומטית.
- **עמעם "עוצמת הקול":** הבהירות היא הווליום, והכיבוי הוא השתקה. אפשר בתוך אביזר הטלוויזיה או כאביזר נפרד.
- **הודעות על המסך:** מתג לכל הודעה. הדלקה מציגה את ההודעה על הטלוויזיה. אפשר בתוך אביזר הטלוויזיה או כקבוצה נפרדת.
- **מתגי אפליקציות:** קבוצת מתגים רגילה, מתג לכל אפליקציה (מפורט למטה).

**מתגי האפליקציות:** מתג ב-Apple Home לכל אפליקציה בטלוויזיה: נטפליקס, יוטיוב, דיסני ועוד.
- **הדלקת מתג** פותחת את האפליקציה. אם הטלוויזיה כבויה, הפלאגין מדליק אותה קודם (Wake-on-LAN).
- **המתג של האפליקציה שפתוחה עכשיו דלוק**, וכל השאר כבויים. אפשר להשתמש בזה כטריגר לאוטומציות, למשל "כשנטפליקס נפתח, להחשיך את האור".
- כל טלוויזיה מופיעה ב-Home כ**קבוצת מתגים אחת**, למשל "LG Salon App".

**עוד שליטה (כבוי כברירת מחדל, מפעילים לכל טלוויזיה במסך ההגדרות).** כל אחד מופיע ב-Home כקבוצה נפרדת:
- 🔊 **יציאת קול:** מתג לכל יציאה: רמקולי הטלוויזיה, HDMI ARC, אופטי, בלוטוס, אוזניות ועוד. המתג של היציאה הנוכחית דלוק.
- 🔇 **מתג השתקה:** דלוק = הטלוויזיה מושתקת.
- 🖼️ **מצב תמונה:** מתג לכל מצב: רגיל, חי, קולנוע, ספורט, משחק, במאי ועוד.
- 🌑 **מסך כבוי, קול פועל:** מכבה רק את המסך, לשמיעת מוזיקה או רדיו. מכבים את המתג כדי להחזיר את המסך.
- 📡 **ערוצים:** מתג לכל ערוץ. הוא מקיש את המספר בשלט (עובד בכל אפליקציה, למשל סטינג או yes+), או משתמש בטיונר של הטלוויזיה. אם הטלוויזיה כבויה, היא נדלקת קודם.
- 🖥️ **חיישן שומר מסך:** חיישן נוכחות שמזהה כשמופיע שומר המסך. טוב לאוטומציות, למשל "כשמופיע שומר המסך, לכבות את האור".

**👨‍👩‍👦 הגבלת אפליקציות לילדים (כבוי כברירת מחדל).** לכל אפליקציה שבוחרים:
- **דקות ביום**, למשל יוטיוב לשעה. כמה דקות לפני שהזמן נגמר מופיעה הודעה, ואז הטלוויזיה חוזרת למסך הבית. אם פותחים שוב את האפליקציה באותו יום, היא נסגרת שוב. הזמן מתחיל מחדש כל יום בחצות.
- **שעות חסימה**, למשל בלי נטפליקס בין 21:00 ל-07:00.
- מתג אחד ב-Home ("הגבלת אפליקציות") מפעיל ומבטל את כל ההגבלות, למשל מאוטומציה של ההורים.

**📊 דוח צפייה (תמיד פעיל).** בראש מסך ההגדרות: כמה זמן כל טלוויזיה הייתה דלוקה וכמה זמן כל אפליקציה הייתה על המסך, להיום, אתמול, 7 ימים או 30 ימים, עם גרף לפי יום. נשמר רק במחשב של Homebridge, ל-35 ימים.

**עוד מתגים וחיישנים (כבויים כברירת מחדל, כל אחד בקבוצה נפרדת):**
- 🎬 **חיישן לכל אפליקציה:** "מזוהה" כשהאפליקציה פתוחה, למשל "Netflix נפתח ← לעמעם את האור".
- ⏯️ **חיישני הפעלה והשהיה** (webOS חדש), למשל "השהיה ← להדליק אור".
- 👀 **חיישן "צופים בטלוויזיה":** רק כשהטלוויזיה דלוקה עם תמונה (בלי שומר מסך ובלי מסך כבוי).
- 📺 **מתג לכל כניסת HDMI**, עם שמות משלכם (למשל PS5). מדליק את הטלוויזיה אם צריך.
- ⌨️ **רצפי כפתורים כמתגים**, למשל "ספורט 1" = `BACK WAIT1 5 0`.
- 🎮 **כפתורי שלט כמתגים:** בית, חזרה, אישור, הפעלה, השהיה, חצים, ערוץ הבא/הקודם ועוד.
- 💡 **תאורת המסך כעמעם** (0–100).
- 🌿 **מתג חיסכון באנרגיה**, ברמה שבוחרים.

**🖼️ תמונה ליד הודעה.** ברשימת ההודעות לוחצים 🖼️ וכותבים כתובת תמונה (`https://…`, למשל כתובת snapshot של מצלמה) או קובץ במחשב של Homebridge (למשל `/var/lib/homebridge/door.jpg`). PNG או JPG, עד 512KB. הטלוויזיה מציגה אותה קטנה ליד ההודעה.

**🌐 שפות במסך ההגדרות:** 🇺🇸 אנגלית (ברירת מחדל), 🇮🇱 עברית, 🇸🇦 ערבית, 🇫🇷 צרפתית, 🇩🇪 גרמנית, 🇪🇸 ספרדית, 🇧🇷 פורטוגזית, 🇷🇺 רוסית, 🇺🇦 אוקראינית, 🇬🇷 יוונית, 🇬🇪 גאורגית, 🇮🇳 הינדית, 🇨🇳 סינית ו-🇯🇵 יפנית.

### למה עוד פלאגין?
בפלאגינים של טלוויזיה, מתגי האפליקציות יושבים **בתוך אביזר הטלוויזיה**. אפליקציית Home לא תמיד מטפלת בזה טוב: מדי פעם המתגים נעלמים, ואיתם כל האוטומציות שבנית עליהם.
כאן המתגים הם **אביזר רגיל ונפרד**, כמו כל מתג אחר בבית, ולכן הם יציבים.

מגרסה 2.0 הפלאגין מחליף לגמרי את [homebridge-webos-tv](https://github.com/merdok/homebridge-webos-tv), ויש כלי מעבר שמשאיר את כל האוטומציות (ראה למטה).

### מסך ההגדרות
ב-Homebridge UI ← פלאגינים ← LG TV Controls ← הגדרות:
1. **חיפוש טלוויזיות** מוצא את טלוויזיות ה-LG ברשת. לוחצים **הוסף**.
2. בכרטיס של כל טלוויזיה מסמנים במתג מה רוצים: **אביזר טלוויזיה**, **עוצמת הקול**, **הודעות על המסך**, **מתגי אפליקציות**.
3. לעוצמת הקול ולהודעות: **בתוך אביזר הטלוויזיה** דלוק = בתוך הטלוויזיה, כבוי = קבוצה נפרדת.
4. **שינוי שם** מציג שדה לשם חדש.
5. **שם בפלאגין** הוא רק בשבילך (מסך ההגדרות והלוג). **שם ב-Apple Home** הוא מה ש-Home מציג.
5ב. **אפליקציה בהדלקה:** מדליקים ובוחרים אפליקציה. בכל פעם שהטלוויזיה נדלקת היא פותחת אותה. כבוי = מסך הבית.
5ג. **לחיצות שלט אחרי הדלקה:** בוחרים כפתורים (למשל BACK, או מספר ערוץ "1 2"), אפליקציה וכמה שניות לחכות. כמה שניות אחרי שהטלוויזיה נדלקת, הפלאגין לוחץ עליהם.
6. **טיימר שינה:** מדליקים ובוחרים דקות. כל משך זמן הופך למתג בקבוצת "טיימר שינה".
7. **הגבלת זמן:** בוחרים שעות, לילות והודעה. מתג "הגבלת זמן" ב-Home מפעיל ומבטל.
8. במתגי האפליקציות מסמנים את האפליקציות מהרשימה.
   - הודעות על המסך: לוחצים ⏱ ליד הודעה כדי שתישאר על המסך יותר זמן (חלון עם כפתור אישור שנסגר לבד אחרי 20 שניות). הרשימה מתמלאת לבד אחרי שהטלוויזיה דולקת פעם אחת עם הפלאגין.
9. לוחצים **שמור** ומפעילים מחדש את Homebridge.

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


> 📢 **רוצים להתעדכן?** [עקבו אחרי ערוץ הוואטסאפ](https://whatsapp.com/channel/0029VaLzt1m77qVO7DFHaY2M) – פלאגינים חדשים ועדכונים קודם כל שם. צריכים עזרה? שאלו ב[קהילת הוואטסאפ](https://chat.whatsapp.com/CeHGsakbDbu6c12ygPSpp5), ב[קבוצת הפייסבוק](https://www.facebook.com/share/g/1DbzBW7MWB/) או ב[טלגרם](https://t.me/homekitisrael). עקבו גם ב[אינסטגרם](https://www.instagram.com/homekitisrael) וב[טיקטוק](https://www.tiktok.com/@homekitisrael).

### מעבר מלא מ-homebridge-webos-tv בלי לבנות אוטומציות מחדש
אביזר הטלוויזיה נבנה עם **אותה זהות בדיוק** כמו בפלאגין הישן: אותו מזהה (מ-MAC ו-IP), אותם שירותים ואותם מספרי מקורות. לכן Home רואה את אותן טלוויזיות, באותם חדרים ועם אותן אוטומציות.
1. מגבים את Homebridge (הגדרות ← גיבוי).
2. מתקינים את LG TV Controls 2.0 ומוודאים שהוא רץ כ-Child Bridge.
3. מריצים בטרמינל של Homebridge UI פקודה אחת. היא מעבירה את כל הטלוויזיות מההגדרות הישנות לחדשות ושומרת גיבוי של config.json:
   ```
   node /var/lib/homebridge/node_modules/homebridge-lgtv-controls/bin/migrate.js /var/lib/homebridge
   ```
4. מפעילים מחדש את Homebridge. הטלוויזיות מופיעות ב-Home כמו קודם.
5. כשהכל עובד, מסירים את homebridge-webos-tv.

**חשוב:** אסור ששני הפלאגינים יפרסמו את אותה טלוויזיה באותו זמן. הפקודה מוחקת את הטלוויזיות מההגדרות של הפלאגין הישן באותו צעד.
אחרי המעבר אפשר להעביר את העוצמה וההודעות לאביזרים נפרדים (**אביזר נפרד** / **קבוצה נפרדת**). שים לב: אוטומציות שהשתמשו בעמעם או בהודעות שהיו בתוך הטלוויזיה יצטרכו לבחור אותם מחדש.

### הגדרות נוספות
| הגדרה | מה זה |
|---|---|
| אביזר טלוויזיה | הדלקה, מקורות ושלט |
| עמעם עוצמת קול | ללא, **אביזר נפרד**, או **בתוך אביזר הטלוויזיה**. השם ברירת מחדל: "עוצמת הקול" |
| הודעות על המסך | רשימת הודעות, כ**קבוצה נפרדת** או **בתוך אביזר הטלוויזיה** |
| שם קבוצת מתגי האפליקציות | למשל `LG Salon App` |
| מספר מקורות מרבי | ברירת מחדל 45. במעבר נשמר המספר מהפלאגין הישן |
| טקסט לפני שם כל מתג | למשל `LGTV` יוצר "LGTV Netflix" |
| כשמכבים מתג | **לא לעשות כלום** (ברירת מחדל, המתג חוזר למצב דלוק), **לחזור למסך הבית**, או **לכבות את הטלוויזיה** |
| חיבור מאובטח | אוטומטי (ברירת מחדל). בטלוויזיות חדשות אפשר לבחור "תמיד" |
| כתובת שידור ל-Wake-on-LAN | ברירת מחדל `255.255.255.255` |
| זמן המתנה להדלקה | כמה שניות לחכות שהטלוויזיה תידלק לפני פתיחת האפליקציה (ברירת מחדל 30) |

### מה מתוכנן
- רעיונות? אפשר לפתוח Issue ב-GitHub.

### תמיכה
אם הפלאגין עוזר לך, אפשר לתמוך ב-[PayPal](https://paypal.me/orenasher) ❤️

</div>

<!-- community-links-footer:start -->
## 📢 Community · קהילה

<div align="center">

<a href="https://whatsapp.com/channel/0029VaLzt1m77qVO7DFHaY2M"><img alt="Follow the WhatsApp channel" src="https://img.shields.io/badge/Follow%20the%20WhatsApp%20channel-25D366?style=for-the-badge&logo=whatsapp&logoColor=white" height="64"></a>

</div>

**English** – Join **Apple Home Israel**, Israel's Apple Home community. The best way to stay in the loop is the **WhatsApp channel**: new plugins, updates and smart-home tips are posted there first.

| | Where | |
|:--:|---|---|
| ![](https://img.shields.io/badge/WhatsApp-25D366?style=flat-square&logo=whatsapp&logoColor=white) | **WhatsApp channel** – news first ⭐ | **[Follow](https://whatsapp.com/channel/0029VaLzt1m77qVO7DFHaY2M)** |
| ![](https://img.shields.io/badge/WhatsApp-128C7E?style=flat-square&logo=whatsapp&logoColor=white) | WhatsApp community – questions and help | [Join](https://chat.whatsapp.com/CeHGsakbDbu6c12ygPSpp5) |
| ![](https://img.shields.io/badge/Facebook-1877F2?style=flat-square&logo=facebook&logoColor=white) | Facebook group – Apple HomeKit Israel | [Join](https://www.facebook.com/share/g/1DbzBW7MWB/) |
| ![](https://img.shields.io/badge/Facebook-0866FF?style=flat-square&logo=facebook&logoColor=white) | Facebook page | [Like](https://www.facebook.com/share/18DkzAx47R/) |
| ![](https://img.shields.io/badge/Telegram-229ED9?style=flat-square&logo=telegram&logoColor=white) | Telegram channel | [Join](https://t.me/homekitisrael) |
| ![](https://img.shields.io/badge/Instagram-E4405F?style=flat-square&logo=instagram&logoColor=white) | Instagram | [Follow](https://www.instagram.com/homekitisrael) |
| ![](https://img.shields.io/badge/TikTok-000000?style=flat-square&logo=tiktok&logoColor=white) | TikTok | [Follow](https://www.tiktok.com/@homekitisrael) |

**עברית** – הצטרפו ל‑**בית חכם – Apple Home Israel**, קהילת הבית החכם של אפל בישראל. הדרך הכי טובה להתעדכן היא **ערוץ הוואטסאפ**: פלאגינים חדשים, עדכונים וטיפים מתפרסמים שם קודם.

| | איפה | |
|:--:|---|---|
| ![](https://img.shields.io/badge/WhatsApp-25D366?style=flat-square&logo=whatsapp&logoColor=white) | **ערוץ הוואטסאפ** – החדשות קודם כל ⭐ | **[עקבו](https://whatsapp.com/channel/0029VaLzt1m77qVO7DFHaY2M)** |
| ![](https://img.shields.io/badge/WhatsApp-128C7E?style=flat-square&logo=whatsapp&logoColor=white) | הקהילה בוואטסאפ – שאלות ועזרה | [הצטרפו](https://chat.whatsapp.com/CeHGsakbDbu6c12ygPSpp5) |
| ![](https://img.shields.io/badge/Facebook-1877F2?style=flat-square&logo=facebook&logoColor=white) | הקבוצה בפייסבוק – Apple HomeKit ישראל | [הצטרפו](https://www.facebook.com/share/g/1DbzBW7MWB/) |
| ![](https://img.shields.io/badge/Facebook-0866FF?style=flat-square&logo=facebook&logoColor=white) | הדף בפייסבוק | [לייק](https://www.facebook.com/share/18DkzAx47R/) |
| ![](https://img.shields.io/badge/Telegram-229ED9?style=flat-square&logo=telegram&logoColor=white) | ערוץ הטלגרם | [הצטרפו](https://t.me/homekitisrael) |
| ![](https://img.shields.io/badge/Instagram-E4405F?style=flat-square&logo=instagram&logoColor=white) | אינסטגרם | [עקבו](https://www.instagram.com/homekitisrael) |
| ![](https://img.shields.io/badge/TikTok-000000?style=flat-square&logo=tiktok&logoColor=white) | טיקטוק | [עקבו](https://www.tiktok.com/@homekitisrael) |
<!-- community-links-footer:end -->
