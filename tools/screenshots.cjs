// Dev tool: screenshots of every screen, used by the "UI screenshots" GitHub Action.
// Usage: node tools/screenshots.cjs <outDir> [baseUrl]
const puppeteer = require("puppeteer");
const fs = require("fs");

const outDir = process.argv[2] || "shots";
const base = process.argv[3] || "http://127.0.0.1:3000";
fs.mkdirSync(outDir, { recursive: true });

const SCAM = { verdict: "scam", scam_type: "kyc_account_block", evidence: ["asks_otp", "urgency"], bank_reminder: false };
const UNSURE = { verdict: "unsure", scam_type: null, evidence: [], bank_reminder: false };
const SAFE = { verdict: "safe", scam_type: null, evidence: [], bank_reminder: true };

(async () => {
  const browser = await puppeteer.launch({ headless: true, args: ["--no-sandbox", "--disable-setuid-sandbox"] });
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text()); });

  const snap = async (name) => {
    await new Promise((r) => setTimeout(r, 300));
    await page.screenshot({ path: `${outDir}/${name}.png`, fullPage: true });
    console.log("shot", name);
  };
  const run = (fn, ...args) => page.evaluate(fn, ...args);

  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  await page.goto(base, { waitUntil: "networkidle0" });
  await run(() => { try { localStorage.clear(); } catch (e) { /* ignore */ } });
  await page.reload({ waitUntil: "networkidle0" });
  await snap("01-lang");

  await run(() => { setLang("en"); goHome(); });
  await snap("02-home-en");
  await run(() => { setLang("hi"); goHome(); });
  await snap("03-home-hi");

  await run(() => { setLang("en"); show("listen"); setLevel(document.getElementById("level-fill"), document.querySelector('[data-screen="listen"] .level'), 0.55); });
  await snap("04-listen");
  await run(() => { document.getElementById("confirm-text").textContent = "Bank se call aaya tha, bol rahe hain mera account band ho jayega, SMS wala code maanga."; show("confirm"); });
  await snap("05-confirm");
  await run(() => showTriage());
  await snap("06-triage");
  await run(() => show("checking"));
  await snap("07-checking");
  await run((d) => renderResult(d), SCAM);
  await snap("08-result-scam");
  await run((d) => renderResult(d), UNSURE);
  await snap("09-result-unsure");
  await run((d) => renderResult(d), SAFE);
  await snap("10-result-safe");
  await run(() => showError(line("err_noise")));
  await snap("11-error");
  await run(() => showTextBox());
  await snap("12-textbox");
  await run(() => startEmergency());
  await snap("13-emerg-given");
  await run(() => renderStep(1));
  await snap("14-emerg-bank");
  await run(() => { emergency.answers = { given: "both", bank: "State Bank of India", amount: 50000, when: "now", utr: "123456789012", scammer: "9876543210" }; showScript(); });
  await snap("15-script");

  await run(() => { setLang("hi"); });
  await run((d) => renderResult(d), SCAM);
  await snap("16-result-scam-hi");
  await run((d) => renderResult(d), SAFE);
  await snap("17-result-safe-hi");
  await run(() => showScript());
  await snap("18-script-hi");

  await page.setViewport({ width: 360, height: 640, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  await run(() => { setLang("en"); goHome(); });
  await snap("19-home-small");
  await run((d) => renderResult(d), SCAM);
  await snap("20-result-scam-small");

  await page.setViewport({ width: 1280, height: 800, deviceScaleFactor: 1 });
  await run(() => goHome());
  await snap("21-home-desktop");

  fs.writeFileSync(`${outDir}/errors.txt`, errors.join("\n") || "no console or page errors");
  console.log(errors.length ? errors.join("\n") : "no console or page errors");
  await browser.close();
})().catch((e) => { console.error("FAILED", e); process.exit(1); });
