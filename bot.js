// const TelegramBot = require('node-telegram-bot-api');
// const { Client } = require('pg');
// const fs = require('fs');
// const path = require('path');
// const PDFDocument = require('pdfkit');
// require('dotenv').config();

// // ----------------- НАСТРОЙКИ -----------------
// const CARD_NUMBER = "9860 3501 4889 2556"; // <- ваша карта
// const ADMIN_ID = Number(process.env.ADMIN_ID); // или parseInt(process.env.ADMIN_ID, 10)
// const BOT_TOKEN = process.env.BOT_TOKEN;

// // ----------------- БД -----------------
// const dbClient = new Client({
//   host: process.env.PGHOST || "localhost",
//   port: process.env.PGPORT || 5432,
//   user: process.env.PGUSER || "postgres",
//   password: process.env.PGPASSWORD || "пароль_от_Postgres",
//   database: process.env.PGDATABASE || "quizbot",
//   ssl: false
// });

// async function ensureSchema() {
//   await dbClient.connect();
//   console.log("PostgreSQL connected");

//   await dbClient.query(`
//     CREATE TABLE IF NOT EXISTS users (
//       chat_id BIGINT PRIMARY KEY,
//       first_name TEXT,
//       last_name TEXT,
//       username TEXT,
//       topics TEXT[]
//     );
//   `);

//   await dbClient.query(`
//     CREATE TABLE IF NOT EXISTS payments (
//       id SERIAL PRIMARY KEY,
//       chat_id BIGINT NOT NULL,
//       payment_identifier BIGINT NOT NULL,
//       amount INTEGER NOT NULL,
//       topics TEXT[] NOT NULL,
//       status TEXT NOT NULL, -- pending/approved/declined
//       admin_id BIGINT,
//       created_at TIMESTAMP DEFAULT now(),
//       receipt_filename TEXT
//     );
//   `);

//   console.log("DB schema ensured");
// }

// ensureSchema().catch(err => {
//   console.error("DB init error:", err);
//   process.exit(1);
// });

// // ----------------- Бот -----------------
// const bot = new TelegramBot(BOT_TOKEN, { polling: true });
// console.log("Bot started");

// // ----------------- Тарифы -----------------
// const tariffs = {
//   1: { count: 1, price: 10000 },
//   2: { count: 2, price: 18000 },
//   3: { count: 3, price: 25000  }
// };

// // ----------------- Темы -----------------
// const allTopics = ["dasturlash", "hisoblash", "idtaminot"];
// const topicMap = {
//   '📘 Bosh dastur': 'dasturlash',
//   '📗 Hisoblash asos': 'hisoblash',
//   '📙 ID taminot': 'idtaminot'
// };

// // ----------------- Главное меню -----------------
// const menu = {
//   reply_markup: {
//     keyboard: [
//       ["📘 Bosh dastur", "📗 Hisoblash asos"],
//       ["📙 ID taminot"],
//       ["💳 To‘lov qilish"]
//     ],
//     resize_keyboard: true
//   }
// };

// // ----------------- User State -----------------
// const userStates = {};

// // ----------------- Добавление пользователя -----------------
// async function addUserIfNotExists(chat) {
//   const chatId = chat.id;
//   const firstName = chat.first_name || '';
//   const lastName = chat.last_name || '';
//   const username = chat.username || '';

//   const res = await dbClient.query("SELECT chat_id FROM users WHERE chat_id=$1", [chatId]);
//   if (!res.rows.length) {
//     await dbClient.query(
//       `INSERT INTO users (chat_id, first_name, last_name, username, topics)
//       VALUES ($1,$2,$3,$4,$5)`,
//       [chatId, firstName, lastName, username, []]
//     );
//     console.log(`User ${chatId} added to DB`);
//   }
// }

// // ----------------- Проверка доступа -----------------
// async function checkUserAccess(chatId, topic) {
//   let r = await dbClient.query("SELECT topics FROM users WHERE chat_id=$1", [chatId]);
//   if (!r.rows.length) return false;
//   return r.rows[0].topics.includes(topic);
// }

// // ----------------- Добавление тем -----------------
// async function addTopics(msg, topics) {
//   const chatId = msg.chat.id;
//   const firstName = msg.chat.first_name || '';
//   const lastName = msg.chat.last_name || '';
//   const username = msg.chat.username || '';

//   let r = await dbClient.query("SELECT topics FROM users WHERE chat_id=$1",[chatId]);
//   let current = r.rows.length ? r.rows[0].topics : [];
//   let newTopics = [...current, ...topics];
//   newTopics = [...new Set(newTopics)];

//   await dbClient.query(`
//     INSERT INTO users (chat_id, first_name, last_name, username, topics)
//     VALUES ($1, $2, $3, $4, $5)
//     ON CONFLICT (chat_id) DO UPDATE
//     SET first_name=$2, last_name=$3, username=$4, topics=$5
//   `, [chatId, firstName, lastName, username, newTopics]);

//   return newTopics;
// }

// // ----------------- HELPERS: PDF, CSV -----------------
// function genReceiptPDFBuffer({paymentId, chatId, amount, topics, createdAt}) {
//   return new Promise((resolve, reject) => {
//     const doc = new PDFDocument({ margin: 40 });
//     const buffers = [];
//     doc.on('data', buffers.push.bind(buffers));
//     doc.on('end', () => resolve(Buffer.concat(buffers)));

//     doc.fontSize(18).text('QABUL QILINDI - Kvitansiya', { align: 'center' });
//     doc.moveDown();
//     doc.fontSize(12);
//     doc.text(`Payment ID: ${paymentId}`);
//     doc.text(`User (chat_id): ${chatId}`);
//     doc.text(`Summa: ${amount} so'm`);
//     doc.text(`Temalar: ${topics.join(', ')}`);
//     doc.text(`Sana: ${createdAt.toISOString().replace('T',' ').replace('Z','')}`);
//     doc.moveDown();
//     doc.text('Rahmat! Sizning to‘lovingiz qabul qilindi va hisobga olindi.', {align:'left'});
//     doc.end();
//   });
// }

// async function savePdfToDiskAndGetPath(buffer, paymentId) {
//   const receiptsDir = path.join(__dirname, 'receipts');
//   if(!fs.existsSync(receiptsDir)) fs.mkdirSync(receiptsDir);
//   const filename = `receipt_${paymentId}_${Date.now()}.pdf`;
//   const filepath = path.join(receiptsDir, filename);
//   fs.writeFileSync(filepath, buffer);
//   return { filepath, filename };
// }

// function paymentsToCSV(rows) {
//   const header = ['id','chat_id','payment_identifier','amount','topics','status','admin_id','created_at','receipt_filename'];
//   const lines = [header.join(',')];
//   for(const r of rows){
//     const topics = '"' + (r.topics ? r.topics.join(';') : '') + '"';
//     const line = [
//       r.id,
//       r.chat_id,
//       r.payment_identifier,
//       r.amount,
//       topics,
//       r.status,
//       r.admin_id || '',
//       r.created_at ? r.created_at.toISOString() : '',
//       r.receipt_filename || ''
//     ].join(',');
//     lines.push(line);
//   }
//   return lines.join('\n');
// }

// // ----------------- START -----------------
// bot.onText(/\/start/, async msg => {
//   await addUserIfNotExists(msg.chat);
//   bot.sendMessage(msg.chat.id, "Mavzuni tanlang:", menu);
// });


// // ----------------- Admin panel command -----------------
// bot.onText(/\/admin/, async msg => {
//   if(msg.from.id !== ADMIN_ID) return;
//   const keyboard = {
//     reply_markup: {
//       inline_keyboard: [
//         [{ text: "📊 Statistik", callback_data: "admin_stats" }],
//         [{ text: "🧾 Recent payments", callback_data: "admin_recent" }],
//         [{ text: "📤 Export CSV", callback_data: "admin_export" }],
//         [{ text: "👥 Users", callback_data: "admin_users" }]
//       ]
//     }
//   };
//   bot.sendMessage(ADMIN_ID, "Admin panel:", keyboard);
// });

// /* ================= BROADCAST ================= */

// bot.on("message", async msg => {
//   if (msg.from.id !== ADMIN_ID) return;
//   if (!msg.text || !msg.text.startsWith("!")) return;

//   const text = msg.text.slice(1);
//   const users = await dbClient.query("SELECT chat_id FROM users");

//   let ok = 0, fail = 0;

//   for (const u of users.rows) {
//     try {
//       await bot.sendMessage(u.chat_id, `📢 *E'lon:*\n\n${text}`, { parse_mode: "Markdown" });
//       ok++;
//     } catch {
//       fail++;
//     }
//   }

//   bot.sendMessage(ADMIN_ID, `✅ Yuborildi: ${ok}\n❌ Xato: ${fail}`);
// });

// // ----------------- Сообщения -----------------
// bot.on("message", async msg => {
//   const chatId = msg.chat.id;
//   const text = msg.text;

//   // --- Меню оплаты ---
//   if(text === "💳 To‘lov qilish") {
//     userStates[chatId] = { step: "chooseTariff" };
//     const tariffButtons = [
//       [{text: "1 ta mavzu"}],
//       [{text: "2 ta mavzu"}],
//       [{text: "3 ta mavzu"}]
//     ];
//     bot.sendMessage(chatId, "📌 Tanlang: nechta mavzu olmoqchisiz?", {
//       reply_markup: { keyboard: tariffButtons, resize_keyboard: true }
//     });
//     return;
//   }

//   // --- Выбор тарифа ---
//   if(userStates[chatId]?.step === "chooseTariff") {
//     let selectedTariff = null;
//     if(text && text.includes("1 ta")) selectedTariff=1;
//     else if(text && text.includes("2 ta")) selectedTariff=2;
//     else if(text && text.includes("3 ta")) selectedTariff=3;
//     else return;

//     userStates[chatId].tariff = selectedTariff;
//     userStates[chatId].step = "chooseTopics";

//     let r = await dbClient.query("SELECT topics FROM users WHERE chat_id=$1",[chatId]);
//     let owned = r.rows.length ? r.rows[0].topics : [];
//     let available = allTopics.filter(t=>!owned.includes(t));

//     if(!available.length){
//       bot.sendMessage(chatId,"✅ Sizda barcha mavzular mavjud.");
//       delete userStates[chatId];
//       return;
//     }

//     const buttons = available.map(t=>[{text: "📚 "+t.charAt(0).toUpperCase()+t.slice(1)}]);
//     bot.sendMessage(chatId, `📌 Tanlang ${selectedTariff} ta mavzu:`, {
//       reply_markup: { keyboard: buttons, resize_keyboard: true }
//     });

//     userStates[chatId].availableTopics = available;
//     userStates[chatId].selectedTopics = [];
//     return;
//   }

//   // --- Выбор тем ---
//   if(userStates[chatId]?.step === "chooseTopics") {
//     if(!text) return;
//     let topic = text.replace("📚 ","").toLowerCase();
//     if(!userStates[chatId].availableTopics.includes(topic)) return;

//     userStates[chatId].selectedTopics.push(topic);

//     if(userStates[chatId].selectedTopics.length >= userStates[chatId].tariff){

//       const tariff = userStates[chatId].tariff;
//       const amount = tariffs[tariff].price;

//       userStates[chatId].step = "pay";

//       bot.sendMessage(chatId,
// `💳 Siz tanladingiz: *${userStates[chatId].selectedTopics.join(", ")}*

// 📌 To‘lovni quyidagi karta raqamiga amalga oshiring:

// 💳 *Karta:* ${CARD_NUMBER}
// 💰 *To‘lov summasi:* ${amount} so'm

// 📤 To‘lovni amalga oshirgandan so‘ng *chekni (skrinshot)* shu yerga yuboring.`,
//       { parse_mode: "Markdown" });

//       // создаём запись платежа в БД со статусом pending
//       const paymentIdentifier = Date.now();
//       await dbClient.query(
//         `INSERT INTO payments (chat_id, payment_identifier, amount, topics, status)
//          VALUES ($1,$2,$3,$4,$5)`,
//         [chatId, paymentIdentifier, amount, userStates[chatId].selectedTopics, 'pending']
//       );

//       // сохраняем идентификатор, чтобы сопоставлять фото-чек с записью
//       userStates[chatId].pendingPayment = { topics: userStates[chatId].selectedTopics, paymentId: paymentIdentifier, amount };

//       return;
//     } else {
//       let remaining = userStates[chatId].tariff - userStates[chatId].selectedTopics.length;
//       bot.sendMessage(chatId, `✅ Tanlandi: ${userStates[chatId].selectedTopics.join(", ")}\n📌 Qolgan: ${remaining} ta mavzu`);
//       return;
//     }
//   }

//   // --- Пользователь отправил чек (фото) ---
//   if(msg.photo && userStates[chatId]?.step==="pay" && userStates[chatId].pendingPayment) {
//     const topicsToAdd = userStates[chatId].pendingPayment.topics;
//     const paymentId = userStates[chatId].pendingPayment.paymentId;
//     const amount = userStates[chatId].pendingPayment.amount;

//     // Сохраняем фото как сообщение-идентификатор в БД (не обязательно, но добавим отметку)
//     await dbClient.query(
//       `UPDATE payments SET status=$1 WHERE payment_identifier=$2`,
//       ['pending', paymentId]
//     );

//     // Отправляем админу чек с кнопками "Одобрить" и "Отклонить"
//       bot.sendPhoto(
//       ADMIN_ID,
//       msg.photo[msg.photo.length - 1].file_id,
//       {
//         caption:
//     `🆕 *Yangi to‘lov!*

//     👤 User ID: ${chatId}
//     📚 Tanlangan mavzular: ${topicsToAdd.join(", ")}
//     💰 *Tanlangan summa:* ${amount} so'm
//     🆔 Payment ID: ${paymentId}

//     ⬇️ Qaror qabul qiling:`,
//         parse_mode: "Markdown",
//         reply_markup: {
//           inline_keyboard: [
//             [
//               { text: "✅ Одобрить", callback_data: `approve_${chatId}_${paymentId}` },
//               { text: "❌ Отклонить", callback_data: `decline_${chatId}_${paymentId}` }
//             ]
//           ]
//         }
//       }
//     );


//     bot.sendMessage(chatId, "📌 Chekingiz admin tomonga yuborildi. Tasdiqlangandan so‘ng sizga mavzu ochiladi.");
//     return;
//   }

//   // --- Выбор темы для квиза ---
//   const topic = topicMap[text];
//   if(!topic) return;

//   if(!(await checkUserAccess(chatId, topic))){
//     bot.sendMessage(chatId,"⛔ Sizda bu mavzuga kirish yo‘q.\n💳 To‘lov qilish tugmasini bosing.",menu);
//     return;
//   }

//   const file = `${topic}.json`;
//   if(!fs.existsSync(file)){
//     bot.sendMessage(chatId,"❌ Savollar topilmadi");
//     return;
//   }
//   const questions = JSON.parse(fs.readFileSync(file,"utf-8"));
//   startQuiz(chatId,questions);
// });

// // ----------------- Callback для кнопок (админ и панель) -----------------
// bot.on("callback_query", async query => {
//     const data = query.data;
//     const fromId = query.from.id;

//     // Админская панель
//     if(data === "admin_stats" && fromId === ADMIN_ID) {
//       // Соберём статистику
//       const totRes = await dbClient.query(`SELECT SUM(amount) as total, COUNT(*) as cnt FROM payments WHERE status='approved'`);
//       const total = totRes.rows[0].total || 0;
//       const cnt = totRes.rows[0].cnt || 0;

//       const byTariff = await dbClient.query(`
//         SELECT amount, COUNT(*) as cnt, SUM(amount)::bigint as sum
//         FROM payments WHERE status='approved' GROUP BY amount ORDER BY amount
//       `);

//       let text = `📊 Statistika:\nUmumiy daromad: *${total}* so'm\nTo‘lovlar soni: *${cnt}*\n\nTa'riflar bo‘yicha:\n`;
//       for(const r of byTariff.rows) {
//         text += `• ${r.amount} so'm — ${r.cnt} ta (sum: ${r.sum} so'm)\n`;
//       }

//       bot.sendMessage(ADMIN_ID, text, { parse_mode: 'Markdown' });
//       bot.answerCallbackQuery(query.id);
//       return;
//     }

//     if(data === "admin_recent" && fromId === ADMIN_ID) {
//       const res = await dbClient.query(`SELECT * FROM payments ORDER BY created_at DESC LIMIT 20`);
//       if(!res.rows.length) {
//         bot.sendMessage(ADMIN_ID, "Yo'q — to'lovlar topilmadi.");
//         bot.answerCallbackQuery(query.id);
//         return;
//       }
//       let text = "🧾 So'nggi to'lovlar:\n";
//       for(const r of res.rows) {
//         text += `ID:${r.id} user:${r.chat_id} amt:${r.amount} status:${r.status} date:${r.created_at.toISOString().replace('T',' ').slice(0,19)}\n`;
//       }
//       bot.sendMessage(ADMIN_ID, text);
//       bot.answerCallbackQuery(query.id);
//       return;
//     }

//     if(data === "admin_export" && fromId === ADMIN_ID) {
//       const res = await dbClient.query(`SELECT * FROM payments ORDER BY created_at DESC`);
//       const csv = paymentsToCSV(res.rows);
//       const tmpPath = path.join(__dirname, `payments_export_${Date.now()}.csv`);
//       fs.writeFileSync(tmpPath, csv);
//       bot.sendDocument(ADMIN_ID, tmpPath).then(()=>fs.unlinkSync(tmpPath)).catch(()=>{});
//       bot.answerCallbackQuery(query.id, { text: "CSV tayyorlandi" });
//       return;
//     }

//     if(data === "admin_users" && fromId === ADMIN_ID) {
//       const res = await dbClient.query(`SELECT chat_id, first_name, username, topics FROM users ORDER BY chat_id LIMIT 200`);
//       if(!res.rows.length) {
//         bot.sendMessage(ADMIN_ID, "Foydalanuvchilar topilmadi.");
//         bot.answerCallbackQuery(query.id);
//         return;
//       }
//       let text = "👥 Foydalanuvchilar (birinchi 200):\n";
//       for(const r of res.rows) {
//         text += `${r.chat_id} — ${r.first_name || ''} (@${r.username || '-'}) — topics: ${ (r.topics||[]).join(',') }\n`;
//       }
//       bot.sendMessage(ADMIN_ID, text);
//       bot.answerCallbackQuery(query.id);
//       return;
//     }

//     // --- Одобрение/Отклонение платежа (от кнопок в сообщении админа) ---
//     if(data && (data.startsWith("approve_") || data.startsWith("decline_"))) {
//       const [action, chatIdStr, paymentIdStr] = data.split("_");
//       const chatId = parseInt(chatIdStr);
//       const paymentIdentifier = parseInt(paymentIdStr);

//       // Найдём запись в БД
//       const res = await dbClient.query(`SELECT * FROM payments WHERE payment_identifier=$1`, [paymentIdentifier]);
//       if(!res.rows.length) {
//         bot.answerCallbackQuery(query.id, { text: "❌ Платеж не найден в БД" });
//         return;
//       }
//       const paymentRow = res.rows[0];

//       // Найдём userState чтобы сверить (необязательно)
//       const userState = userStates[chatId];

//       if(action === "approve") {
//         // добавляем темы пользователю
//         const topicsToAdd = paymentRow.topics;
//         await addTopics({chat: {id: chatId}}, topicsToAdd);

//         // обновляем оплату в БД
//         const upd = await dbClient.query(
//           `UPDATE payments SET status=$1, admin_id=$2 WHERE payment_identifier=$3 RETURNING id, created_at`,
//           ['approved', fromId, paymentIdentifier]
//         );

//         const saved = (await dbClient.query(`SELECT * FROM payments WHERE payment_identifier=$1`, [paymentIdentifier])).rows[0];

//         // генерируем pdf квитанцию
//         const createdAt = saved.created_at || new Date();
//         const pdfBuf = await genReceiptPDFBuffer({
//           paymentId: saved.payment_identifier,
//           chatId: saved.chat_id,
//           amount: saved.amount,
//           topics: saved.topics,
//           createdAt
//         });
//         const { filepath, filename } = await savePdfToDiskAndGetPath(pdfBuf, saved.payment_identifier);

//         // обновляем запись с именем файла
//         await dbClient.query(`UPDATE payments SET receipt_filename=$1 WHERE payment_identifier=$2`, [filename, paymentIdentifier]);

//         // отправляем пользователю сообщение и квитанцию
//         try {
//           await bot.sendMessage(chatId, `🎉 To‘lov tasdiqlandi! Sizga quyidagi mavzular ochildi: ${topicsToAdd.join(", ")}`, menu);
//           await bot.sendDocument(chatId, filepath, {}, {filename});
//         } catch (e) {
//           console.error("Error sending receipt to user:", e);
//           // не критично
//         }

//         // редактируем сообщение у админа
//         bot.editMessageCaption(`🟢 Платеж одобрен!\nUser ID: ${chatId}\nTemalar: ${topicsToAdd.join(", ")}`, {
//             chat_id: query.message.chat.id,
//             message_id: query.message.message_id
//         }).catch(()=>{});

//         bot.answerCallbackQuery(query.id, { text: "Платеж одобрен" });

//         // Удаляем state
//         delete userStates[chatId];
//         return;
//       } else { // decline
//         await dbClient.query(`UPDATE payments SET status=$1, admin_id=$2 WHERE payment_identifier=$3`, ['declined', fromId, paymentIdentifier]);

//         try {
//           await bot.sendMessage(chatId, "❌ To‘lov rad etildi. Iltimos, qayta urinib ko‘ring.", menu);
//         } catch(e){}

//         bot.editMessageCaption(`🔴 Платеж отклонён!\nUser ID: ${chatId}`, {
//             chat_id: query.message.chat.id,
//             message_id: query.message.message_id
//         }).catch(()=>{});

//         bot.answerCallbackQuery(query.id, { text: "Платеж отклонён" });

//         delete userStates[chatId];
//         return;
//       }
//     }

//     // иначе — тихо
//     bot.answerCallbackQuery(query.id).catch(()=>{});
// });

// // ----------------- Система тестов -----------------
// const states = {};

// function startQuiz(chatId, qs){
//   states[chatId] = { i:0, score:0, qs };
//   sendQuiz(chatId);
// }

// function sendQuiz(chatId){
//   let st = states[chatId];
//   let q = st.qs[st.i];
//   let opts = [...q.options];
//   shuffle(opts);
//   let correct = opts.indexOf(q.options[q.correctIndex]);
//   bot.sendPoll(chatId,q.question,opts,{type:"quiz",correct_option_id:correct,is_anonymous:false});
// }

// function shuffle(a){
//   for(let i=a.length-1;i>0;i--){
//     let j=Math.floor(Math.random()*(i+1));
//     [a[i],a[j]]=[a[j],a[i]];
//   }
// }

// bot.on("poll_answer", ans=>{
//   const chatId = ans.user.id;
//   let st = states[chatId];
//   if(!st) return;
//   let q = st.qs[st.i];
//   let opts = [...q.options];
//   shuffle(opts);
//   let correct = opts.indexOf(q.options[q.correctIndex]);
//   if(ans.option_ids[0]===correct) st.score++;
//   st.i++;
//   if(st.i<st.qs.length) setTimeout(()=>sendQuiz(chatId),1000);
//   else{
//     bot.sendMessage(chatId,`🏁 Test tugadi!\nNatija: ${st.score}/${st.qs.length}`);
//     delete states[chatId];
//   }
// });

// // ----------------- Доп команды для админа: экспорт CSV через текстовую команду -----------------
// bot.onText(/\/export_payments/, async msg => {
//   if(msg.from.id !== ADMIN_ID) return;
//   const res = await dbClient.query(`SELECT * FROM payments ORDER BY created_at DESC`);
//   const csv = paymentsToCSV(res.rows);
//   const tmpPath = path.join(__dirname, `payments_export_${Date.now()}.csv`);
//   fs.writeFileSync(tmpPath, csv);
//   await bot.sendDocument(ADMIN_ID, tmpPath);
//   fs.unlinkSync(tmpPath);
// });

// // ----------------- Конец файла -----------------















const TelegramBot = require('node-telegram-bot-api');
const { Client } = require('pg');
const fs = require('fs');
const path = require('path');
const PDFDocument = require('pdfkit');
require('dotenv').config();

// ----------------- НАСТРОЙКИ -----------------
const CARD_NUMBER = "9860 3501 4889 2556";
const ADMIN_ID = Number(process.env.ADMIN_ID);
const BOT_TOKEN = process.env.BOT_TOKEN;

// Второй бот для уведомлений
const NOTIFY_BOT_TOKEN = "7716881968:AAGMJ4hRiqWjHQWShcFLcMQpYESBQz00eyc";
const ADMIN_ID_2 = 1837175511; // сюда свой Telegram ID
const notifyBot = new TelegramBot(NOTIFY_BOT_TOKEN, { polling: false });

// ----------------- БД -----------------
const dbClient = new Client({
  host: process.env.PGHOST || "localhost",
  port: process.env.PGPORT || 5432,
  user: process.env.PGUSER || "postgres",
  password: process.env.PGPASSWORD || "пароль_от_Postgres",
  database: process.env.PGDATABASE || "quizbot",
  ssl: false
});

async function ensureSchema() {
  await dbClient.connect();
  console.log("PostgreSQL connected");

  await dbClient.query(`
    CREATE TABLE IF NOT EXISTS users (
      chat_id BIGINT PRIMARY KEY,
      first_name TEXT,
      last_name TEXT,
      username TEXT,
      topics TEXT[]
    );
  `);

  await dbClient.query(`
    CREATE TABLE IF NOT EXISTS payments (
      id SERIAL PRIMARY KEY,
      chat_id BIGINT NOT NULL,
      payment_identifier BIGINT NOT NULL,
      amount INTEGER NOT NULL,
      topics TEXT[] NOT NULL,
      status TEXT NOT NULL,
      admin_id BIGINT,
      created_at TIMESTAMP DEFAULT now(),
      receipt_filename TEXT
    );
  `);

  console.log("DB schema ensured");
}

ensureSchema().catch(err => {
  console.error("DB init error:", err);
  process.exit(1);
});

// ----------------- Бот -----------------
const bot = new TelegramBot(BOT_TOKEN, { polling: true });
console.log("Bot started");

// ----------------- Тарифы -----------------
const tariffs = {
  1: { count: 1, price: 10000 },
  2: { count: 2, price: 18000 },
  3: { count: 3, price: 25000 }
};

// ----------------- Темы -----------------
const allTopics = ["dasturlash", "hisoblash", "idtaminot"];
const topicMap = {
  '📘 Bosh dastur': 'dasturlash',
  '📗 Hisoblash asos': 'hisoblash',
  '📙 ID taminot': 'idtaminot'
};

// ----------------- Главное меню -----------------
const menu = {
  reply_markup: {
    keyboard: [
      ["📘 Bosh dastur", "📗 Hisoblash asos"],
      ["📙 ID taminot"],
      ["💳 To‘lov qilish"]
    ],
    resize_keyboard: true
  }
};

// ----------------- User State -----------------
const userStates = {};

// ----------------- Добавление пользователя -----------------
async function addUserIfNotExists(chat) {
  const chatId = chat.id;
  const firstName = chat.first_name || '';
  const lastName = chat.last_name || '';
  const username = chat.username || '';

  const res = await dbClient.query("SELECT chat_id FROM users WHERE chat_id=$1", [chatId]);
  if (!res.rows.length) {
    await dbClient.query(
      `INSERT INTO users (chat_id, first_name, last_name, username, topics)
      VALUES ($1,$2,$3,$4,$5)`,
      [chatId, firstName, lastName, username, []]
    );
    console.log(`User ${chatId} added to DB`);
    return true; // новый пользователь
  }
  return false; // уже есть
}

// ----------------- Проверка доступа -----------------
async function checkUserAccess(chatId, topic) {
  let r = await dbClient.query("SELECT topics FROM users WHERE chat_id=$1", [chatId]);
  if (!r.rows.length) return false;
  return r.rows[0].topics.includes(topic);
}

// ----------------- Добавление тем -----------------
async function addTopics(msg, topics) {
  const chatId = msg.chat.id;
  const firstName = msg.chat.first_name || '';
  const lastName = msg.chat.last_name || '';
  const username = msg.chat.username || '';

  let r = await dbClient.query("SELECT topics FROM users WHERE chat_id=$1",[chatId]);
  let current = r.rows.length ? r.rows[0].topics : [];
  let newTopics = [...current, ...topics];
  newTopics = [...new Set(newTopics)];

  await dbClient.query(`
    INSERT INTO users (chat_id, first_name, last_name, username, topics)
    VALUES ($1, $2, $3, $4, $5)
    ON CONFLICT (chat_id) DO UPDATE
    SET first_name=$2, last_name=$3, username=$4, topics=$5
  `, [chatId, firstName, lastName, username, newTopics]);

  return newTopics;
}

// ----------------- HELPERS: PDF, CSV -----------------
function genReceiptPDFBuffer({paymentId, chatId, amount, topics, createdAt}) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 40 });
    const buffers = [];
    doc.on('data', buffers.push.bind(buffers));
    doc.on('end', () => resolve(Buffer.concat(buffers)));

    doc.fontSize(18).text('QABUL QILINDI - Kvitansiya', { align: 'center' });
    doc.moveDown();
    doc.fontSize(12);
    doc.text(`Payment ID: ${paymentId}`);
    doc.text(`User (chat_id): ${chatId}`);
    doc.text(`Summa: ${amount} so'm`);
    doc.text(`Temalar: ${topics.join(', ')}`);
    doc.text(`Sana: ${createdAt.toISOString().replace('T',' ').replace('Z','')}`);
    doc.moveDown();
    doc.text('Rahmat! Sizning to‘lovingiz qabul qilindi va hisobga olindi.', {align:'left'});
    doc.end();
  });
}

async function savePdfToDiskAndGetPath(buffer, paymentId) {
  const receiptsDir = path.join(__dirname, 'receipts');
  if(!fs.existsSync(receiptsDir)) fs.mkdirSync(receiptsDir);
  const filename = `receipt_${paymentId}_${Date.now()}.pdf`;
  const filepath = path.join(receiptsDir, filename);
  fs.writeFileSync(filepath, buffer);
  return { filepath, filename };
}

function paymentsToCSV(rows) {
  const header = ['id','chat_id','payment_identifier','amount','topics','status','admin_id','created_at','receipt_filename'];
  const lines = [header.join(',')];
  for(const r of rows){
    const topics = '"' + (r.topics ? r.topics.join(';') : '') + '"';
    const line = [
      r.id,
      r.chat_id,
      r.payment_identifier,
      r.amount,
      topics,
      r.status,
      r.admin_id || '',
      r.created_at ? r.created_at.toISOString() : '',
      r.receipt_filename || ''
    ].join(',');
    lines.push(line);
  }
  return lines.join('\n');
}

// ----------------- START -----------------
bot.onText(/\/start/, async msg => {
  const isNew = await addUserIfNotExists(msg.chat);

  // Если новый пользователь — уведомляем второй бот
  if(isNew){
    const { first_name, last_name, id, username } = msg.chat;
    const text = `🆕 Новый пользователь:\n👤Имя: ${first_name || '-'}\n👤Фамилия: ${last_name || '-'}\n🆔ID: ${id}\n🔗Username: @${username || '-'}`;
    notifyBot.sendMessage(ADMIN_ID_2, text).catch(console.error);
  }

  bot.sendMessage(msg.chat.id, "Mavzuni tanlang:", menu);
});



// ----------------- Admin panel command -----------------
bot.onText(/\/admin/, async msg => {
  if(msg.from.id !== ADMIN_ID) return;
  const keyboard = {
    reply_markup: {
      inline_keyboard: [
        [{ text: "📊 Statistik", callback_data: "admin_stats" }],
        [{ text: "🧾 Recent payments", callback_data: "admin_recent" }],
        [{ text: "📤 Export CSV", callback_data: "admin_export" }],
        [{ text: "👥 Users", callback_data: "admin_users" }]
      ]
    }
  };
  bot.sendMessage(ADMIN_ID, "Admin panel:", keyboard);
});

/* ================= BROADCAST ================= */

bot.on("message", async msg => {
  if (msg.from.id !== ADMIN_ID) return;
  if (!msg.text || !msg.text.startsWith("!")) return;

  const text = msg.text.slice(1);
  const users = await dbClient.query("SELECT chat_id FROM users");

  let ok = 0, fail = 0;

  for (const u of users.rows) {
    try {
      await bot.sendMessage(u.chat_id, `📢 *E'lon:*\n\n${text}`, { parse_mode: "Markdown" });
      ok++;
    } catch {
      fail++;
    }
  }

  bot.sendMessage(ADMIN_ID, `✅ Yuborildi: ${ok}\n❌ Xato: ${fail}`);
});

// ----------------- Сообщения -----------------
bot.on("message", async msg => {
  const chatId = msg.chat.id;
  const text = msg.text;

  // --- Меню оплаты ---
  if(text === "💳 To‘lov qilish") {
    userStates[chatId] = { step: "chooseTariff" };
    const tariffButtons = [
      [{text: "1 ta mavzu"}],
      [{text: "2 ta mavzu"}],
      [{text: "3 ta mavzu"}]
    ];
    bot.sendMessage(chatId, "📌 Tanlang: nechta mavzu olmoqchisiz?", {
      reply_markup: { keyboard: tariffButtons, resize_keyboard: true }
    });
    return;
  }

  // --- Выбор тарифа ---
  if(userStates[chatId]?.step === "chooseTariff") {
    let selectedTariff = null;
    if(text && text.includes("1 ta")) selectedTariff=1;
    else if(text && text.includes("2 ta")) selectedTariff=2;
    else if(text && text.includes("3 ta")) selectedTariff=3;
    else return;

    userStates[chatId].tariff = selectedTariff;
    userStates[chatId].step = "chooseTopics";

    let r = await dbClient.query("SELECT topics FROM users WHERE chat_id=$1",[chatId]);
    let owned = r.rows.length ? r.rows[0].topics : [];
    let available = allTopics.filter(t=>!owned.includes(t));

    if(!available.length){
      bot.sendMessage(chatId,"✅ Sizda barcha mavzular mavjud.");
      delete userStates[chatId];
      return;
    }

    const buttons = available.map(t=>[{text: "📚 "+t.charAt(0).toUpperCase()+t.slice(1)}]);
    bot.sendMessage(chatId, `📌 Tanlang ${selectedTariff} ta mavzu:`, {
      reply_markup: { keyboard: buttons, resize_keyboard: true }
    });

    userStates[chatId].availableTopics = available;
    userStates[chatId].selectedTopics = [];
    return;
  }

  // --- Выбор тем ---
  if(userStates[chatId]?.step === "chooseTopics") {
    if(!text) return;
    let topic = text.replace("📚 ","").toLowerCase();
    if(!userStates[chatId].availableTopics.includes(topic)) return;

    userStates[chatId].selectedTopics.push(topic);

    if(userStates[chatId].selectedTopics.length >= userStates[chatId].tariff){

      const tariff = userStates[chatId].tariff;
      const amount = tariffs[tariff].price;

      userStates[chatId].step = "pay";

      bot.sendMessage(chatId,
`💳 Siz tanladingiz: *${userStates[chatId].selectedTopics.join(", ")}*

📌 To‘lovni quyidagi karta raqamiga amalga oshiring:

💳 *Karta:* ${CARD_NUMBER}
💰 *To‘lov summasi:* ${amount} so'm

📤 To‘lovni amalga oshirgandan so‘ng *chekni (skrinshot)* shu yerga yuboring.`,
      { parse_mode: "Markdown" });

      // создаём запись платежа в БД со статусом pending
      const paymentIdentifier = Date.now();
      await dbClient.query(
        `INSERT INTO payments (chat_id, payment_identifier, amount, topics, status)
        VALUES ($1,$2,$3,$4,$5)`,
        [chatId, paymentIdentifier, amount, userStates[chatId].selectedTopics, 'pending']
      );

      // сохраняем идентификатор, чтобы сопоставлять фото-чек с записью
      userStates[chatId].pendingPayment = { topics: userStates[chatId].selectedTopics, paymentId: paymentIdentifier, amount };

      return;
    } else {
      let remaining = userStates[chatId].tariff - userStates[chatId].selectedTopics.length;
      bot.sendMessage(chatId, `✅ Tanlandi: ${userStates[chatId].selectedTopics.join(", ")}\n📌 Qolgan: ${remaining} ta mavzu`);
      return;
    }
  }

  // --- Пользователь отправил чек (фото) ---
  if(msg.photo && userStates[chatId]?.step==="pay" && userStates[chatId].pendingPayment) {
    const topicsToAdd = userStates[chatId].pendingPayment.topics;
    const paymentId = userStates[chatId].pendingPayment.paymentId;
    const amount = userStates[chatId].pendingPayment.amount;

    // Сохраняем фото как сообщение-идентификатор в БД (не обязательно, но добавим отметку)
    await dbClient.query(
      `UPDATE payments SET status=$1 WHERE payment_identifier=$2`,
      ['pending', paymentId]
    );

    // Отправляем админу чек с кнопками "Одобрить" и "Отклонить"
      bot.sendPhoto(
      ADMIN_ID,
      msg.photo[msg.photo.length - 1].file_id,
      {
        caption:
    `🆕 *Yangi to‘lov!*

    👤 User ID: ${chatId}
    📚 Tanlangan mavzular: ${topicsToAdd.join(", ")}
    💰 *Tanlangan summa:* ${amount} so'm
    🆔 Payment ID: ${paymentId}

    ⬇️ Qaror qabul qiling:`,
        parse_mode: "Markdown",
        reply_markup: {
          inline_keyboard: [
            [
              { text: "✅ Одобрить", callback_data: `approve_${chatId}_${paymentId}` },
              { text: "❌ Отклонить", callback_data: `decline_${chatId}_${paymentId}` }
            ]
          ]
        }
      }
    );


    bot.sendMessage(chatId, "📌 Chekingiz admin tomonga yuborildi. Tasdiqlangandan so‘ng sizga mavzu ochiladi.");
    return;
  }

  // --- Выбор темы для квиза ---
  const topic = topicMap[text];
  if(!topic) return;

  if(!(await checkUserAccess(chatId, topic))){
    bot.sendMessage(chatId,"⛔ Sizda bu mavzuga kirish yo‘q.\n💳 To‘lov qilish tugmasini bosing.",menu);
    return;
  }

  const file = `${topic}.json`;
  if(!fs.existsSync(file)){
    bot.sendMessage(chatId,"❌ Savollar topilmadi");
    return;
  }
  const questions = JSON.parse(fs.readFileSync(file,"utf-8"));
  startQuiz(chatId,questions);
});

// ----------------- Callback для кнопок (админ и панель) -----------------
bot.on("callback_query", async query => {
    const data = query.data;
    const fromId = query.from.id;

    // Админская панель
    if(data === "admin_stats" && fromId === ADMIN_ID) {
      // Соберём статистику
      const totRes = await dbClient.query(`SELECT SUM(amount) as total, COUNT(*) as cnt FROM payments WHERE status='approved'`);
      const total = totRes.rows[0].total || 0;
      const cnt = totRes.rows[0].cnt || 0;

      const byTariff = await dbClient.query(`
        SELECT amount, COUNT(*) as cnt, SUM(amount)::bigint as sum
        FROM payments WHERE status='approved' GROUP BY amount ORDER BY amount
      `);

      let text = `📊 Statistika:\nUmumiy daromad: *${total}* so'm\nTo‘lovlar soni: *${cnt}*\n\nTa'riflar bo‘yicha:\n`;
      for(const r of byTariff.rows) {
        text += `• ${r.amount} so'm — ${r.cnt} ta (sum: ${r.sum} so'm)\n`;
      }

      bot.sendMessage(ADMIN_ID, text, { parse_mode: 'Markdown' });
      bot.answerCallbackQuery(query.id);
      return;
    }

    if(data === "admin_recent" && fromId === ADMIN_ID) {
      const res = await dbClient.query(`SELECT * FROM payments ORDER BY created_at DESC LIMIT 20`);
      if(!res.rows.length) {
        bot.sendMessage(ADMIN_ID, "Yo'q — to'lovlar topilmadi.");
        bot.answerCallbackQuery(query.id);
        return;
      }
      let text = "🧾 So'nggi to'lovlar:\n";
      for(const r of res.rows) {
        text += `ID:${r.id} user:${r.chat_id} amt:${r.amount} status:${r.status} date:${r.created_at.toISOString().replace('T',' ').slice(0,19)}\n`;
      }
      bot.sendMessage(ADMIN_ID, text);
      bot.answerCallbackQuery(query.id);
      return;
    }

    if(data === "admin_export" && fromId === ADMIN_ID) {
      const res = await dbClient.query(`SELECT * FROM payments ORDER BY created_at DESC`);
      const csv = paymentsToCSV(res.rows);
      const tmpPath = path.join(__dirname, `payments_export_${Date.now()}.csv`);
      fs.writeFileSync(tmpPath, csv);
      bot.sendDocument(ADMIN_ID, tmpPath).then(()=>fs.unlinkSync(tmpPath)).catch(()=>{});
      bot.answerCallbackQuery(query.id, { text: "CSV tayyorlandi" });
      return;
    }

    if(data === "admin_users" && fromId === ADMIN_ID) {
      const res = await dbClient.query(`SELECT chat_id, first_name, username, topics FROM users ORDER BY chat_id LIMIT 200`);
      if(!res.rows.length) {
        bot.sendMessage(ADMIN_ID, "Foydalanuvchilar topilmadi.");
        bot.answerCallbackQuery(query.id);
        return;
      }
      let text = "👥 Foydalanuvchilar (birinchi 200):\n";
      for(const r of res.rows) {
        text += `${r.chat_id} — ${r.first_name || ''} (@${r.username || '-'}) — topics: ${ (r.topics||[]).join(',') }\n`;
      }
      bot.sendMessage(ADMIN_ID, text);
      bot.answerCallbackQuery(query.id);
      return;
    }

    // --- Одобрение/Отклонение платежа (от кнопок в сообщении админа) ---
    if(data && (data.startsWith("approve_") || data.startsWith("decline_"))) {
      const [action, chatIdStr, paymentIdStr] = data.split("_");
      const chatId = parseInt(chatIdStr);
      const paymentIdentifier = parseInt(paymentIdStr);

      // Найдём запись в БД
      const res = await dbClient.query(`SELECT * FROM payments WHERE payment_identifier=$1`, [paymentIdentifier]);
      if(!res.rows.length) {
        bot.answerCallbackQuery(query.id, { text: "❌ Платеж не найден в БД" });
        return;
      }
      const paymentRow = res.rows[0];

      // Найдём userState чтобы сверить (необязательно)
      const userState = userStates[chatId];

      if(action === "approve") {
        // добавляем темы пользователю
        const topicsToAdd = paymentRow.topics;
        await addTopics({chat: {id: chatId}}, topicsToAdd);

        // обновляем оплату в БД
        const upd = await dbClient.query(
          `UPDATE payments SET status=$1, admin_id=$2 WHERE payment_identifier=$3 RETURNING id, created_at`,
          ['approved', fromId, paymentIdentifier]
        );

        const saved = (await dbClient.query(`SELECT * FROM payments WHERE payment_identifier=$1`, [paymentIdentifier])).rows[0];

        // генерируем pdf квитанцию
        const createdAt = saved.created_at || new Date();
        const pdfBuf = await genReceiptPDFBuffer({
          paymentId: saved.payment_identifier,
          chatId: saved.chat_id,
          amount: saved.amount,
          topics: saved.topics,
          createdAt
        });
        const { filepath, filename } = await savePdfToDiskAndGetPath(pdfBuf, saved.payment_identifier);

        // обновляем запись с именем файла
        await dbClient.query(`UPDATE payments SET receipt_filename=$1 WHERE payment_identifier=$2`, [filename, paymentIdentifier]);

        // отправляем пользователю сообщение и квитанцию
        try {
          await bot.sendMessage(chatId, `🎉 To‘lov tasdiqlandi! Sizga quyidagi mavzular ochildi: ${topicsToAdd.join(", ")}`, menu);
          await bot.sendDocument(chatId, filepath, {}, {filename});
        } catch (e) {
          console.error("Error sending receipt to user:", e);
          // не критично
        }

        // редактируем сообщение у админа
        bot.editMessageCaption(`🟢 Платеж одобрен!\nUser ID: ${chatId}\nTemalar: ${topicsToAdd.join(", ")}`, {
            chat_id: query.message.chat.id,
            message_id: query.message.message_id
        }).catch(()=>{});

        bot.answerCallbackQuery(query.id, { text: "Платеж одобрен" });

        // Удаляем state
        delete userStates[chatId];
        return;
      } else { // decline
        await dbClient.query(`UPDATE payments SET status=$1, admin_id=$2 WHERE payment_identifier=$3`, ['declined', fromId, paymentIdentifier]);

        try {
          await bot.sendMessage(chatId, "❌ To‘lov rad etildi. Iltimos, qayta urinib ko‘ring.", menu);
        } catch(e){}

        bot.editMessageCaption(`🔴 Платеж отклонён!\nUser ID: ${chatId}`, {
            chat_id: query.message.chat.id,
            message_id: query.message.message_id
        }).catch(()=>{});

        bot.answerCallbackQuery(query.id, { text: "Платеж отклонён" });

        delete userStates[chatId];
        return;
      }
    }

    // иначе — тихо
    bot.answerCallbackQuery(query.id).catch(()=>{});
});

// ----------------- Система тестов -----------------
const states = {};

function startQuiz(chatId, qs){
  states[chatId] = { i:0, score:0, qs };
  sendQuiz(chatId);
}

function sendQuiz(chatId){
  let st = states[chatId];
  let q = st.qs[st.i];
  let opts = [...q.options];
  shuffle(opts);
  let correct = opts.indexOf(q.options[q.correctIndex]);
  bot.sendPoll(chatId,q.question,opts,{type:"quiz",correct_option_id:correct,is_anonymous:false});
}

function shuffle(a){
  for(let i=a.length-1;i>0;i--){
    let j=Math.floor(Math.random()*(i+1));
    [a[i],a[j]]=[a[j],a[i]];
  }
}

bot.on("poll_answer", ans=>{
  const chatId = ans.user.id;
  let st = states[chatId];
  if(!st) return;
  let q = st.qs[st.i];
  let opts = [...q.options];
  shuffle(opts);
  let correct = opts.indexOf(q.options[q.correctIndex]);
  if(ans.option_ids[0]===correct) st.score++;
  st.i++;
  if(st.i<st.qs.length) setTimeout(()=>sendQuiz(chatId),1000);
  else{
    bot.sendMessage(chatId,`🏁 Test tugadi!\nNatija: ${st.score}/${st.qs.length}`);
    delete states[chatId];
  }
});

// ----------------- Доп команды для админа: экспорт CSV через текстовую команду -----------------
bot.onText(/\/export_payments/, async msg => {
  if(msg.from.id !== ADMIN_ID) return;
  const res = await dbClient.query(`SELECT * FROM payments ORDER BY created_at DESC`);
  const csv = paymentsToCSV(res.rows);
  const tmpPath = path.join(__dirname, `payments_export_${Date.now()}.csv`);
  fs.writeFileSync(tmpPath, csv);
  await bot.sendDocument(ADMIN_ID, tmpPath);
  fs.unlinkSync(tmpPath);
});

// ----------------- Конец файла -----------------
