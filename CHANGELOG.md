# Changelog

## 2.12.4 (2026-12-30)

### What's new
- 🔒 **Camera passwords stay out of the log** – when the picture of a TV message could not be loaded, its full address was written to the log, with any password or key in it. Now the log shows only the camera's address on the network (for example 192.168.1.20) and the reason.

### מה חדש
- 🔒 **סיסמאות של מצלמות לא מופיעות בלוג** – כשתמונה של הודעה לטלוויזיה לא נטענה, הכתובת המלאה שלה נכתבה בלוג, כולל סיסמה או מפתח אם היו בה. עכשיו הלוג מציג רק את כתובת המצלמה ברשת (למשל 192.168.1.20) ואת הסיבה.

## 2.12.3 (2026-12-30)

### What's new
- ✅ **Apple Home shows what really happened** – when mute, volume or backlight could not be changed, Home goes back to the real state. Sound output and picture mode follow what the TV reports.
- 📺 **Channels, HDMI and button sequences** are no longer sent when the TV did not turn on in time; the log says so.
- 💡 **Backlight** keeps the last known level, also after a restart.
- 🛡️ A mistake in the settings can no longer stop Homebridge from starting.

### מה חדש
- ✅ **אפליקציית הבית מציגה מה שקרה באמת** – כשהשתקה, עוצמת קול או תאורת מסך לא השתנו, הבית חוזר למצב האמיתי. יציאת הקול ומצב התמונה מוצגים לפי מה שהטלוויזיה מדווחת.
- 📺 **ערוצים, HDMI ורצפי כפתורים** כבר לא נשלחים אם הטלוויזיה לא נדלקה בזמן, והלוג מציין זאת.
- 💡 **תאורת המסך** זוכרת את הרמה הידועה האחרונה, גם אחרי הפעלה מחדש.
- 🛡️ טעות בהגדרות כבר לא יכולה למנוע מ-Homebridge לעלות.

## 2.12.2 (2026-12-30)

### What's new
- 🌐 **Six more languages for the settings screen:** 🇺🇦 Ukrainian, 🇬🇷 Greek, 🇬🇪 Georgian, 🇮🇳 Hindi, 🇨🇳 Chinese and 🇯🇵 Japanese – 14 languages in all, each with its flag in the language menu. English stays the default.

### מה חדש
- 🌐 **עוד שש שפות למסך ההגדרות:** 🇺🇦 אוקראינית, 🇬🇷 יוונית, 🇬🇪 גאורגית, 🇮🇳 הינדית, 🇨🇳 סינית ו-🇯🇵 יפנית – בסך הכול 14 שפות, כל אחת עם הדגל שלה בתפריט השפות. אנגלית נשארת ברירת המחדל.

## 2.12.1 (2026-12-30)

### What's new
- 🌐 **Two more languages for the settings screen:** 🇪🇸 Spanish and 🇧🇷 Portuguese.
- 🏳️ **A flag next to every language** in the language menu: 🇺🇸 English (default), 🇮🇱 Hebrew, 🇸🇦 Arabic, 🇫🇷 French, 🇩🇪 German, 🇪🇸 Spanish, 🇧🇷 Portuguese, 🇷🇺 Russian.

### מה חדש
- 🌐 **עוד שתי שפות למסך ההגדרות:** 🇪🇸 ספרדית ו-🇧🇷 פורטוגזית.
- 🏳️ **דגל ליד כל שפה** בתפריט השפות: 🇺🇸 אנגלית (ברירת מחדל), 🇮🇱 עברית, 🇸🇦 ערבית, 🇫🇷 צרפתית, 🇩🇪 גרמנית, 🇪🇸 ספרדית, 🇧🇷 פורטוגזית, 🇷🇺 רוסית.

## 2.12.0 (2026-12-29)

### What's new
- 📊 **Viewing report (always on):** at the top of the settings screen – how long each TV was on and each app was on the screen, for today, yesterday, 7 or 30 days, with a chart by day. Kept only on your Homebridge, for 35 days.
- 🎬 **A sensor per app** – "detected" while the app is open.
- ⏯️ **Playing and paused sensors** (newer webOS).
- 👀 **"Watching" sensor** – only while the TV shows a picture (no screen saver, screen not off).
- 📺 **A switch per HDMI input**, with your own names.
- ⌨️ **Button sequences as switches**, for example "Sports 1" = BACK WAIT1 5 0.
- 🎮 **Remote buttons as switches** – home, back, OK, play, pause, arrows, channel up/down and more.
- 💡 **Screen backlight as a dimmer.**
- 🌿 **Energy saving switch**, with the level you choose.
- 🖼️ **A picture next to a message** – a picture address or a file (PNG/JPG, up to 512 KB).
- ▾ In "More controls", the settings of each item open with "▾ Settings" under it.

All the new switches and sensors are **off by default**, each in its own group in Home.

### מה חדש
- 📊 **דוח צפייה (תמיד פעיל):** בראש מסך ההגדרות – כמה זמן כל טלוויזיה הייתה דלוקה וכל אפליקציה הייתה על המסך, להיום, אתמול, 7 או 30 ימים, עם גרף לפי יום. נשמר רק אצלך ב-Homebridge, ל-35 ימים.
- 🎬 **חיישן לכל אפליקציה** – "מזוהה" כשהאפליקציה פתוחה.
- ⏯️ **חיישני הפעלה והשהיה** (webOS חדש).
- 👀 **חיישן "צופים בטלוויזיה"** – רק כשיש תמונה על המסך (בלי שומר מסך ובלי מסך כבוי).
- 📺 **מתג לכל כניסת HDMI**, עם שמות משלכם.
- ⌨️ **רצפי כפתורים כמתגים**, למשל "ספורט 1" = BACK WAIT1 5 0.
- 🎮 **כפתורי שלט כמתגים** – בית, חזרה, אישור, הפעלה, השהיה, חצים, ערוץ הבא/הקודם ועוד.
- 💡 **תאורת המסך כעמעם.**
- 🌿 **מתג חיסכון באנרגיה**, ברמה שבוחרים.
- 🖼️ **תמונה ליד הודעה** – כתובת תמונה או קובץ (PNG/JPG, עד 512KB).
- ▾ ב"עוד שליטה" ההגדרות של כל פריט נפתחות עם "▾ הגדרות" מתחתיו.

כל המתגים והחיישנים החדשים **כבויים כברירת מחדל**, כל אחד בקבוצה נפרדת ב-Home.

## 2.11.1 (2026-12-29)

### What's new
- 📢 **A bigger WhatsApp channel banner** – the **Apple Home Israel WhatsApp channel** is now big at the very top of the settings screen and the guide, and every link has its network's own logo: WhatsApp, Facebook, Telegram, Instagram and TikTok. Nothing changes in how the plugin works.

### מה חדש
- 📢 **באנר גדול לערוץ הוואטסאפ** – **ערוץ הוואטסאפ של בית חכם – Apple Home Israel** מופיע עכשיו בגדול בראש מסך ההגדרות והמדריך, וליד כל קישור יש את הסמל של הרשת: וואטסאפ, פייסבוק, טלגרם, אינסטגרם וטיקטוק. בפעולת הפלאגין לא השתנה כלום.

## 2.11.0 (2026-12-29)

### What's new
- 👨‍👩‍👦 **App limits for kids** (off by default). For each app:
  - **Minutes per day**, for example YouTube for one hour. A message warns a few minutes before the time is up, and then the TV goes back to the home screen. Opening the app again the same day closes it again. The time starts over at midnight.
  - **Blocked hours**, for example no Netflix between 21:00 and 07:00.
  - One switch in Home turns all the limits on and off.
- 🌐 **More languages for the settings screen:** French, German, Arabic and Russian, next to English (default) and Hebrew. Choose from the language menu at the top.

### מה חדש
- 👨‍👩‍👦 **הגבלת אפליקציות לילדים** (כבוי כברירת מחדל). לכל אפליקציה:
  - **דקות ביום**, למשל יוטיוב לשעה. כמה דקות לפני שהזמן נגמר מופיעה הודעה, ואז הטלוויזיה חוזרת למסך הבית. אם פותחים שוב באותו יום, האפליקציה נסגרת שוב. הזמן מתחיל מחדש בחצות.
  - **שעות חסימה**, למשל בלי נטפליקס בין 21:00 ל-07:00.
  - מתג אחד ב-Home מפעיל ומבטל את כל ההגבלות.
- 🌐 **עוד שפות למסך ההגדרות:** צרפתית, גרמנית, ערבית ורוסית, לצד אנגלית (ברירת מחדל) ועברית. בוחרים מתפריט השפה למעלה.

## 2.10.0 (2026-12-29)

### What's new
New **"More controls"** section in the settings. Everything here is **off by default** and is turned on per TV. Each one shows in Home as its own group:
- 🔊 **Sound output switches:** TV speakers, HDMI ARC, optical, Bluetooth, headphones and more. Choose which outputs get a switch. The switch of the current output is on.
- 🔇 **Mute switch:** on = the TV is muted.
- 🖼️ **Picture mode switches:** standard, vivid, eco, cinema, sports, game, filmmaker, expert. Choose which modes get a switch.
- 🌑 **Screen off, sound on:** turns only the screen off, for music or radio, and back on.
- 📡 **Channel switches:** a switch per channel, with your own names. It types the number on the remote (works in any app, for example STING TV), or uses the TV's tuner. If the TV is off, it turns on first.
- 🖥️ **Screen saver sensor:** an occupancy sensor that shows when the screen saver is on, for automations.

### מה חדש
אזור חדש **"עוד שליטה"** במסך ההגדרות. הכל כאן **כבוי כברירת מחדל**, ומפעילים לכל טלוויזיה בנפרד. כל אחד מופיע ב-Home כקבוצה נפרדת:
- 🔊 **מתגי יציאת קול:** רמקולי הטלוויזיה, HDMI ARC, אופטי, בלוטוס, אוזניות ועוד. בוחרים לאילו יציאות יהיה מתג. המתג של היציאה הנוכחית דלוק.
- 🔇 **מתג השתקה:** דלוק = הטלוויזיה מושתקת.
- 🖼️ **מתגי מצב תמונה:** רגיל, חי, חסכוני, קולנוע, ספורט, משחק, במאי, מומחה. בוחרים לאילו מצבים יהיה מתג.
- 🌑 **מסך כבוי, קול פועל:** מכבה רק את המסך, לשמיעת מוזיקה או רדיו, ומחזיר אותו.
- 📡 **מתגי ערוצים:** מתג לכל ערוץ, עם שמות משלכם. הוא מקיש את המספר בשלט (עובד בכל אפליקציה, למשל סטינג), או משתמש בטיונר של הטלוויזיה. אם הטלוויזיה כבויה, היא נדלקת קודם.
- 🖥️ **חיישן שומר מסך:** חיישן נוכחות שמראה מתי שומר המסך מופיע, בשביל אוטומציות.

## 2.9.7 (2026-12-29)

### What's new
- 🏅 **Certified by Homebridge!** LG TV Controls is now an official Certified by Homebridge plugin.
- 🎨 **New plugin icon:** an original TV-and-play icon, for the Homebridge UI and the top of the README. No change in how the plugin works.

### מה חדש
- 🏅 **מאושר רשמית על ידי Homebridge!** LG TV Controls הוא עכשיו פלאגין עם אישור רשמי, "Certified by Homebridge".
- 🎨 **אייקון חדש לפלאגין:** אייקון מקורי של טלוויזיה עם סימן הפעלה, ל-Homebridge UI ולראש ה-README. אין שינוי באופן שבו הפלאגין עובד.

## 2.9.6 (2026-12-29)

### What's new
- 📶 **A short Wi-Fi problem no longer shows the TV as off.** When only the connection to the TV is lost, the plugin waits 15 seconds before showing it as off. If the TV is back by then, Home never sees it go off and on, so automations like "when the TV turns off" don't run while someone is watching. When the TV really turns off (it says so, or the plugin turns it off), Home shows it right away as before. The wait can be changed in the settings (`lostGraceSeconds`).

### מה חדש
- 📶 **בעיית Wi-Fi קצרה כבר לא מציגה את הטלוויזיה ככבויה.** כשרק החיבור לטלוויזיה נופל, הפלאגין מחכה 15 שניות לפני שהוא מציג אותה ככבויה. אם הטלוויזיה חוזרת בזמן הזה, Home בכלל לא רואה כיבוי והדלקה, ואוטומציות כמו "כשהטלוויזיה נכבית" לא רצות באמצע צפייה. כשהטלוויזיה נכבית באמת (היא מדווחת על כך, או שהפלאגין מכבה אותה), Home מראה את זה מיד, כמו קודם. אפשר לשנות את זמן ההמתנה בהגדרות (`lostGraceSeconds`).

## 2.9.5 (2026-12-29)

### What's new
- 🛠️ **A short network problem is no longer taken as turning the TV off and on.** Before, when the connection dropped for a few seconds while you were watching, the plugin could open the start app, set the start volume and cancel a running sleep timer when it reconnected. Now only a real power-off counts.
- 💡 **IP address tips in the settings:** a warning when the IP address of a TV is changed (the TV accessory is created again in Home), and a tip to give each TV a fixed IP address in the router.

### מה חדש
- 🛠️ **בעיית רשת קצרה כבר לא נחשבת לכיבוי והדלקה של הטלוויזיה.** עד עכשיו, כשהחיבור נפל לכמה שניות בזמן צפייה, הפלאגין היה יכול בחיבור מחדש לפתוח את אפליקציית ההפעלה, לקבוע את עוצמת הקול של ההדלקה ולבטל טיימר שינה פעיל. עכשיו רק כיבוי אמיתי נחשב.
- 💡 **טיפים לכתובת IP בהגדרות:** אזהרה כשמשנים את כתובת ה-IP של טלוויזיה (אביזר הטלוויזיה נוצר מחדש ב-Home), והמלצה לקבוע לכל טלוויזיה כתובת IP קבועה בראוטר.

## 2.9.4 (2026-12-29)

### What's new
- 📡 **The plugin notices when a TV disappears.** It checks the connection to each TV every 30 seconds. If a TV is unplugged or drops off the network, Home shows it as off within about 40 seconds, and the plugin keeps trying to reconnect, so "turn on" works again as soon as the TV is back.
- 🚫 **"No Response" for a TV that is skipped.** When a TV's address is wrong or empty, its accessories stay in Home (as in 2.9.3) and now show "No Response" until the address is fixed, instead of showing old values.
- 🔁 **Correcting a MAC address keeps the app switches.** The app switches, volume, messages and timers stay with their rooms and automations as long as the IP address stays the same. The settings screen warns that the TV accessory itself is created again when its MAC changes.

### מה חדש
- 📡 **הפלאגין מזהה כשטלוויזיה נעלמת.** הוא בודק את החיבור לכל טלוויזיה כל 30 שניות. אם טלוויזיה נותקה מהחשמל או מהרשת, Home מראה אותה ככבויה תוך כ-40 שניות, והפלאגין ממשיך לנסות להתחבר, כך ש"הדלקה" עובדת שוב ברגע שהטלוויזיה חוזרת.
- 🚫 **"אין תגובה" לטלוויזיה שדילגו עליה.** כשהכתובת של טלוויזיה שגויה או ריקה, האביזרים שלה נשארים ב-Home (כמו ב-2.9.3), ועכשיו מראים "אין תגובה" עד שמתקנים את הכתובת, במקום ערכים ישנים.
- 🔁 **תיקון כתובת MAC שומר את מתגי האפליקציות.** מתגי האפליקציות, עוצמת הקול, ההודעות והטיימרים נשארים עם החדרים והאוטומציות, כל עוד כתובת ה-IP לא משתנה. מסך ההגדרות מזהיר שאביזר הטלוויזיה עצמו נוצר מחדש כשמשנים את ה-MAC שלו.

## 2.9.3 (2026-12-29)

### What's new
- 🛡️ **A typing mistake in a TV address no longer removes anything from Home.** When a TV is skipped because its address is wrong or empty, its app switches, volume, messages and timers stay in Home, with their rooms and automations. Fix the address and restart, and everything works again.
- 🧮 **Safer HomeKit limit:** the plugin now counts the one service that HAP-NodeJS adds by itself, so the TV accessory always stays within HomeKit's 100 services.

### מה חדש
- 🛡️ **טעות הקלדה בכתובת של טלוויזיה כבר לא מוחקת כלום מ-Home.** כשמדלגים על טלוויזיה כי הכתובת שלה שגויה או ריקה, מתגי האפליקציות, עוצמת הקול, ההודעות והטיימרים שלה נשארים ב-Home, עם החדרים והאוטומציות. מתקנים את הכתובת, מפעילים מחדש, והכל עובד שוב.
- 🧮 **מגבלת HomeKit בטוחה יותר:** הפלאגין סופר עכשיו גם את השירות ש-HAP-NodeJS מוסיף בעצמו, כך שאביזר הטלוויזיה תמיד נשאר בתוך מגבלת 100 השירותים של HomeKit.

## 2.9.2 (2026-12-29)

### What's new
- 🛡️ **A wrong TV address no longer stops Homebridge.** A TV with an invalid IP address is skipped, and the log says which address to fix.
- 🧮 **"Max inputs" now goes up to 95.** HomeKit allows 100 services on one accessory. If the inputs, volume and messages inside the TV accessory would go over that, the plugin lowers the number by itself and writes a warning in the log instead of stopping Homebridge.

### מה חדש
- 🛡️ **כתובת טלוויזיה שגויה כבר לא עוצרת את Homebridge.** טלוויזיה עם כתובת IP לא תקינה מדולגת, והלוג אומר איזו כתובת לתקן.
- 🧮 **"מספר מקורות מרבי" עכשיו עד 95.** HomeKit מאפשר עד 100 שירותים באביזר אחד. אם המקורות, עוצמת הקול וההודעות בתוך אביזר הטלוויזיה היו עוברים את המספר הזה, הפלאגין מוריד את המספר לבד וכותב אזהרה בלוג, במקום לעצור את Homebridge.

## 2.9.1 (2026-12-12)

### What's new
- 🛠️ **Fix: the "On-screen messages" switch turned itself off.** Turning it on before typing a message, then saving, left it off the next time the settings opened, so it looked like it could not be turned on. Now the switch stays on, the message list opens with an empty line ready to type in, and a note explains that the switches appear in Home after you type at least one message and save.

### מה חדש
- 🛠️ **תיקון: המתג "הודעות על המסך" כבה לבד.** כשהדליקו אותו ושמרו לפני שכתבו הודעה, בפתיחה הבאה של ההגדרות הוא היה כבוי, ונראה שאי אפשר להדליק אותו. עכשיו המתג נשאר דלוק, רשימת ההודעות נפתחת עם שורה ריקה מוכנה להקלדה, והערה מסבירה שהמתגים מופיעים ב-Home אחרי שכותבים לפחות הודעה אחת ושומרים.

## 2.9.0 (2026-12-12)

### What's new
- 🧩 **Ready button templates:** under "Remote buttons after turning on" there are now ready templates: Back (BACK), Channel 11, 12, 13, 14, OK and a 1-second wait. Tap a template to add it at the end, and combine several one after another (for example Back, then Channel 12).
- ⭐ **Your own templates:** give a name and buttons and tap "Save as template". Your templates appear next to the ready ones on every TV, and ✕ removes one.
- ⏸️ **Pauses between buttons:** WAIT2 waits 2 seconds before the next button, for example `BACK WAIT2 1 2`.
- 🔈 **Volume at power on:** choose the volume the TV turns on with. Off = as it was when the TV was turned off (as before).

### מה חדש
- 🧩 **תבניות כפתורים מוכנות:** תחת "לחיצות שלט אחרי הדלקה" יש עכשיו תבניות מוכנות: חזרה (BACK), ערוץ 11, 12, 13, 14, אישור (OK) והמתנה של שנייה. לחיצה על תבנית מוסיפה אותה לסוף, ואפשר לשלב כמה אחת אחרי השנייה (למשל חזרה ואז ערוץ 12).
- ⭐ **תבניות משלך:** כותבים שם וכפתורים ולוחצים "שמור כתבנית". התבניות שלך מופיעות ליד המוכנות בכל הטלוויזיות, ו-✕ מוחק תבנית.
- ⏸️ **המתנה בין כפתורים:** WAIT2 מחכה 2 שניות לפני הכפתור הבא, למשל `BACK WAIT2 1 2`.
- 🔈 **עוצמת קול בהדלקה:** בוחרים באיזו עוצמה הטלוויזיה נדלקת. כבוי = כמו שהייתה כשכיבו את הטלוויזיה (כמו קודם).

## 2.8.0 (2026-12-12)

### What's new
- ⌨️ **Remote buttons after turning on:** choose remote buttons the plugin presses a few seconds after the TV turns on. For example BACK, so an app that opens on its main menu (like Sting TV) goes straight to live TV, or a channel number such as "1 2". You can limit it to one app ("only when this app is open") and set how many seconds to wait, so the app has time to load. It happens once each time the TV turns on.

### מה חדש
- ⌨️ **לחיצות שלט אחרי הדלקה:** בוחרים כפתורים בשלט שהפלאגין לוחץ עליהם כמה שניות אחרי שהטלוויזיה נדלקת. למשל BACK, כדי שאפליקציה שנפתחת בתפריט הראשי (כמו סטינג TV) תעבור ישר לשידור החי, או מספר ערוץ כמו "1 2". אפשר להגביל לאפליקציה אחת ("רק כשהאפליקציה הזו פתוחה") ולקבוע כמה שניות לחכות, כדי שלאפליקציה יהיה זמן לעלות. זה קורה פעם אחת בכל הדלקה.

## 2.7.2 (2026-12-12)

### What's new
- 🗂️ **Shorter settings screen:** the list of on-screen messages and the list of app switches are now folded by default. Tap "Show all messages" or "N apps selected · show" to open them, and tap again to fold them. Adding a message opens the list by itself.

### מה חדש
- 🗂️ **מסך הגדרות קצר יותר:** רשימת ההודעות על המסך ורשימת מתגי האפליקציות מוסתרות עכשיו כברירת מחדל. לוחצים על "הצג את כל ההודעות" או על "N אפליקציות נבחרו · הצג" כדי לפתוח, ושוב כדי להסתיר. הוספת הודעה פותחת את הרשימה לבד.

## 2.7.1 (2026-12-12)

### What's new
- 🛠️ **Fix: the TV no longer flickers on and off in Home while it turns off.** While shutting down, webOS sends in-between power steps (and may briefly say "Active"). The plugin used to show some of them as "on", so the TV jumped off → on → off in Home and set off "TV turned on/off" automations again and again. Now only clear power states count, and a short "on" right after turning off is ignored for 8 seconds (option "offSettleSeconds"). Turning the TV on from Home is shown right away.

> 📢 Want new plugins and updates first? [Follow the WhatsApp channel](https://whatsapp.com/channel/0029VaLzt1m77qVO7DFHaY2M) · [WhatsApp community](https://chat.whatsapp.com/CeHGsakbDbu6c12ygPSpp5)

### מה חדש
- 🛠️ **תיקון: הטלוויזיה כבר לא מהבהבת בין דלוקה לכבויה ב-Home בזמן שהיא נכבית.** בזמן הכיבוי webOS שולחת שלבי ביניים (ולפעמים לרגע "פעילה"). הפלאגין הציג חלק מהם כ"דלוקה", אז ב-Home הטלוויזיה קפצה כבויה ← דלוקה ← כבויה, והפעילה שוב ושוב אוטומציות של "טלוויזיה נדלקה/נכבתה". עכשיו רק מצבי חשמל ברורים נחשבים, ו"דלוקה" קצר מיד אחרי כיבוי לא נספר במשך 8 שניות (הגדרה "offSettleSeconds"). הדלקה מ-Home מוצגת מיד.

> 📢 רוצים פלאגינים ועדכונים לפני כולם? [עקבו אחרי ערוץ הוואטסאפ](https://whatsapp.com/channel/0029VaLzt1m77qVO7DFHaY2M) · [קהילת הוואטסאפ](https://chat.whatsapp.com/CeHGsakbDbu6c12ygPSpp5)

## 2.7.0 (2026-12-12)

### What's new
- 🚀 **Start with an app:** choose, per TV, an app the TV opens every time it turns on (for example Netflix or YouTube). Off = the home screen, as before. When you open a different app from Home (an app switch or an input), that app wins.
- 📢 **Stay updated from the settings screen:** the top of the settings screen now has quick links to the WhatsApp channel "בית חכם - Apple Home Israel", the WhatsApp community, the Facebook group and page, and Telegram.

> 📢 Want new plugins and updates first? [Follow the WhatsApp channel](https://whatsapp.com/channel/0029VaLzt1m77qVO7DFHaY2M) · [WhatsApp community](https://chat.whatsapp.com/CeHGsakbDbu6c12ygPSpp5)

### מה חדש
- 🚀 **אפליקציה בהדלקה:** בוחרים לכל טלוויזיה אפליקציה שהיא תפתח בכל פעם שהיא נדלקת (למשל נטפליקס או יוטיוב). כבוי = מסך הבית, כמו קודם. כשפותחים אפליקציה אחרת מ-Home (מתג אפליקציה או מקור), היא זו שנפתחת.
- 📢 **להישאר מעודכנים ממסך ההגדרות:** בראש מסך ההגדרות יש עכשיו קישורים מהירים לערוץ הוואטסאפ "בית חכם - Apple Home Israel", לקהילת הוואטסאפ, לקבוצה ולעמוד בפייסבוק ולטלגרם.

> 📢 רוצים פלאגינים ועדכונים לפני כולם? [עקבו אחרי ערוץ הוואטסאפ](https://whatsapp.com/channel/0029VaLzt1m77qVO7DFHaY2M) · [קהילת הוואטסאפ](https://chat.whatsapp.com/CeHGsakbDbu6c12ygPSpp5)

## 2.6.4 (2026-12-11)

### What's new
- 🛡️ **Ready for "Verified by Homebridge"** – the plugin now meets the automatic checks of the Homebridge verification program (required settings are declared the new way, and the plugin is marked as an Apple Home (HAP) plugin). Nothing changes in your settings or in how the plugin works.

### מה חדש
- 🛡️ **מוכן ל‑"Verified by Homebridge"** – הפלאגין עומד עכשיו בבדיקות האוטומטיות של תוכנית האימות של Homebridge (שדות החובה בהגדרות מוגדרים בדרך החדשה, והפלאגין מסומן כפלאגין של Apple Home ‏(HAP)). בהגדרות שלך ובפעולת הפלאגין לא השתנה כלום.

## 2.6.3 (2026-12-11)

### What's new
- 📢 **A new look for the community links** – a fresh banner at the top of the settings screen and in the guide, led by the **Apple Home Israel WhatsApp channel** (new plugins and updates are posted there first), plus the WhatsApp community, the Facebook group and page, and Telegram. Nothing changes in how the plugin works.

### מה חדש
- 📢 **עיצוב חדש לקישורי הקהילה** – באנר חדש בראש מסך ההגדרות ובמדריך, ובמרכזו **ערוץ הוואטסאפ של בית חכם – Apple Home Israel** (פלאגינים חדשים ועדכונים מתפרסמים שם קודם), ולצידו הקהילה בוואטסאפ, הקבוצה והדף בפייסבוק והטלגרם. בפעולת הפלאגין לא השתנה כלום.

## 2.6.2 (2026-12-11)

### What's new
- 📰 **What's new, right in the settings screen** – after every update, the settings screen shows a "What's new" box with the latest changes in English and Hebrew. The release notes in Homebridge UI now also carry the links to the Apple Home Israel WhatsApp community and channel. Nothing changes in how the plugin works.

### מה חדש
- 📰 **מה חדש – ישר במסך ההגדרות** – אחרי כל עדכון מופיעה במסך ההגדרות תיבת "מה חדש" עם השינויים האחרונים, באנגלית ובעברית. גם הערות העדכון ב‑Homebridge UI כוללות עכשיו את הקישורים לקהילה ולערוץ של בית חכם – Apple Home Israel בוואטסאפ. בפעולת הפלאגין לא השתנה כלום.

## 2.6.1 (2026-12-11)

### What's new
- 💬 **Join the Apple Home Israel community on WhatsApp** – links to the WhatsApp community and channel now appear at the top of the settings screen and in the guide. Get help with setup, ask questions and be the first to hear about new plugins and updates. Nothing changes in how the plugin works.

### מה חדש
- 💬 **הצטרפו לקהילת בית חכם – Apple Home Israel בוואטסאפ** – קישורים לקהילה ולערוץ בוואטסאפ מופיעים עכשיו בראש מסך ההגדרות ובמדריך. מקבלים עזרה בהתקנה, שואלים שאלות ושומעים ראשונים על פלאגינים חדשים ועדכונים. בפעולת הפלאגין לא השתנה כלום.

## 2.6.0 (2026-12-08)

### What's new
- **Messages that stay on the screen longer:** a message can be marked ⏱ in the settings. It then shows as a webOS alert with an OK button and closes by itself after 20 seconds (option "longMessageSeconds"), instead of a toast that disappears after a few seconds. A TV that does not allow alerts shows the message three times in a row instead.
- **A switch name of its own for a message:** a message can have a different switch name in Home than the text on the screen, e.g. the screen shows "🚨 אזהרת אבטחה: מישהו סורק את הרשת" and the switch is "LG אבטחה מישהו סורק את הרשת".
- **Fix: removing a message no longer moves the other message switches.** Before, removing a message from the middle of the list shifted the switches after it, so an automation could show a different message. Now the removed message keeps its place and the other switches stay exactly as they were.

### מה חדש
- **הודעות שנשארות על המסך יותר זמן:** אפשר לסמן הודעה ב-⏱ במסך ההגדרות. היא מופיעה כחלון התראה של webOS עם כפתור אישור, ונסגרת לבד אחרי 20 שניות (הגדרה "longMessageSeconds"), במקום הודעה קטנה שנעלמת אחרי כמה שניות. בטלוויזיה שלא מאפשרת חלון התראה, ההודעה מוצגת שלוש פעמים ברצף.
- **שם מתג משלה להודעה:** להודעה יכול להיות שם מתג ב-Home ששונה מהטקסט על המסך. למשל, על המסך מופיע "🚨 אזהרת אבטחה: מישהו סורק את הרשת", והמתג נקרא "LG אבטחה מישהו סורק את הרשת".
- **תיקון: מחיקת הודעה כבר לא מזיזה את שאר מתגי ההודעות.** קודם, מחיקת הודעה מאמצע הרשימה הזיזה את המתגים שאחריה, ואוטומציה יכלה להציג הודעה אחרת. עכשיו ההודעה שנמחקה שומרת על המקום שלה, ושאר המתגים נשארים בדיוק כמו שהיו.

## 2.5.1 (2026-12-06)

### What's new
- Fix: when messages were in both places (inside the TV and in their own group), the settings screen showed "Inside the TV accessory" as off but did not show the "Keep a copy inside the TV" switch. It now shows it, so you can see why the messages still appear inside the TV, and turn the copy off when you are ready.

### מה חדש
- תיקון: כשההודעות היו בשני המקומות (בתוך הטלוויזיה ובקבוצה נפרדת), מסך ההגדרות הראה "בתוך אביזר הטלוויזיה" כבוי, אבל לא הציג את המתג "להשאיר גם בתוך הטלוויזיה". עכשיו הוא מוצג, כך שרואים למה ההודעות עדיין בתוך הטלוויזיה, ואפשר לכבות את ההעתק כשמוכנים.

## 2.5.0 (2026-12-05)

### What's new
- **A word before message switch names:** like the app switches, message switches can start with a word, e.g. "LGTV דלת הכניסה נפתחה", so they are easy to find in Home. The TV still shows only the message itself.
- **A switch and a field, side by side:** for both app switches and message switches, "Add a word before every switch name" is now a switch, with the word right next to it. Turning it off also removes the word from the app switch names.

### מה חדש
- **מילה בתחילת שם מתגי ההודעות:** כמו במתגי האפליקציות, מתגי ההודעות יכולים להתחיל במילה, למשל "LGTV דלת הכניסה נפתחה", כדי שיהיה קל למצוא אותם ב-Home. על הטלוויזיה מופיעה רק ההודעה עצמה.
- **מתג ושדה זה לצד זה:** גם במתגי האפליקציות וגם במתגי ההודעות, "להוסיף מילה בתחילת שם כל מתג" הוא עכשיו מתג, והמילה בשדה לידו. כיבוי המתג מוריד את המילה גם משמות מתגי האפליקציות.

## 2.4.0 (2026-12-05)

### What's new
- **Two names per TV:** "Name in the plugin" (only in the settings screen and the log, e.g. "Parents bedroom") and "Name in Apple Home". Now you can tell apart TVs that all have the same name in Home.
- **Sleep timer:** one switch per duration (default 30, 60, 90 minutes). A message shows on the TV when it starts and one minute before the end, then the TV turns off. Survives a Homebridge restart.
- **Bedtime:** set hours and nights when a TV turns off, even if someone turns it on again. A message shows first, with a warning a few minutes before. A "Bedtime" switch in Home turns the limit on and off (for a special evening).
- Both are their own accessories in the bridge, so the TV accessory and existing automations are not touched.

### מה חדש
- **שני שמות לכל טלוויזיה:** "שם בפלאגין" (רק במסך ההגדרות ובלוג, למשל "חדר הורים") ו"שם ב-Apple Home". עכשיו אפשר להבדיל בין טלוויזיות שלכולן אותו שם ב-Home.
- **טיימר שינה:** מתג לכל משך זמן (ברירת מחדל 30, 60, 90 דקות). הודעה על המסך כשהטיימר מתחיל ודקה לפני הסוף, ואז הטלוויזיה נכבית. ממשיך גם אחרי הפעלה מחדש של Homebridge.
- **הגבלת זמן:** שעות ולילות שבהם הטלוויזיה נכבית, גם אם מדליקים אותה שוב. קודם מופיעה הודעה, ואזהרה כמה דקות לפני. מתג "הגבלת זמן" ב-Home מפעיל ומבטל (לערב מיוחד).
- שניהם אביזרים נפרדים בגשר, כך שאביזר הטלוויזיה והאוטומציות הקיימות לא משתנים.

## 2.3.0 (2026-12-05)

### What's new
- **Move on-screen messages into the bridge safely:** when you switch messages from "inside the TV" to their own group, they stay in both places for now ("Keep a copy inside the TV"). Move your automations to the new switches, then turn the copy off. Nothing breaks in between.
- New option for messages: "Both, while moving".

### מה חדש
- **העברת ההודעות לתוך הגשר בלי לשבור כלום:** כשמעבירים את ההודעות מ"בתוך הטלוויזיה" לקבוצה נפרדת, הן נשארות זמנית בשני המקומות ("להשאיר גם בתוך הטלוויזיה"). מעבירים את האוטומציות למתגים החדשים, ואז מכבים את ההעתק. בינתיים שום דבר לא נשבר.
- אפשרות חדשה להודעות: "בשני המקומות, בזמן מעבר".

## 2.2.0 (2026-12-05)

### What's new
- The settings screen opens in **English** by default. A button at the top switches it to **Hebrew** (and back), and the choice is remembered.
- Release notes and this changelog now list English first, then Hebrew.
- The README guide is now English first, then Hebrew.

### מה חדש
- מסך ההגדרות נפתח ב**אנגלית** כברירת מחדל. כפתור למעלה מחליף ל**עברית** (ובחזרה), והבחירה נשמרת.
- "מה חדש" בכל עדכון כתוב עכשיו קודם באנגלית ואחר כך בעברית.
- המדריך ב-README כתוב עכשיו קודם באנגלית ואחר כך בעברית.

## 2.1.1 (2026-12-05)

### What's new
- Fix: a red error (EPIPE) in the log when the plugin settings screen closed. It did not affect the TVs.

### מה חדש
- תיקון: שגיאה אדומה (EPIPE) בלוג כשנסגר מסך ההגדרות של הפלאגין. השגיאה לא השפיעה על הטלוויזיות.

## 2.1.0 (2026-12-05)

### What's new
- **New, clean settings screen:** each TV gets its own card, and you pick what you want with switches: TV accessory, volume, on-screen messages and app switches.
- **"Inside the TV accessory" or its own group:** one switch for volume and for messages.
- **Rename with a switch:** turn on "Rename" and a name field appears.
- **Automatic TV discovery:** "Find TVs" finds LG TVs on your network, with IP and MAC.
- **App switches without typing App IDs:** every app the TV already reported is listed; just tick the ones you want as switches.
- A warning when you change something existing automations use.

### מה חדש
- **מסך הגדרות חדש ונקי:** כל טלוויזיה בכרטיס משלה, ומסמנים במתג מה רוצים: אביזר טלוויזיה, עוצמת הקול, הודעות על המסך ומתגי אפליקציות.
- **"בתוך אביזר הטלוויזיה" או קבוצה נפרדת:** מתג אחד לעוצמת הקול ולהודעות.
- **שינוי שם במתג:** מסמנים "שינוי שם" ומופיע שדה לשם.
- **חיפוש טלוויזיות אוטומטי:** כפתור "חיפוש טלוויזיות" מוצא טלוויזיות LG ברשת, כולל כתובת IP ו-MAC.
- **מתגי אפליקציות בלי להקליד App ID:** כל האפליקציות שהטלוויזיה כבר הכירה מופיעות ברשימה, ומסמנים רק את מה שרוצים כמתג.
- אזהרה כשמשנים משהו שאוטומציות קיימות משתמשות בו.

## 2.0.0 (2026-12-05)

### What's new
- **TV accessory:** power, the iPhone remote and input selection.
- **Self-learning inputs:** every app and input installed on the TV shows up as an input, and new apps are added automatically.
- **"עוצמת הקול" volume dimmer:** brightness is the volume, off is mute. Inside the TV or as its own accessory.
- **On-screen messages:** one switch per message. Inside the TV or as their own group.
- **Full move from homebridge-webos-tv without rebuilding automations:** same HomeKit identity, same services and same input numbers. One migration command moves all TVs.
- App switches stay exactly as they were. The group name now has its own option ("App switches group name").

### מה חדש
- **אביזר טלוויזיה:** הדלקה וכיבוי, שלט ב-iPhone ובחירת מקור.
- **מקורות שנלמדים לבד:** כל האפליקציות והכניסות שמותקנות בטלוויזיה מופיעות כמקורות, ואפליקציה חדשה נוספת אוטומטית.
- **עמעם "עוצמת הקול":** בהירות היא הווליום, כיבוי הוא השתקה. בתוך הטלוויזיה או כאביזר נפרד.
- **הודעות על מסך הטלוויזיה:** מתג לכל הודעה. בתוך הטלוויזיה או כקבוצה נפרדת.
- **מעבר מלא מ-homebridge-webos-tv בלי לבנות אוטומציות מחדש:** אותה זהות HomeKit, אותם שירותים ואותם מספרי מקורות. פקודת מעבר אחת מעבירה את כל הטלוויזיות.
- מתגי האפליקציות נשארים בדיוק כמו שהיו. לשם הקבוצה יש עכשיו הגדרה משלה ("שם קבוצת מתגי האפליקציות").

## 1.1.1 (2026-12-05)

### What's new
- Everything in 1.1.0 (own copy of the pairing key in the Homebridge backup, and text before every switch name).
- Updates are now published automatically from GitHub (trusted publishing).

### מה חדש
- כל מה שב-1.1.0 (עותק של מפתח החיבור בגיבוי של Homebridge, וטקסט לפני שם כל מתג).
- עדכונים מתפרסמים מעכשיו אוטומטית מ-GitHub (Trusted Publishing).

## 1.1.0 (2026-12-05)

### What's new
- The plugin keeps its own copy of the TV pairing key inside the Homebridge folder, so it is included in Homebridge backups and keeps working even if homebridge-webos-tv is removed.
- New option: **Text before every switch name**, for example LGTV gives "LGTV Netflix". Names that already start with it are left as they are.

### מה חדש
- הפלאגין שומר עותק משלו של מפתח החיבור לטלוויזיה, בתוך תיקיית Homebridge. ככה המפתח נכלל בגיבוי של Homebridge, והפלאגין ממשיך לעבוד גם אם מסירים את homebridge-webos-tv.
- הגדרה חדשה: **טקסט לפני שם כל מתג**. למשל LGTV יוצר "LGTV Netflix". שם שכבר מתחיל בטקסט הזה לא משתנה.

## 1.0.0 (2026-12-05)

### What's new
- First release: one switch per app on an LG TV, as a regular, stable switch group in Apple Home.
- Turning a switch on opens the app, and turns the TV on first if it is off.
- The switch of the app on screen is on, and all others are off.
- The pairing key of homebridge-webos-tv is reused automatically, so the TV does not ask to pair again.
- Names with invalid symbols such as "+" are fixed automatically ("Disney+" becomes "Disney Plus").

### מה חדש
- גרסה ראשונה: מתג לכל אפליקציה בטלוויזיית LG, כקבוצת מתגים רגילה ויציבה ב-Apple Home.
- הדלקת מתג פותחת את האפליקציה, ומדליקה קודם את הטלוויזיה אם היא כבויה.
- המתג של האפליקציה שפתוחה עכשיו דלוק, וכל השאר כבויים.
- המפתח של homebridge-webos-tv משמש אוטומטית, כך שהטלוויזיה לא מבקשת אישור חיבור מחדש.
- שמות עם סימנים לא חוקיים, כמו "+", מתוקנים אוטומטית (למשל "Disney+" הופך ל-"Disney Plus").
