# 🤖 AI Lead Management Agent
 
A serverless AI agent that captures customer leads, **classifies them with Gemini AI**, sends **personalized replies instantly**, alerts the business owner, and emails a **daily digest**. It's built entirely on Google Workspace and has zero hosting cost.
 
> Built with Google Apps Script · Google Sheets · Google Forms · Gmail · Gemini API
 
---
 
## 📌 The Problem
 
Small businesses (shops, clinics, freelancers) get leads from many places, but:
- leads get **forgotten** or replied to **too late**
- the owner can't tell **which leads are serious**
- writing a reply to every enquiry takes time
 
## ✅ The Solution
 
When a customer submits the enquiry form, the agent does the rest automatically:
 
1. **Saves** the lead to a Google Sheet (a lightweight CRM)
2. **AI reads the requirement** and marks it 🔥 **Hot** / 🔔 **Warm** / ❄️ **Cold**
3. **AI writes a personalized reply** and emails it to the customer within seconds (Cold leads are politely asked for more details)
4. **Alerts the owner** by email, e.g. `🔥 Hot lead: Rahul`
5. Sends a **9 AM daily summary** of all leads still marked `New`
 
---
 
## 🏗️ Architecture
 
```mermaid
flowchart LR
    A[Customer fills Google Form] --> B[onFormSubmit trigger]
    B --> C[Gemini API<br/>priority + reply]
    C --> D[(Google Sheet<br/>Leads)]
    C --> E[📧 AI reply to customer]
    C --> F[📧 Alert to owner]
    G[⏰ Daily 9 AM trigger] --> D
    D --> H[📧 Daily digest of New leads]
```
 
---
 
## ✨ Features
 
| Feature | How it works |
|---|---|
| Instant lead capture | Installable `onFormSubmit` trigger appends each response to the `Leads` sheet |
| AI lead scoring | Gemini classifies each lead as Hot / Warm / Cold using defined criteria and few-shot examples |
| AI auto-reply | Gemini writes a short, personalized email sent to the customer immediately |
| Owner alerts | Email with all lead details, the priority and the exact reply that was sent |
| Daily digest | Time-based trigger sends an HTML table of `New` leads at 9 AM IST |
| No duplicates | Leads are marked `Notified` after the digest (idempotent processing) |
 
---
 
## 🛡️ Engineering Decisions
 
- **Secrets stay out of code.** The Gemini API key is stored in **Script Properties**, never hard-coded or committed.
- **Fail-safe fallback.** If the AI call fails (network, quota, permissions), the customer still gets a polite default reply and the lead is still saved. Nothing breaks.
- **Prompt guardrails.** The AI is told never to promise prices, discounts or deadlines, and to keep replies under 80 words.
- **Structured AI output.** Gemini returns JSON (`responseMimeType: application/json`), so the response is parsed reliably instead of scraped from free text.
- **Idempotency.** The daily digest marks processed rows, so the same lead is never reported twice.
- **Data hygiene.** Inputs are trimmed, and phone numbers are stored as text so leading zeros aren't lost.
 
---
 
## 🎯 Improving AI Accuracy
 
The first version classified test messages like `"Testing"` as **Warm**, which is wrong. I fixed it with four prompt-engineering techniques:
 
| Technique | What I changed |
|---|---|
| **Clear criteria** | Defined exactly what makes a lead Hot (need + urgency/budget), Warm (need, still exploring) and Cold (no real business need) |
| **Few-shot examples** | Added example requirements for each label, including test messages and single words as Cold |
| **Low temperature** | Set `temperature: 0.2` so the same input gets a consistent label |
| **Output validation** | Any label other than Hot / Warm / Cold is forced to Warm |
 
Cold leads now get a reply asking for more details instead of a promise to call back.
 
**Result on the test set (`testAI`):**
 
| Requirement | Before | After |
|---|---|---|
| "Online store for my clothing shop, budget ready, start next week" | Hot | 🔥 Hot |
| "Thinking about a chatbot for my clinic" | Warm | 🔔 Warm |
| "Testing" | Warm ❌ | ❄️ Cold ✅ |
| "brain" | Cold | ❄️ Cold |
 
---
 
## 🧰 Tech Stack
 
- **Google Apps Script** (JavaScript, V8 runtime)
- **Google Sheets** as the database / CRM
- **Google Forms** for lead capture
- **Gmail (MailApp)** for email delivery
- **Gemini API** (`gemini-3.5-flash-lite`) for classification and reply generation
- **Triggers**: installable form-submit trigger plus a time-driven daily trigger
 
---
 
## 🚀 Setup
 
1. **Create a Google Sheet** with a tab named `Leads` and these headers in row 1:
   `Date | Name | Phone | Source | Requirement | Status | Email | Priority | AI Reply`
2. **Create a form** from the sheet (**Tools → Create a new form**) with these questions:
   `Name`, `Phone`, `Requirement`, `Email` (titles must match exactly).
3. **Open Apps Script** (**Extensions → Apps Script**) and paste the contents of [`Code.gs`](Code.gs).
4. **Edit the settings** at the top of the file: `EMAIL_TO` and `BUSINESS_NAME`.
5. **Add your Gemini API key:** **Project Settings → Script Properties →** add `GEMINI_API_KEY`.
   Get a key at [aistudio.google.com](https://aistudio.google.com).
6. **Set the time zone** in Project Settings (for example `Asia/Kolkata`).
7. **Run once, in order:** `testAI` → `createFormTrigger` → `createDailyTrigger`, and approve the permissions.
8. **Submit a test response** through the form's responder link.
 
---
 
## 📸 Screenshots
 
| Lead sheet | Customer receives | Owner receives |
|---|---|---|
| ![Sheet](sheet.png) | ![Customer email](owner-alert.png) | ![Owner alert](customer-email.png) |
 
---
 
## ⚠️ Limitations
 
- Free Gmail accounts have a daily limit on emails sent from scripts, so this suits small-business volumes.
- AI replies are sent **without human review**. For production use, a "draft → owner approves → send" flow would be safer.
- Leads come only from Google Forms for now.
 
## 🔮 Future Improvements
 
- [ ] WhatsApp lead capture into the same sheet
- [ ] Human-in-the-loop approval before AI replies are sent
- [ ] Weekly dashboard of lead sources and conversion
- [ ] Web-app endpoint (`doPost`) so any website or bot can submit leads
 
---
 
## 👩‍💻 Author
 
**Ankita Harihar (Ani)**, aspiring AI Engineer
 
[GitHub](https://github.com/ankitaharihar) · [LinkedIn](https://www.linkedin.com/in/ankita-harihar/) · [Medium](https://medium.com/@AnkitaHarihar)
 
 
