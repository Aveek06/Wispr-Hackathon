"use strict";

/* ScamChecker frontend. Every word users see or hear comes from /content/<lang>.json. */

const CONFIG = {
  FLOW_WS: "wss://platform-api.wisprflow.ai/api/v1/dash/client_ws",
  DICTIONARY: ["OTP", "UPI", "KYC", "AnyDesk", "1930"],
  SILENCE_MS: 4000,
  MAX_MS: 90000,
  FLOW_FINAL_TIMEOUT_MS: 8000,
  FLOW_OPEN_TIMEOUT_MS: 5000,
  CHECK_TIMEOUT_MS: 11000,
  IMAGE_CHECK_TIMEOUT_MS: 22000,
  IMAGE_MAX_SIDE: 1600,
  IMAGE_QUALITY: 0.85,
  MIN_WORDS: 3,
  TRIAGE_WORDS: 8,
  SAMPLE_RATE: 16000,
  VOICE_RMS: 0.012,
  // Flow's docs are unclear whether each packet is raw PCM or a WAV file. Add ?flowwav=1 to try WAV.
  WRAP_WAV: new URLSearchParams(location.search).has("flowwav"),
};

const state = {
  lang: "en",
  content: { en: {}, hi: {} },
  failures: 0,
  transcript: "",
  speakToken: 0,
  ctl: null,
  resultLines: [],
};

const $ = (id) => document.getElementById(id);
const coded = (code) => Object.assign(new Error(code), { code });

/* ---------- content ---------- */

async function loadContent() {
  const [en, hi] = await Promise.all(["en", "hi"].map((l) => fetch(`/content/${l}.json`).then((r) => r.json())));
  state.content = { en, hi };
}

function fill(template, vars) {
  const withOptionals = template.replace(/\[([^\[\]]*)\]/g, (_, segment) => {
    const names = [...segment.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
    return names.every((n) => vars[n] !== undefined && vars[n] !== "") ? segment : "";
  });
  return withOptionals.replace(/\{(\w+)\}/g, (_, n) => (vars[n] === undefined ? "" : String(vars[n])));
}

function tIn(lang, id, vars = {}) {
  const entry = state.content[lang][id] || state.content.en[id];
  return entry ? fill(entry.text, vars) : id;
}
const t = (id, vars) => tIn(state.lang, id, vars);
const hasLine = (id) => Boolean(state.content[state.lang][id] || state.content.en[id]);

/** A line to show and say. `speak` overrides the spoken form (e.g. digits read one by one). */
function line(id, vars = {}, speakVars = null) {
  return { id, vars, text: t(id, vars), speak: speakVars ? t(id, speakVars) : null };
}

function applyStaticText() {
  document.querySelectorAll("[data-i18n]").forEach((el) => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => { el.placeholder = t(el.dataset.i18nPlaceholder); });
  const other = state.lang === "hi" ? "en" : "hi";
  $("btn-switch-lang").textContent = tIn(other, other === "hi" ? "lang_hi" : "lang_en");
  $("btn-switch-lang").lang = other; // so a screen reader says it in the other language's voice
}

function setLang(lang) {
  state.lang = lang;
  document.documentElement.lang = lang;
  applyStaticText();
  try { localStorage.setItem("lang", lang); } catch (e) { /* storage is only a convenience */ }
}

/* ---------- screens ---------- */

function show(name) {
  document.querySelectorAll("[data-screen]").forEach((s) => { s.hidden = s.dataset.screen !== name; });
  document.body.dataset.view = name;
  window.scrollTo(0, 0);
  // A screen reader follows focus, so move it to the new screen's title and it reads what changed.
  const title = document.querySelector(`[data-screen="${name}"] [data-focus]`);
  if (title) {
    title.tabIndex = -1;
    title.focus({ preventScroll: true });
  }
}

let bannerTimer = null;
function showBanner(text, ms = 8000) {
  const el = $("banner");
  el.textContent = text;
  el.hidden = false;
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => { el.hidden = true; }, ms);
}
function hideBanner() { clearTimeout(bannerTimer); $("banner").hidden = true; }

/* ---------- speech out: mp3 if it exists, else browser text to speech ---------- */

const audioAvailable = new Map();
let currentAudio = null;
let resolveAudio = null;
let voices = [];

if ("speechSynthesis" in window) {
  voices = speechSynthesis.getVoices();
  speechSynthesis.onvoiceschanged = () => { voices = speechSynthesis.getVoices(); };
}

function cancelSpeech() {
  state.speakToken += 1;
  if ("speechSynthesis" in window) speechSynthesis.cancel();
  if (currentAudio) { currentAudio.pause(); currentAudio = null; }
  if (resolveAudio) { resolveAudio(true); resolveAudio = null; }
}

function pickVoice(tag) {
  const base = tag.split("-")[0].toLowerCase();
  return voices.find((v) => v.lang.replace("_", "-").toLowerCase() === tag.toLowerCase())
    || voices.find((v) => v.lang.toLowerCase().startsWith(base));
}

function speakTTS(text, rate) {
  return new Promise((resolve) => {
    if (!("speechSynthesis" in window) || !text) { resolve(); return; }
    const utterance = new SpeechSynthesisUtterance(text);
    const tag = /[ऀ-ॿ]/.test(text) || state.lang === "hi" ? "hi-IN" : "en-IN";
    utterance.lang = tag;
    const voice = pickVoice(tag);
    if (voice) utterance.voice = voice;
    utterance.rate = rate;
    const guard = setTimeout(resolve, Math.max(4000, (text.length * 180) / rate));
    const finish = () => { clearTimeout(guard); resolve(); };
    utterance.onend = finish;
    utterance.onerror = finish;
    speechSynthesis.speak(utterance);
  });
}

function tryMp3(id, rate) {
  const key = `${state.lang}/${id}`;
  if (audioAvailable.get(key) === false) return Promise.resolve(false);
  return new Promise((resolve) => {
    const audio = new Audio(`/content/audio/${key}.mp3`);
    audio.playbackRate = rate;
    let settled = false;
    const settle = (played, missing) => {
      if (settled) return;
      settled = true;
      if (missing) audioAvailable.set(key, false);
      if (played) audioAvailable.set(key, true);
      if (currentAudio === audio) currentAudio = null;
      resolveAudio = null;
      resolve(played);
    };
    audio.onerror = () => settle(false, true);
    audio.onended = () => settle(true, false);
    resolveAudio = () => settle(true, false);
    currentAudio = audio;
    audio.play().catch(() => settle(false, false));
  });
}

async function playLine(item, rate, token) {
  const isStatic = item.id && Object.keys(item.vars || {}).length === 0 && !item.speak;
  if (isStatic && (await tryMp3(item.id, rate))) return;
  if (token !== state.speakToken) return;
  await speakTTS(item.speak || item.text, rate);
}

/** Say lines one after another. Resolves true if it ran to the end without being cancelled. */
async function speakSeq(lines, { rate = 1 } = {}) {
  cancelSpeech();
  const token = state.speakToken;
  for (const item of lines) {
    if (token !== state.speakToken) return false;
    await playLine(item, rate, token);
  }
  return token === state.speakToken;
}

function setText(el, item) { el.textContent = item.text; }

/* ---------- navigation ---------- */

function goHome() {
  cancelSpeech();
  hideBanner();
  state.failures = 0;
  applyStaticText();
  show("home");
  speakSeq([line("home_prompt")]);
}

function showLanguageChoice() {
  $("lang-title-hi").textContent = tIn("hi", "first_launch_title");
  $("lang-title-en").textContent = tIn("en", "first_launch_title");
  $("btn-lang-hi").textContent = tIn("hi", "lang_hi");
  $("btn-lang-en").textContent = tIn("en", "lang_en");
  show("lang");
}

function showError(item, { then = null } = {}) {
  cancelSpeech();
  setText($("error-text"), item);
  show("error");
  speakSeq([item]).then((completed) => { if (completed && then) then(); });
}

function showTextBox() {
  cancelSpeech();
  $("text-input").value = "";
  show("text");
  speakSeq([line("textbox_prompt")]);
  $("text-input").focus();
}

/* ---------- speech in ---------- */

const wordCount = (text) => (text.trim() ? text.trim().split(/\s+/).length : 0);

function newCtl() {
  return {
    stopped: false,
    onStop: null,
    stop() {
      if (this.stopped) return;
      this.stopped = true;
      if (this.onStop) this.onStop();
    },
  };
}

function rmsOf(samples) {
  let sum = 0;
  for (let i = 0; i < samples.length; i += 1) sum += samples[i] * samples[i];
  return Math.sqrt(sum / samples.length);
}

function int16ToBase64(int16) {
  const bytes = new Uint8Array(int16.buffer, int16.byteOffset, int16.byteLength);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

function wrapWav(int16) {
  const dataBytes = int16.byteLength;
  const buffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buffer);
  const write = (offset, text) => { for (let i = 0; i < text.length; i += 1) view.setUint8(offset + i, text.charCodeAt(i)); };
  write(0, "RIFF"); view.setUint32(4, 36 + dataBytes, true); write(8, "WAVE"); write(12, "fmt ");
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, CONFIG.SAMPLE_RATE, true); view.setUint32(28, CONFIG.SAMPLE_RATE * 2, true);
  view.setUint16(32, 2, true); view.setUint16(34, 16, true); write(36, "data"); view.setUint32(40, dataBytes, true);
  new Uint8Array(buffer, 44).set(new Uint8Array(int16.buffer, int16.byteOffset, int16.byteLength));
  return new Uint8Array(buffer);
}

function packetBase64(int16) {
  if (!CONFIG.WRAP_WAV) return int16ToBase64(int16);
  const wav = wrapWav(int16);
  let binary = "";
  for (let i = 0; i < wav.length; i += 0x8000) binary += String.fromCharCode.apply(null, wav.subarray(i, i + 0x8000));
  return btoa(binary);
}

/** Wispr Flow over WebSocket: mono 16 kHz 16-bit PCM in equal 1 second packets, then commit. */
async function listenFlow(ctl, onLevel) {
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
  } catch (e) {
    throw coded("mic_denied");
  }
  let audioCtx = null;
  let workletNode = null;
  const stopCapture = () => {
    stream.getTracks().forEach((track) => track.stop());
    try { if (workletNode) workletNode.disconnect(); } catch (e) { /* already gone */ }
    try { if (audioCtx) audioCtx.close(); } catch (e) { /* already closed */ }
    audioCtx = null;
    workletNode = null;
  };

  let accessToken;
  try {
    const res = await fetch("/api/flow-token", { method: "POST" });
    if (res.status === 503) throw coded("key_not_set_flow");
    if (!res.ok) throw coded("flow_down");
    accessToken = (await res.json()).access_token;
    if (!accessToken) throw coded("flow_down");
  } catch (e) {
    stopCapture();
    throw e.code ? e : coded("flow_down");
  }

  return new Promise((resolve, reject) => {
    let authed = false;
    let finished = false;
    let committed = false;
    let sent = 0;
    let lastText = "";
    let detected = "";
    const queue = [];
    const ws = new WebSocket(`${CONFIG.FLOW_WS}?client_key=Bearer%20${encodeURIComponent(accessToken)}`);
    let finalTimer = null;
    const openTimer = setTimeout(() => { if (!authed) fail("flow_down"); }, CONFIG.FLOW_OPEN_TIMEOUT_MS);

    const cleanup = () => { clearTimeout(openTimer); clearTimeout(finalTimer); stopCapture(); try { ws.close(); } catch (e) { /* closed */ } };
    const fail = (code) => { if (finished) return; finished = true; cleanup(); reject(coded(code)); };
    const done = () => { if (finished) return; finished = true; cleanup(); resolve({ text: lastText.trim(), detected }); };
    const send = (payload) => {
      const message = JSON.stringify(payload);
      if (authed) ws.send(message); else queue.push(message);
    };

    ws.onopen = () => ws.send(JSON.stringify({
      type: "auth",
      access_token: accessToken,
      language: ["hi", "en"],
      context: { dictionary_context: CONFIG.DICTIONARY },
    }));
    ws.onmessage = (event) => {
      let msg;
      try { msg = JSON.parse(event.data); } catch (e) { return; }
      if (msg.status === "auth") {
        authed = true;
        clearTimeout(openTimer);
        queue.splice(0).forEach((m) => ws.send(m));
      } else if (msg.status === "text") {
        if (msg.body && msg.body.text) lastText = msg.body.text;
        if (msg.body && msg.body.detected_language) detected = msg.body.detected_language;
        if (msg.final) done();
      } else if (msg.status === "error") {
        fail("flow_down");
      }
    };
    ws.onerror = () => fail("flow_down");
    ws.onclose = () => {
      if (finished) return;
      if (committed && lastText) done(); else fail("flow_down");
    };

    const CHUNK = CONFIG.SAMPLE_RATE;
    let buffer = new Int16Array(CHUNK);
    let fillCount = 0;
    let volumeSum = 0;
    let volumeBlocks = 0;

    const sendChunk = () => {
      const volume = volumeBlocks ? volumeSum / volumeBlocks : 0;
      send({
        type: "append",
        position: sent,
        audio_packets: {
          packets: [packetBase64(buffer)],
          volumes: [volume],
          packet_duration: 1,
          audio_encoding: "wav",
          byte_encoding: "base64",
        },
      });
      sent += 1;
      buffer = new Int16Array(CHUNK);
      fillCount = 0;
      volumeSum = 0;
      volumeBlocks = 0;
    };

    const pushSamples = (samples) => {
      for (let i = 0; i < samples.length; i += 1) {
        const s = Math.max(-1, Math.min(1, samples[i]));
        buffer[fillCount] = s < 0 ? s * 0x8000 : s * 0x7fff;
        fillCount += 1;
        if (fillCount === CHUNK) sendChunk();
      }
    };

    const finishRecording = () => {
      if (finished || committed) return;
      stopCapture();
      if (fillCount > 0) sendChunk();
      committed = true;
      send({ type: "commit", total_packets: sent });
      finalTimer = setTimeout(() => fail("flow_timeout"), CONFIG.FLOW_FINAL_TIMEOUT_MS);
    };
    ctl.onStop = finishRecording;

    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    try {
      try { audioCtx = new AudioContextClass({ sampleRate: CONFIG.SAMPLE_RATE }); } catch (e) { audioCtx = new AudioContextClass(); }
      const ratio = audioCtx.sampleRate / CONFIG.SAMPLE_RATE;
      const resampling = Math.abs(ratio - 1) > 0.001;
      let carry = null;
      let pos = 0;
      const resample = (input) => {
        if (!resampling) return input;
        const data = carry === null ? input : Float32Array.from([carry, ...input]);
        const out = [];
        while (pos + 1 < data.length) {
          const i = Math.floor(pos);
          const frac = pos - i;
          out.push(data[i] * (1 - frac) + data[i + 1] * frac);
          pos += ratio;
        }
        carry = data[data.length - 1];
        pos -= data.length - 1;
        return Float32Array.from(out);
      };

      audioCtx.audioWorklet.addModule("/pcm-worklet.js").then(() => {
        if (finished || committed || !audioCtx) { stopCapture(); return; }
        const source = audioCtx.createMediaStreamSource(stream);
        workletNode = new AudioWorkletNode(audioCtx, "pcm-capture");
        const mute = audioCtx.createGain();
        mute.gain.value = 0;
        source.connect(workletNode);
        workletNode.connect(mute);
        mute.connect(audioCtx.destination);

        const startedAt = performance.now();
        let lastVoice = startedAt;
        workletNode.port.onmessage = (event) => {
          if (finished || committed) return;
          const block = event.data;
          const rms = rmsOf(block);
          onLevel(Math.min(1, rms * 10));
          const now = performance.now();
          if (rms > CONFIG.VOICE_RMS) lastVoice = now;
          volumeSum += rms;
          volumeBlocks += 1;
          pushSamples(resample(block));
          if (now - lastVoice > CONFIG.SILENCE_MS || now - startedAt > CONFIG.MAX_MS) ctl.stop();
        };
        if (ctl.stopped) finishRecording();
      }).catch(() => fail("flow_down"));
    } catch (e) {
      fail("flow_down");
    }
  });
}

/** Fallback: the browser's own speech recognition. */
function listenBrowser(ctl, onLevel) {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Recognition) return Promise.reject(coded("no_stt"));
  return new Promise((resolve, reject) => {
    const recognition = new Recognition();
    recognition.lang = state.lang === "hi" ? "hi-IN" : "en-IN";
    recognition.continuous = true;
    recognition.interimResults = true;
    let finalText = "";
    let interim = "";
    let settled = false;
    let silenceTimer = null;
    let maxTimer = null;

    const settle = (fn) => { if (settled) return; settled = true; clearTimeout(silenceTimer); clearTimeout(maxTimer); fn(); };
    const bump = () => { clearTimeout(silenceTimer); silenceTimer = setTimeout(() => ctl.stop(), CONFIG.SILENCE_MS); };

    recognition.onresult = (event) => {
      interim = "";
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i];
        if (result.isFinal) finalText += ` ${result[0].transcript}`; else interim += result[0].transcript;
      }
      bump();
    };
    recognition.onerror = (event) => {
      if (event.error === "not-allowed" || event.error === "service-not-allowed") settle(() => reject(coded("mic_denied")));
      else if (event.error !== "no-speech" && event.error !== "aborted") settle(() => reject(coded("no_stt")));
    };
    recognition.onend = () => settle(() => resolve({ text: `${finalText} ${interim}`.trim(), detected: "" }));
    ctl.onStop = () => { try { recognition.stop(); } catch (e) { /* not started */ } };
    maxTimer = setTimeout(() => ctl.stop(), CONFIG.MAX_MS);
    onLevel(null);
    try { recognition.start(); } catch (e) { settle(() => reject(coded("no_stt"))); return; }
    bump();
    if (ctl.stopped) ctl.onStop();
  });
}

/** Flow first; if Flow is down, not set up, or slow, fall back to browser recognition, then the text box. */
async function captureTranscript(onLevel) {
  let ctl = newCtl();
  state.ctl = ctl;
  try {
    return await listenFlow(ctl, onLevel);
  } catch (e) {
    if (e.code === "mic_denied") throw e;
    if (e.code === "key_not_set_flow") showBanner(t("key_not_set_flow"));
    ctl = newCtl();
    state.ctl = ctl;
    try {
      return await listenBrowser(ctl, onLevel);
    } catch (e2) {
      if (e2.code === "mic_denied") throw e2;
      throw coded("text_box");
    }
  }
}

/* ---------- S2 listening, S3 confirm, S5 triage ---------- */

/* The wrapper carries --level (0 to 1); the stylesheet turns it into a growing ring or a filling bar. */
function setLevel(fillEl, wrapEl, value) {
  if (value === null) { wrapEl.classList.add("indeterminate"); return; }
  wrapEl.classList.remove("indeterminate");
  wrapEl.style.setProperty("--level", String(Math.max(0, Math.min(1, value))));
}

async function startListening() {
  cancelSpeech();
  show("listen");
  const wrap = document.querySelector('[data-screen="listen"] .level');
  setLevel($("level-fill"), wrap, 0);
  let result;
  try {
    result = await captureTranscript((v) => setLevel($("level-fill"), wrap, v));
  } catch (e) {
    if (e.code === "mic_denied") { showError(line("mic_denied")); return; }
    showTextBox();
    return;
  }
  const text = (result.text || "").replace(/\s+/g, " ").trim();
  if (wordCount(text) < CONFIG.MIN_WORDS) { retryAfter("err_noise"); return; }
  state.transcript = text;
  showConfirm(text);
}

function retryAfter(errorId) {
  state.failures += 1;
  if (state.failures >= 2) { showTextBox(); return; }
  showError(line(errorId), { then: startListening });
}

function showConfirm(text) {
  $("confirm-text").textContent = text;
  show("confirm");
  speakSeq([{ id: null, vars: {}, text }, line("confirm_question")]);
}

function showTriage() {
  show("triage");
  speakSeq([line("triage_question")]);
}

/* ---------- checking and S4 result ---------- */

const doCheck = (text, inputType, triage = null) =>
  runCheckRequest("/api/check", { text, input_type: inputType, triage }, CONFIG.CHECK_TIMEOUT_MS);

/** The picture is shrunk in the browser, sent once, and never stored. */
async function fileToJpegBase64(file) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, CONFIG.IMAGE_MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const canvasCtx = canvas.getContext("2d");
  canvasCtx.fillStyle = "white";
  canvasCtx.fillRect(0, 0, canvas.width, canvas.height);
  canvasCtx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  if (bitmap.close) bitmap.close();
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", CONFIG.IMAGE_QUALITY));
  if (!blob) throw new Error("no image");
  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
  return String(dataUrl).split(",")[1];
}

async function handleScreenshot(file) {
  if (!file) return;
  let image;
  try {
    image = await fileToJpegBase64(file);
  } catch (e) {
    showError(line("err_image_unreadable"));
    return;
  }
  runCheckRequest("/api/check-image", { image }, CONFIG.IMAGE_CHECK_TIMEOUT_MS);
}

async function runCheckRequest(url, payload, timeoutMs) {
  show("checking");
  speakSeq([line("check_loading")]);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let data;
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    data = res.ok ? await res.json() : { status: "err_model" };
  } catch (e) {
    data = { status: "err_model" };
  } finally {
    clearTimeout(timer);
  }
  renderOutcome(data);
}

function renderOutcome(data) {
  if (data.status === "ok") { renderResult(data); return; }
  const known = ["err_language", "err_spoken_link", "key_not_set_llm", "err_image_unreadable", "err_off_topic"];
  showError(line(known.includes(data.status) ? data.status : "err_model"));
}

/* Each verdict has its own shape as well as its colour, so it reads without telling red from green. */
const VERDICT_ICONS = {
  scam: '<svg viewBox="0 0 64 64"><path d="M32 6 54 14v16c0 14-10 24-22 28C20 54 10 44 10 30V14z"/><path d="M23 23l18 18M41 23 23 41"/></svg>',
  unsure: '<svg viewBox="0 0 64 64"><path d="M32 6 54 14v16c0 14-10 24-22 28C20 54 10 44 10 30V14z"/><path d="M24 25c0-5 4-8 8-8s8 3 8 7c0 4-4 5-7 7-1 1-1 3-1 5"/><path d="M32 44v.5"/></svg>',
  safe: '<svg viewBox="0 0 64 64"><path d="M32 6 54 14v16c0 14-10 24-22 28C20 54 10 44 10 30V14z"/><path d="M22 32l7 7 14-15"/></svg>',
};

function renderResult(data) {
  const verdict = data.verdict;
  const section = document.querySelector('[data-screen="result"]');
  section.className = `screen screen-result verdict-${verdict}`;
  $("result-icon").innerHTML = VERDICT_ICONS[verdict] || "";

  const headline = line(`result_${verdict}_headline`);
  const reasons = (data.evidence || []).slice(0, 2).map((e) => line(`reason_${e}`));
  let actionId = "action_unsure";
  if (verdict === "scam") actionId = hasLine(`action_${data.scam_type}`) ? `action_${data.scam_type}` : "action_other";
  if (verdict === "safe") actionId = "action_safe";
  const action = line(actionId);
  const reminder = data.bank_reminder ? line("safe_bank_reminder") : null;

  setText($("result-headline"), headline);
  const list = $("result-reasons");
  list.replaceChildren(...reasons.map((r) => Object.assign(document.createElement("li"), { textContent: r.text })));
  setText($("result-action"), action);
  $("result-reminder").textContent = reminder ? reminder.text : "";
  $("btn-result-family").hidden = verdict !== "scam";

  state.resultLines = [headline, ...reasons, action, ...(reminder ? [reminder] : [])];
  show("result");
  speakSeq(state.resultLines);
}

async function shareText(text) {
  try {
    if (navigator.share) { await navigator.share({ text }); return; }
  } catch (e) {
    if (e && e.name === "AbortError") return;
  }
  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
}

/* ---------- number parsing for the emergency flow ---------- */

const DEVANAGARI_DIGITS = "०१२३४५६७८९";
const asciiDigits = (s) => s.replace(/[०-९]/g, (d) => String(DEVANAGARI_DIGITS.indexOf(d)));

const DIGIT_WORDS = {
  zero: 0, shunya: 0, "शून्य": 0, one: 1, ek: 1, "एक": 1, two: 2, do: 2, "दो": 2, three: 3, teen: 3, "तीन": 3,
  four: 4, char: 4, chaar: 4, "चार": 4, five: 5, paanch: 5, panch: 5, "पाँच": 5, "पांच": 5,
  six: 6, chhe: 6, chhah: 6, che: 6, "छह": 6, "छः": 6, "छ": 6, seven: 7, saat: 7, "सात": 7,
  eight: 8, aath: 8, "आठ": 8, nine: 9, nau: 9, "नौ": 9,
};

const NUMBER_WORDS = {
  ...DIGIT_WORDS,
  ten: 10, das: 10, "दस": 10, eleven: 11, gyarah: 11, "ग्यारह": 11, twelve: 12, barah: 12, "बारह": 12,
  thirteen: 13, terah: 13, "तेरह": 13, fourteen: 14, chaudah: 14, "चौदह": 14, fifteen: 15, pandrah: 15, "पंद्रह": 15,
  sixteen: 16, solah: 16, "सोलह": 16, seventeen: 17, satrah: 17, "सत्रह": 17, eighteen: 18, atharah: 18, "अठारह": 18,
  nineteen: 19, unnis: 19, "उन्नीस": 19, twenty: 20, bees: 20, "बीस": 20, "twenty-five": 25, pachchis: 25, pachis: 25, "पच्चीस": 25,
  thirty: 30, tees: 30, "तीस": 30, forty: 40, chalis: 40, "चालीस": 40, fifty: 50, pachaas: 50, pachas: 50, "पचास": 50,
  sixty: 60, saath: 60, "साठ": 60, seventy: 70, sattar: 70, "सत्तर": 70, eighty: 80, assi: 80, "अस्सी": 80, ninety: 90, nabbe: 90, "नब्बे": 90,
};

const MULTIPLIERS = {
  crore: 1e7, "करोड़": 1e7, "करोड": 1e7, karod: 1e7, lakh: 1e5, lakhs: 1e5, lac: 1e5, "लाख": 1e5,
  hazaar: 1e3, hazar: 1e3, hajar: 1e3, thousand: 1e3, "हज़ार": 1e3, "हजार": 1e3,
};
const HUNDRED = new Set(["sau", "hundred", "सौ"]);

function parseAmount(raw) {
  const text = asciiDigits(raw.toLowerCase()).replace(/₹|rs\.?|rupees?|rupaye|रुपये|रुपए/g, " ").replace(/(\d),(?=\d)/g, "$1");
  let total = 0;
  let current = 0;
  let seen = false;
  for (const token of text.split(/[\s]+/).filter(Boolean)) {
    const suffixed = token.match(/^(\d+(?:\.\d+)?)(k|l|lakh|cr)$/);
    if (/^\d+(?:\.\d+)?$/.test(token)) { current += parseFloat(token); seen = true; }
    else if (suffixed) {
      const mult = { k: 1e3, l: 1e5, lakh: 1e5, cr: 1e7 }[suffixed[2]];
      total += parseFloat(suffixed[1]) * mult; seen = true;
    } else if (token in NUMBER_WORDS) { current += NUMBER_WORDS[token]; seen = true; }
    else if (token in MULTIPLIERS) { total += (current || 1) * MULTIPLIERS[token]; current = 0; seen = true; }
    else if (HUNDRED.has(token)) { current = (current || 1) * 100; seen = true; }
  }
  total += current;
  return seen && total > 0 ? Math.round(total) : null;
}

function parseDigits(raw) {
  let digits = "";
  for (const token of asciiDigits(raw.toLowerCase()).split(/[\s,.\-]+/).filter(Boolean)) {
    if (/^\d+$/.test(token)) digits += token;
    else if (token in DIGIT_WORDS) digits += String(DIGIT_WORDS[token]);
  }
  return digits;
}

const formatAmount = (n) => n.toLocaleString("en-IN");
const spaceDigits = (s) => s.replace(/\d/g, (d) => `${d} `).replace(/\s+/g, " ").trim();

function normalizeScammer(raw) {
  const s = raw.trim().replace(/\s+(?:at the rate|at)\s+/i, "@");
  if (s.includes("@")) return s.replace(/\s+/g, "").toLowerCase();
  const digits = parseDigits(s);
  return digits.length >= 8 ? digits : s;
}

/* ---------- S6 emergency ---------- */

const EMERGENCY_STEPS = [
  { key: "given", q: "q_given", type: "options", options: [["otp", "opt_given_otp"], ["money", "opt_given_money"], ["both", "opt_given_both"], ["app", "opt_given_app"]] },
  { key: "bank", q: "q_bank", type: "text" },
  { key: "amount", q: "q_amount", type: "amount" },
  { key: "when", q: "q_when", type: "options", options: [["now", "when_now"], ["today", "when_today"], ["earlier", "when_earlier"]] },
  { key: "utr", q: "q_txn", type: "utr" },
  { key: "scammer", q: "q_scammer", type: "scammer" },
];
const emergency = { index: 0, answers: {}, listening: false, lines: [] };

function startEmergency() {
  cancelSpeech();
  emergency.answers = {};
  show("emerg");
  renderStep(0, true);
}

function setEmergencyPanels({ options = false, answer = false, confirm = false, nav = false }) {
  $("emerg-options").hidden = !options;
  $("emerg-answer").hidden = !answer;
  $("emerg-confirm").hidden = !confirm;
  $("emerg-nav").hidden = !nav;
}

function renderStep(index, withIntro = false) {
  emergency.index = index;
  if (index >= EMERGENCY_STEPS.length) { showScript(); return; }
  const step = EMERGENCY_STEPS[index];
  const question = line(step.q);
  setText($("emerg-question"), question);
  $("emerg-step-label").textContent = t("step_of", { n: index + 1, total: EMERGENCY_STEPS.length });
  $("emerg-steps").replaceChildren(...EMERGENCY_STEPS.map((_, i) => Object.assign(document.createElement("span"), { className: i <= index ? "done" : "" })));
  $("emerg-input").value = "";
  $("emerg-level-wrap").hidden = true;
  resetEmergencySpeakButton();

  if (step.type === "options") {
    setEmergencyPanels({ options: true, nav: false });
    const holder = $("emerg-options");
    holder.replaceChildren(...step.options.map(([value, id]) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "btn";
      button.textContent = t(id);
      button.addEventListener("click", () => { emergency.answers[step.key] = value; renderStep(index + 1); });
      return button;
    }));
    const skip = document.createElement("button");
    skip.type = "button";
    skip.className = "btn btn-quiet";
    skip.textContent = t("btn_skip");
    skip.addEventListener("click", () => renderStep(index + 1));
    holder.appendChild(skip);
  } else {
    $("emerg-input").inputMode = step.type === "utr" ? "numeric" : "text";
    setEmergencyPanels({ answer: true, nav: true });
  }
  speakSeq([...(withIntro ? [line("emergency_intro")] : []), question]);
}

function resetEmergencySpeakButton() {
  emergency.listening = false;
  const label = $("btn-emerg-speak").querySelector("span");
  label.textContent = t("home_speak");
}

async function emergencySpeak() {
  if (emergency.listening) { if (state.ctl) state.ctl.stop(); return; }
  cancelSpeech();
  emergency.listening = true;
  $("btn-emerg-speak").querySelector("span").textContent = t("btn_stop");
  const wrap = $("emerg-level-wrap");
  wrap.hidden = false;
  try {
    const result = await captureTranscript((v) => setLevel($("emerg-level"), wrap, v));
    $("emerg-input").value = (result.text || "").trim();
  } catch (e) {
    if (e.code === "mic_denied") showBanner(t("mic_denied"));
  }
  wrap.hidden = true;
  resetEmergencySpeakButton();
  if ($("emerg-input").value) submitAnswer();
}

function askConfirm(item, onYes, onNo) {
  setEmergencyPanels({ confirm: true });
  setText($("emerg-question"), item);
  speakSeq([item]);
  $("btn-emerg-yes").onclick = onYes;
  $("btn-emerg-no").onclick = onNo;
}

function submitAnswer() {
  const index = emergency.index;
  const step = EMERGENCY_STEPS[index];
  const raw = $("emerg-input").value.trim();
  if (!raw) { renderStep(index + 1); return; }
  const next = () => renderStep(index + 1);
  const again = () => renderStep(index);

  if (step.type === "text") { emergency.answers[step.key] = raw; next(); return; }
  if (step.type === "scammer") { emergency.answers[step.key] = normalizeScammer(raw); next(); return; }
  if (step.type === "amount") {
    const amount = parseAmount(raw);
    if (!amount) { $("emerg-input").value = ""; speakSeq([line("q_amount")]); return; }
    askConfirm(line("amount_confirm", { amount: formatAmount(amount) }), () => { emergency.answers.amount = amount; next(); }, again);
    return;
  }
  const digits = parseDigits(raw);
  if (digits.length !== 12) {
    $("emerg-input").value = "";
    const item = line("txn_invalid");
    setText($("emerg-question"), item);
    speakSeq([item]);
    return;
  }
  const groups = digits.match(/.{4}/g);
  const spoken = groups.map((g) => g.split("").join(" ")).join(", ");
  askConfirm(line("txn_confirm", { groups: groups.join(" ") }, { groups: spoken }), () => { emergency.answers.utr = digits; next(); }, again);
}

function buildScriptLines() {
  const a = emergency.answers;
  const lines = [line("script_intro")];
  const money = a.given === "money" || a.given === "both";
  const eventId = {
    otp: "script_event_otp",
    money: a.amount ? "script_event_money" : "script_event_money_noamt",
    both: a.amount ? "script_event_both" : "script_event_both_noamt",
    app: "script_event_app",
  }[a.given];
  if (eventId) {
    const vars = { when: a.when ? t(`when_${a.when}`) : "", scammer: a.scammer || "", amount: money && a.amount ? formatAmount(a.amount) : "" };
    lines.push(line(eventId, vars, { ...vars, scammer: /^[\d\s+()-]{8,}$/.test(vars.scammer) ? spaceDigits(vars.scammer) : vars.scammer }));
  }
  if (a.bank) lines.push(line("script_bank", { bank: a.bank }));
  if (a.utr) {
    const groups = a.utr.match(/.{4}/g);
    lines.push(line("script_utr", { utr: groups.join(" ") }, { utr: groups.map((g) => g.split("").join(" ")).join(", ") }));
  }
  return lines;
}

function showScript() {
  emergency.lines = buildScriptLines();
  $("script-card").replaceChildren(...emergency.lines.map((item) => Object.assign(document.createElement("p"), { textContent: item.text })));
  show("script");
}

/* ---------- wiring ---------- */

function wire() {
  $("btn-lang-hi").addEventListener("click", () => { setLang("hi"); goHome(); });
  $("btn-lang-en").addEventListener("click", () => { setLang("en"); goHome(); });
  $("btn-switch-lang").addEventListener("click", () => { setLang(state.lang === "hi" ? "en" : "hi"); goHome(); });

  $("btn-speak").addEventListener("click", () => { state.failures = 0; startListening(); });
  $("btn-emergency").addEventListener("click", startEmergency);
  $("btn-paste").addEventListener("click", showTextBox);
  $("btn-screenshot").addEventListener("click", () => $("file-input").click());
  $("file-input").addEventListener("change", (event) => {
    const file = event.target.files && event.target.files[0];
    event.target.value = "";
    handleScreenshot(file);
  });
  $("btn-stop").addEventListener("click", () => { if (state.ctl) state.ctl.stop(); });

  $("btn-confirm-yes").addEventListener("click", () => {
    state.failures = 0;
    if (wordCount(state.transcript) < CONFIG.TRIAGE_WORDS) showTriage(); else doCheck(state.transcript, "spoken");
  });
  $("btn-confirm-again").addEventListener("click", () => retryAfter("err_misheard"));
  document.querySelectorAll("[data-triage]").forEach((button) => {
    button.addEventListener("click", () => doCheck(state.transcript, "spoken", button.dataset.triage));
  });

  $("btn-text-check").addEventListener("click", () => {
    const value = $("text-input").value.trim();
    if (value) doCheck(value, "pasted");
  });
  $("btn-text-back").addEventListener("click", goHome);

  $("btn-result-again").addEventListener("click", () => speakSeq(state.resultLines));
  $("btn-result-slower").addEventListener("click", () => speakSeq(state.resultLines, { rate: 0.7 }));
  $("btn-result-another").addEventListener("click", goHome);
  $("btn-result-family").addEventListener("click", () => shareText(t("share_scam")));

  $("btn-error-another").addEventListener("click", goHome);
  $("btn-error-paste").addEventListener("click", showTextBox);

  $("btn-emerg-speak").addEventListener("click", emergencySpeak);
  $("btn-emerg-next").addEventListener("click", submitAnswer);
  $("btn-emerg-skip").addEventListener("click", () => renderStep(emergency.index + 1));
  $("emerg-input").addEventListener("keydown", (event) => { if (event.key === "Enter") submitAnswer(); });

  $("btn-script-read").addEventListener("click", () => speakSeq([...emergency.lines, line("emergency_note")]));
  $("btn-script-family").addEventListener("click", () => shareText(`${t("share_emergency")}\n\n${emergency.lines.map((l) => l.text).join(" ")}`));
  $("btn-script-home").addEventListener("click", goHome);

  window.addEventListener("pagehide", cancelSpeech);
}

async function init() {
  wire();
  try {
    await loadContent();
  } catch (e) {
    document.body.textContent = "Could not load. Please reload.";
    return;
  }
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
  let stored = null;
  try { stored = localStorage.getItem("lang"); } catch (e) { /* storage unavailable */ }
  if (stored === "hi" || stored === "en") { setLang(stored); goHome(); } else { showLanguageChoice(); }
}

init();
