// For the online app. Runs inside your own Gmail (script.google.com) and passes on bank emails only.
// The steps are in MAIL.md. Keep this script private: it contains your code.
const APP = "https://YOUR-APP-ADDRESS";
const CODE = "PASTE-YOUR-CODE";
const BANKS = "from:(hdfcbank OR icicibank OR icici.bank.in OR sbi OR axisbank OR axis.bank.in OR kotak OR indianbank OR iob OR canarabank OR kvb OR cityunionbank OR yesbank OR idfcfirstbank OR federalbank OR unionbankofindia OR bankofbaroda OR pnb OR indusind OR rblbank OR southindianbank OR tmbank OR karnatakabank OR bankofindia OR centralbankofindia OR ucobank OR mahabank OR aubank OR bandhanbank OR dhanbank OR bank.in)";

function start() {
  ScriptApp.getProjectTriggers().forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger("send").timeBased().everyMinutes(5).create();
  send();
}
function send() {
  const store = PropertiesService.getScriptProperties(), done = JSON.parse(store.getProperty("done") || "[]");
  GmailApp.search(BANKS + " newer_than:3d", 0, 50).forEach((thread) => thread.getMessages().forEach((m) => {
    if (done.includes(m.getId()) || Date.now() - m.getDate().getTime() > 3 * 864e5) return;
    const raw = m.getRawContent();
    if (raw.length < 1400000) {
      const r = UrlFetchApp.fetch(APP + "/mail", { method: "post", contentType: "message/rfc822", payload: raw, headers: { Authorization: "Bearer " + CODE }, muteHttpExceptions: true, followRedirects: false });
      if (r.getResponseCode() !== 200) throw new Error("The app answered " + r.getResponseCode() + ". Check APP and CODE.");
      console.log(m.getSubject() + ": " + r.getContentText());
    }
    done.push(m.getId());
    store.setProperty("done", JSON.stringify(done.slice(-300)));
  }));
}
