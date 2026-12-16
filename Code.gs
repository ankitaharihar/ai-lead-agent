/**
 * AI Lead Management Agent
 * Google Apps Script + Google Sheets + Google Forms + Gmail + Gemini API
 *
 * Setup: add GEMINI_API_KEY in Project Settings → Script Properties.
 * Never hard-code the API key in this file.
 */

// ====== SETTINGS ======
const SHEET_NAME = 'Leads';
const EMAIL_TO = 'your-email@gmail.com';        // owner alerts go here
const BUSINESS_NAME = 'Ani Tech Solutions';     // business name shown to customers
const MODEL = 'gemini-3.5-flash-lite';          // Gemini model

// Run ONCE: adds the AI columns to an existing sheet
function addAiColumns() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAME);
  sheet.getRange('G1:I1').setValues([['Email', 'Priority', 'AI Reply']]).setFontWeight('bold');
}

// AI brain: decides priority + writes a reply (falls back safely on any error)
function analyzeLead(name, requirement) {
  const fallback = {
    priority: 'Warm',
    reply: `Hi ${name},\n\nThanks for contacting ${BUSINESS_NAME}! We received your request and our team will get back to you within 24 hours.\n\nRegards,\n${BUSINESS_NAME} Team`
  };
  try {
    const key = PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY');
    if (!key) return fallback;

    const prompt = `You are an assistant for "${BUSINESS_NAME}". A new customer lead arrived.
Name: ${name}
Requirement: ${requirement}

Return JSON with exactly two fields:
"priority": "Hot" if the requirement is clear and specific with buying intent, "Warm" if somewhat clear, "Cold" if vague, spam or just testing.
"reply": a short, friendly email to the customer (max 80 words). Thank them by name, mention their requirement, and say the team will contact them within 24 hours. Never promise prices, discounts or deadlines. Sign off as "${BUSINESS_NAME} Team".`;

    const res = UrlFetchApp.fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
        method: 'post',
        contentType: 'application/json',
        headers: { 'x-goog-api-key': key },
        payload: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json' }
        }),
        muteHttpExceptions: true
      });

    if (res.getResponseCode() !== 200) { Logger.log(res.getContentText()); return fallback; }
    const text = JSON.parse(res.getContentText()).candidates[0].content.parts[0].text;
    const out = JSON.parse(text);
    return { priority: out.priority || 'Warm', reply: out.reply || fallback.reply };
  } catch (err) {
    Logger.log(err);
    return fallback;
  }
}

// Test the AI without submitting the form
function testAI() {
  const result = analyzeLead('Rahul', 'I need a website for my clothing shop in Pune, want to start next week');
  Logger.log(JSON.stringify(result, null, 2));
}

// Runs automatically on every form submit
function onLeadFormSubmit(e) {
  const nv = e.namedValues;
  const get = k => String((nv[k] || [''])[0]).trim();
  const name = get('Name'), phone = get('Phone'), requirement = get('Requirement'), email = get('Email');

  const ai = analyzeLead(name, requirement);

  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAME);
  // "'" prefix keeps the phone number as text (preserves leading zeros)
  sheet.appendRow([new Date(), name, "'" + phone, 'Google Form', requirement, 'New', email, ai.priority, ai.reply]);

  // 1. AI auto-reply to the customer
  if (email) {
    MailApp.sendEmail({ to: email, subject: `Thanks for reaching out, ${name}!`, body: ai.reply, name: BUSINESS_NAME });
  }

  // 2. Alert to the owner
  const icon = ai.priority === 'Hot' ? '🔥' : ai.priority === 'Warm' ? '🔔' : '❄️';
  MailApp.sendEmail({
    to: EMAIL_TO,
    subject: `${icon} ${ai.priority} lead: ${name}`,
    htmlBody: `<b>Name:</b> ${name}<br><b>Phone:</b> ${phone}<br><b>Email:</b> ${email}<br>
               <b>Requirement:</b> ${requirement}<br><b>Priority:</b> ${ai.priority}<br><br>
               <b>AI reply sent to customer:</b><br>${ai.reply.replace(/\n/g, '<br>')}`
  });
}

// Daily summary of all "New" leads, then marks them "Notified" (idempotent)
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

// Run once: daily 9 AM trigger (uses the project time zone)
function createDailyTrigger() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'dailyLeadSummary').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('dailyLeadSummary').timeBased().everyDays(1).atHour(9).create();
}

// Run once: form-submit trigger
function createFormTrigger() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'onLeadFormSubmit').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('onLeadFormSubmit').forSpreadsheet(SpreadsheetApp.getActiveSpreadsheet()).onFormSubmit().create();
}
