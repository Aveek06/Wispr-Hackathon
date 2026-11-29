// Renders launch/video.html to stills or to an mp4.
//   node launch/render.cjs stills <outDir> <t1,t2,...>
//   node launch/render.cjs video <out.mp4> [audio.wav]
// Every frame is drawn by window.renderFrame(t), so the output is the same every run.
const puppeteer = require("puppeteer");
const { spawn } = require("child_process");
const fs = require("fs");
const http = require("http");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const FPS = 30;
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json", ".mp3": "audio/mpeg" };

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const url = decodeURIComponent(req.url.split("?")[0]);
      const candidates = url.startsWith("/content/")
        ? [path.join(ROOT, url)]
        : [path.join(__dirname, url), path.join(ROOT, "frontend", url)];
      const file = candidates.find((f) => f.startsWith(ROOT) && fs.existsSync(f) && fs.statSync(f).isFile());
      if (!file) { res.writeHead(404).end("not found"); return; }
      res.writeHead(200, { "Content-Type": MIME[path.extname(file)] || "application/octet-stream" });
      fs.createReadStream(file).pipe(res);
    });
    server.listen(0, "127.0.0.1", () => resolve(server));
  });
}

async function open(server) {
  const browser = await puppeteer.launch({ headless: true, args: ["--no-sandbox", "--disable-setuid-sandbox", "--font-render-hinting=none"] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`http://127.0.0.1:${server.address().port}/video.html`, { waitUntil: "networkidle0" });
  await page.waitForFunction("window.__ready === true", { timeout: 30000 });
  return { browser, page, errors };
}

const settle = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

async function frame(page, t) {
  await page.evaluate((x) => window.renderFrame(x), t);
  await settle(page);
}

(async () => {
  const [mode, out, extra] = process.argv.slice(2);
  const server = await startServer();
  const { browser, page, errors } = await open(server);

  if (mode === "stills") {
    fs.mkdirSync(out, { recursive: true });
    for (const t of extra.split(",").map(Number)) {
      await frame(page, t);
      await page.screenshot({ path: path.join(out, `t${t.toFixed(2).padStart(5, "0")}.png`) });
      console.log("still", t);
    }
  } else if (mode === "video") {
    fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
    const poster = await page.evaluate(() => window.__poster);
    const end = await page.evaluate(() => window.__end);
    const total = Math.round(end * FPS);
    const args = ["-y", "-f", "image2pipe", "-framerate", String(FPS), "-i", "-"];
    if (extra) args.push("-i", extra);
    args.push("-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "17", "-preset", "medium", "-r", String(FPS));
    if (extra) args.push("-c:a", "aac", "-b:a", "192k", "-shortest");
    args.push("-movflags", "+faststart", out);
    const ff = spawn("ffmpeg", args, { stdio: ["pipe", "inherit", "inherit"] });
    const done = new Promise((resolve, reject) => { ff.on("close", (c) => (c === 0 ? resolve() : reject(new Error("ffmpeg exited " + c)))); });
    for (let i = 0; i < total; i += 1) {
      // frame 0 is the strongest settled frame, so every platform's thumbnail is postable
      await frame(page, i === 0 ? poster : i / FPS);
      const png = await page.screenshot({ type: "png" });
      if (!ff.stdin.write(png)) await new Promise((r) => ff.stdin.once("drain", r));
      if (i % 60 === 0) console.log(`frame ${i}/${total}`);
    }
    ff.stdin.end();
    await done;
    // the poster as a still
    await frame(page, poster);
    await page.screenshot({ path: out.replace(/\.mp4$/, ".jpg"), type: "jpeg", quality: 92 });
  } else {
    throw new Error("usage: render.cjs stills|video ...");
  }

  console.log(errors.length ? "page errors:\n" + errors.join("\n") : "no page errors");
  await browser.close();
  server.close();
})().catch((e) => { console.error("FAILED", e); process.exit(1); });
