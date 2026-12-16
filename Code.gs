// ====== SETTINGS ======
const SHEET_NAME = 'Leads';
const EMAIL_TO = 'ani.automation.bot@gmail.com';   // owner alerts go here
const BUSINESS_NAME = 'Ani Tech Solutions';        // business name shown to customers
const MODEL = 'gemini-3.5-flash-lite';             // Gemini model

// Run ONCE: adds the AI columns (already done)
function addAiColumns() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAME);
  sheet.getRange('G1:I1').setValues([['Email', 'Priority', 'AI Reply']]).setFontWeight('bold');
}

// 🤖 AI brain: decides priority + writes a reply
function analyzeLead(name, requirement) {
  const fallback = {
    priority: 'Warm',
    reply: `Hi ${name},\n\nThanks for contacting ${BUSINESS_NAME}! We received your request and our team will get back to you within 24 hours.\n\nRegards,\n${BUSINESS_NAME} Team`
  };
  try {
    const key = PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY');
    if (!key) return fallback;

    const prompt = `You are a lead-qualification assistant for "${BUSINESS_NAME}", a company that builds websites, chatbots and automations.

A new customer lead arrived:
Name: ${name}
Requirement: ${requirement}

STEP 1: Classify the lead using these rules:
- "Hot": a specific, real business need AND a sign of urgency, timeline or budget.
  Examples: "Need an online store for my shop, want to start next week", "Budget ready for a clinic booking app, need it this month".
- "Warm": a real business need, but still exploring, with no timeline or budget.
  Examples: "Thinking about a chatbot for my clinic", "Want to know the cost of a website".
- "Cold": NOT a real business need. Test messages, single words, gibberish, jokes, greetings or unrelated text.
  Examples: "testing", "test", "just checking", "hi", "brain", "asdf", "hello there".
If unsure between Warm and Cold, and there is no clear business need, choose "Cold".

STEP 2: Write the reply email to the customer (max 80 words):
- Thank them by name.
- For Hot/Warm: mention their requirement and say the team will contact them within 24 hours.
- For Cold: politely ask them to share more details about what they need.
- Never promise prices, discounts or deadlines.
- Sign off as "${BUSINESS_NAME} Team".

Return JSON with exactly two fields: "priority" (Hot, Warm or Cold) and "reply".`;

    const res = UrlFetchApp.fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
        method: 'post',
        contentType: 'application/json',
        headers: { 'x-goog-api-key': key },
        payload: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json', temperature: 0.2 }
        }),
        muteHttpExceptions: true
      });

    if (res.getResponseCode() !== 200) { Logger.log(res.getContentText()); return fallback; }
    const text = JSON.parse(res.getContentText()).candidates[0].content.parts[0].text;
    const out = JSON.parse(text);

    // Safety check: only allow the 3 valid labels
    const valid = ['Hot', 'Warm', 'Cold'];
    const priority = valid.includes(out.priority) ? out.priority : 'Warm';
    return { priority: priority, reply: out.reply || fallback.reply };
  } catch (err) {
    Logger.log(err);
    return fallback;
  }
}

// Test the AI with 4 different leads at once
function testAI() {
  const tests = [
    ['Rahul', 'I need an online store website for my clothing shop in Pune. Budget is ready, want to start next week.'],
    ['Sneha', 'Thinking about a chatbot for my clinic to answer patient questions. Want to know more.'],
    ['Riya', 'Testing'],
    ['Rana', 'brain']
  ];
  tests.forEach(t => {
    const r = analyzeLead(t[0], t[1]);
    Logger.log(`${t[0]} → ${r.priority}  |  "${t[1]}"`);
  });
}

// Runs automatically on every form submit
function onLeadFormSubmit(e) {
  const nv = e.namedValues;
  const get = k => String((nv[k] || [''])[0]).trim();
  const name = get('Name'), phone = get('Phone'), requirement = get('Requirement'), email = get('Email');

  const ai = analyzeLead(name, requirement);

  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAME);
  sheet.appendRow([new Date(), name, "'" + phone, 'Google Form', requirement, 'New', email, ai.priority, ai.reply]);

  if (email) {
    MailApp.sendEmail({ to: email, subject: `Thanks for reaching out, ${name}!`, body: ai.reply, name: BUSINESS_NAME });
  }

  const icon = ai.priority === 'Hot' ? '🔥' : ai.priority === 'Warm' ? '🔔' : '❄️';
  MailApp.sendEmail({
    to: EMAIL_TO,
    subject: `${icon} ${ai.priority} lead: ${name}`,
    htmlBody: `<b>Name:</b> ${name}<br><b>Phone:</b> ${phone}<br><b>Email:</b> ${email}<br>
               <b>Requirement:</b> ${requirement}<br><b>Priority:</b> ${ai.priority}<br><br>
               <b>AI reply sent to customer:</b><br>${ai.reply.replace(/\n/g, '<br>')}`
  });
}

// Daily 9 AM summary of all "New" leads
function dailyLeadSummary() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAME);
  const data = sheet.getDataRange().getValues();
  const headers = data[0];
  const statusCol = headers.indexOf('Status');
  if (statusCol === -1) throw new Error('No "Status" column found');

  const newLeads = [];
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][statusCol]).trim().toLowerCase() === 'new') newLeads.push({ row: i + 1, values: data[i] });
  }
  if (newLeads.length === 0) { Logger.log('No new leads today.'); return; }

  const tz = Session.getScriptTimeZone();
  let html = `<h3>${newLeads.length} new lead(s)</h3><table border="1" cellpadding="6" style="border-collapse:collapse">
    <tr>${headers.map(h => `<th>${h}</th>`).join('')}</tr>`;
  newLeads.forEach(l => {
    html += '<tr>' + l.values.map(v => `<td>${v instanceof Date ? Utilities.formatDate(v, tz, 'dd MMM yyyy') : v}</td>`).join('') + '</tr>';
  });
  html += '</table>';

  MailApp.sendEmail({ to: EMAIL_TO, subject: `Daily Leads Summary: ${newLeads.length} new`, htmlBody: html });
  newLeads.forEach(l => sheet.getRange(l.row, statusCol + 1).setValue('Notified'));
}

// Already done (keep): 9 AM daily trigger
function createDailyTrigger() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'dailyLeadSummary').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('dailyLeadSummary').timeBased().everyDays(1).atHour(9).create();
}

// Already done (keep): form submit trigger
function createFormTrigger() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'onLeadFormSubmit').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('onLeadFormSubmit').forSpreadsheet(SpreadsheetApp.getActiveSpreadsheet()).onFormSubmit().create();
}
