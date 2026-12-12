/**
 * The floating timer's second tick. A background tab's own timers slow to one
 * run every several seconds in Safari; a worker's do not, so the video
 * picture-in-picture keeps a live clock. It posts nothing but "tick".
 */
let timer: ReturnType<typeof setTimeout> | undefined;

function tick() {
  postMessage("tick");
  timer = setTimeout(tick, 1020 - (Date.now() % 1000));
}

onmessage = (event: MessageEvent<"start" | "stop">) => {
  clearTimeout(timer);
  timer = undefined;
  if (event.data === "start") tick();
};
