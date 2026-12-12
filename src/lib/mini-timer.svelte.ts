import {
  getActiveBreakEndAtMs, getPlannedShiftDurationMs, getShiftElapsedMs, getShiftEndAtMs,
  getShiftRemainingMs, overtimeElapsedMs, type ShiftTimeline,
} from "@/lib/countdown";
import { clockValue } from "./day";
import { durationClock } from "./format";
import { format, type Strings } from "./i18n";

type DocumentPiP = {
  requestWindow(options: { width: number; height: number }): Promise<Window>;
};
type Frame = { label: string; clock: string; percent: number; overtime: boolean };
type FloatingTimer = { host: Window; paint: (frame: Frame) => void; close: () => void };

const docPiP = (window as Window & { documentPictureInPicture?: DocumentPiP }).documentPictureInPicture;
const canUseDocument = typeof docPiP?.requestWindow === "function";
const canUseVideo = document.pictureInPictureEnabled &&
  typeof HTMLCanvasElement.prototype.captureStream === "function" &&
  typeof HTMLVideoElement.prototype.requestPictureInPicture === "function";

// Only the real timeline is passed in. Income and drag previews never reach the window.
function frame(shift: ShiftTimeline, strings: Strings): Frame {
  const at = Date.now();
  const remaining = getShiftRemainingMs(shift, at);
  const paused = at < shift.plannedEndAtMs && getActiveBreakEndAtMs(shift, at);
  const overtime = remaining > 0 && overtimeElapsedMs(shift, at) > 0;
  const percent = Math.floor(100 * getShiftElapsedMs(shift, at) / getPlannedShiftDurationMs(shift));
  return {
    label: !remaining ? strings.offWorkToday : paused ? strings.lunchInProgress
      : format(overtime ? strings.widgetFillOvertimeFrom : strings.widgetFillUntilOffAt,
        { time: clockValue(overtime ? shift.plannedEndAtMs : getShiftEndAtMs(shift)) }),
    clock: !remaining ? strings.widgetFillFull : durationClock((paused ? paused - at : remaining) + 999),
    percent, overtime,
  };
}

async function documentTimer(api: DocumentPiP, ended: () => void): Promise<FloatingTimer> {
  const win = await api.requestWindow({ width: 324, height: 112 });
  const doc = win.document;
  doc.title = "DoneAt";
  doc.documentElement.lang = document.documentElement.lang;
  doc.documentElement.dir = document.documentElement.dir;
  const style = doc.createElement("style");
  style.textContent = `
    @font-face { font-family: Digits; src: url("${new URL("/fonts/doneat-digits.woff2", location.origin)}") }
    body { margin: 0; min-height: 100vh; display: grid; align-content: center; color: #2b1935;
      background: linear-gradient(to right, #f97316 var(--level), #fff1d8 var(--level));
      font: 650 min(4.5vw, 14vh) system-ui, sans-serif; font-variant-numeric: tabular-nums; }
    body:dir(rtl) { background-image: linear-gradient(to left, #f97316 var(--level), #fff1d8 var(--level)); }
    body.overtime { color: #fff1d8; background: #2b1935; }
    header { display: flex; align-items: center; justify-content: space-between; margin: 0 6vw; gap: 8px; }
    span { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
    main { margin-top: .1em; text-align: center; font: min(16vw, 50vh)/1.05 Digits, system-ui, sans-serif;
      letter-spacing: -.035em; white-space: nowrap; }
    main.long { font-size: min(13.6vw, 49vh); }
  `;
  doc.head.append(style);
  const header = doc.createElement("header");
  const label = doc.createElement("span");
  const percent = doc.createElement("bdi");
  const timer = doc.createElement("main");
  timer.setAttribute("role", "timer");
  timer.dir = "auto";
  header.append(label, percent);
  doc.body.append(header, timer);
  win.addEventListener("pagehide", ended, { once: true });
  return {
    host: win,
    paint(data) {
      if (win.closed) return ended();
      doc.body.style.setProperty("--level", Math.min(data.percent, 100) + "%");
      doc.body.classList.toggle("overtime", data.overtime);
      label.textContent = data.label;
      percent.textContent = data.percent + "%";
      timer.classList.toggle("long", data.clock.length > 7);
      timer.textContent = data.clock;
    },
    close() {
      win.removeEventListener("pagehide", ended);
      if (!win.closed) win.close();
    },
  };
}

// Video-only browsers get a local, silent stream of drawn frames, never screen capture.
// Safari only opens picture-in-picture from the click itself: any await before
// requestPictureInPicture() loses the click. So the video is prepared and
// playing (muted) before the click, and the request is the click's first call.
type VideoSource = { video: HTMLVideoElement; paint: (frame: Frame) => void };

function videoSource(): VideoSource {
  const canvas = document.createElement("canvas");
  // 2× the timer's 324 × 112, sharp on Retina; the drawing keeps its 972 × 336 layout, scaled.
  canvas.width = 648;
  canvas.height = 224;
  const ctx = canvas.getContext("2d")!;
  const rtl = document.dir === "rtl";
  const paint = ({ label, clock, percent, overtime }: Frame) => {
    ctx.setTransform(648 / 972, 0, 0, 648 / 972, 0, 0);
    ctx.fillStyle = "#fff1d8";
    ctx.fillRect(0, 0, 972, 336);
    ctx.fillStyle = overtime ? "#2b1935" : "#f97316";
    const width = 972 * Math.min(1, percent / 100);
    ctx.fillRect(rtl ? 972 - width : 0, 0, width, 336);
    ctx.fillStyle = overtime ? "#fff1d8" : "#2b1935";
    ctx.direction = rtl ? "rtl" : "ltr";
    ctx.textAlign = "start";
    ctx.font = "650 44px system-ui";
    ctx.fillText(label, rtl ? 914 : 58, 84, 680);
    ctx.textAlign = "end";
    ctx.fillText(percent + "%", rtl ? 58 : 914, 84);
    ctx.direction = "ltr";
    ctx.textAlign = "center";
    ctx.font = '150px "DoneAt Digits", system-ui';
    ctx.fillText(clock, 486, 263, 866);
  };
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.setAttribute("aria-hidden", "true");
  // Safari takes the window's shape (not its size) from this box, so it is the
  // timer's own, kept invisible; a 1 px box opened a square, letterboxed window.
  video.style.cssText = "position:fixed;left:0;bottom:0;width:324px;height:112px;opacity:0;pointer-events:none;z-index:-1";
  video.srcObject = canvas.captureStream(2);
  document.body.append(video);
  return { video, paint };
}

/** Opens picture-in-picture. Call it straight from the click, before any await. */
function videoTimer(source: VideoSource, initial: Frame, ended: () => void): Promise<FloatingTimer> {
  const { video, paint } = source;
  paint(initial);
  const request = video.requestPictureInPicture();
  return request.then(() => {
    video.addEventListener("leavepictureinpicture", ended, { once: true });
    return {
      host: window,
      paint,
      close: () => {
        video.removeEventListener("leavepictureinpicture", ended);
        if (document.pictureInPictureElement === video) void document.exitPictureInPicture().catch(() => {});
      },
    };
  });
}

// Some embedded browsers expose both APIs, then destroy the window before
// the first paint. Remember this only in the affected tab, not user settings.
const blockedKey = "doneat:pip-unavailable";
function supported() {
  if (window.top !== window || document.pictureInPictureEnabled === false || !(canUseDocument || canUseVideo)) return false;
  try {
    return sessionStorage.getItem(blockedKey) !== "1";
  } catch {
    return true;
  }
}

// One instance per tab. It survives client-side navigation into Settings.
class MiniTimer {
  enabled = $state(supported());
  unavailable = $state(false);
  active = $state(false);
  pending = $state(false);
  private shift: ShiftTimeline | null = null;
  private strings!: Strings;
  private display: FloatingTimer | null = null;
  private tick?: number;
  private video: VideoSource | null = null;
  private worker: Worker | null = null;

  sync(shift: ShiftTimeline | null, strings: Strings) {
    this.shift = shift;
    this.strings = strings;
    if (!shift) return this.close();
    // Ready before the click (see videoTimer); muted, so it may play unprompted.
    if (!canUseDocument && this.enabled && !this.video) {
      const source = (this.video = videoSource());
      void source.video.play().catch(() => {});
      // A canvas stream sends a frame only when drawn while it plays; draw until
      // the video has one, so the first click can open it (at most ~5 s).
      let tries = 0;
      const prime = () => {
        if (this.shift) source.paint(frame(this.shift, this.strings));
        if (source.video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA && ++tries < 20) window.setTimeout(prime, 250);
      };
      prime();
    }
    this.refresh();
  }

  // The visible PiP document owns its timer even when the main tab is in the background.
  // Each frame uses wall time, so a delayed video tick never accumulates drift.
  private schedule = () => {
    this.refresh();
    if (!this.display) return;
    if (this.display.host === window) {
      // Video picture-in-picture: its frames are drawn here, in a tab that may be in the background.
      this.worker ??= new Worker(new URL("./tick-worker.ts", import.meta.url), { type: "module" });
      this.worker.onmessage = this.refresh;
      this.worker.postMessage("start");
    } else {
      this.tick = this.display.host.setTimeout(this.schedule, 1020 - Date.now() % 1000);
    }
  };

  private refresh = () => {
    if (this.shift && this.display) this.display.paint(frame(this.shift, this.strings));
  };

  private close = () => {
    const display = this.display;
    this.display = null;
    this.active = false;
    display?.host.clearTimeout(this.tick);
    this.tick = undefined;
    this.worker?.postMessage("stop");
    window.removeEventListener("pagehide", this.close);
    display?.close();
  };

  private disable(remember: boolean) {
    this.close();
    this.enabled = false;
    this.unavailable = true;
    window.setTimeout(() => this.unavailable = false, 3500);
    if (remember) {
      try { sessionStorage.setItem(blockedKey, "1"); } catch { /* Only in memory. */ }
    }
  }

  toggle = async () => {
    if (this.pending || !this.shift || !this.enabled) return;
    if (this.display) return this.close();
    this.pending = true;
    try {
      let presented = false;
      const ended = () => {
        if (!presented) this.disable(true);
        else this.close();
      };
      this.display = canUseDocument
        ? await documentTimer(docPiP!, ended)
        : await videoTimer(this.video ??= videoSource(), frame(this.shift, this.strings), ended);
      this.display.host.requestAnimationFrame(() => presented = true);
      if (!this.shift) return this.close();
      this.active = true;
      window.addEventListener("pagehide", this.close);
      this.schedule();
    } catch (err) {
      // Refused this time (no click, still loading): leave the control to retry.
      if (err instanceof DOMException && (err.name === "NotAllowedError" || err.name === "InvalidStateError")) return;
      this.disable(err instanceof DOMException && err.name === "NotSupportedError");
    } finally {
      this.pending = false;
    }
  };
}

export const miniTimer = new MiniTimer();
