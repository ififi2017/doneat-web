<script lang="ts">
  import { onDestroy } from "svelte";
  import { getPlannedShiftDurationMs, type ShiftTimeline } from "@/lib/countdown";
  import { atLevel, clockValue, hourTicks, type TimePreview } from "$lib/day";
  import type { Strings } from "$lib/i18n";
  import { prefersReducedMotion } from "$lib/motion";

  let { shift, strings, preview, ballX, fill, previewTime = $bindable(), rebounding = $bindable() }: {
    shift: ShiftTimeline;
    strings: Strings;
    preview: TimePreview | null;
    ballX: number;
    fill: number;
    previewTime: number | null;
    rebounding: boolean;
  } = $props();

  let pointer: number | null = null;
  let initial = 0, startY = 0, lastY = 0, lastTime = 0, speed = 0;
  let reboundTimer: number;
  let wave: HTMLElement;
  const ticks = $derived(hourTicks(shift));
  const level = $derived(preview?.fill ?? fill);
  const percent = $derived(Math.floor(level * 100));
  const label = $derived(clockValue(preview?.at ?? atLevel(shift, fill)) + " · " + percent + "%");
  const edge = $derived(Math.max(0, Math.min(1, level)));

  function down(e: PointerEvent) {
    if (pointer !== null || e.button !== 0) return;
    pointer = e.pointerId;
    (e.currentTarget as HTMLElement).setPointerCapture(pointer);
    initial = level;
    lastTime = e.timeStamp;
    startY = lastY = e.clientY;
    speed = 0;
  }

  function move(e: PointerEvent) {
    if (e.pointerId !== pointer || (!preview && Math.abs(startY - e.clientY) < 4)) return;
    const speedNow = Math.abs(e.clientY - lastY) / Math.max(8, e.timeStamp - lastTime);
    speed = Math.min(3, speed * .6 + speedNow * .4);
    lastTime = e.timeStamp;
    lastY = e.clientY;
    previewTime = atLevel(shift, initial + (startY - lastY) / window.innerHeight);
    wave.style.scale = "1 " + (.35 + speed);
    wave.style.opacity = "1";
  }

  function ripple() {
    if (prefersReducedMotion()) return;
    const direction = document.dir === "rtl" ? -1 : 1;
    wave.animate([
      { opacity: 1, transform: "translateX(0) scaleY(" + (1 + speed) + ")" },
      { opacity: 0, transform: "translateX(" + direction * 260 + "px) scaleY(0)" },
    ], { duration: 800, easing: "ease-out" });
  }

  function finish(e?: PointerEvent) {
    if (e && pointer !== e.pointerId) return;
    pointer = null;
    wave.style.opacity = "0";
    wave.style.scale = "1";
    if (e?.type === "pointerup") ripple();
    if (previewTime === null) return;
    previewTime = null;
    clearTimeout(reboundTimer);
    rebounding = !prefersReducedMotion();
    reboundTimer = window.setTimeout(() => rebounding = false, 590);
  }

  function key(e: KeyboardEvent) {
    const step = 3600000 / getPlannedShiftDurationMs(shift);
    switch (e.key) {
      case "ArrowUp": case "ArrowRight": previewTime = atLevel(shift, level + step); break;
      case "ArrowDown": case "ArrowLeft": previewTime = atLevel(shift, level - step); break;
      case "Home": previewTime = atLevel(shift, 0); break;
      case "End": previewTime = atLevel(shift, 1); break;
      case "Escape": case "Enter": finish(); break;
      default: return;
    }
    e.stopPropagation();
    e.preventDefault();
  }
  onDestroy(() => {
    clearTimeout(reboundTimer);
    previewTime = null;
    rebounding = false;
  });
</script>

<svelte:window onblur={() => finish()} />
<svelte:document onvisibilitychange={() => { if (document.hidden) finish(); }} />
<div class="track" role="region" aria-label={strings.webPreview} style:--x={ballX + "px"}>
  {#if preview}
    <div class="scale" aria-hidden="true">
      {#each ticks as tick (tick.at)}
        <span class:near={Math.abs(level - tick.level) < .075} class:covered={ballX > window.innerWidth - 215 && Math.abs(level - tick.level) * window.innerHeight < 72} style:top={(1 - tick.level) * 100 + "%"}>{clockValue(tick.at)}</span>
      {/each}
    </div>
  {/if}
  <div class="line">
    <div bind:this={wave} class="wave" aria-hidden="true">
      <svg width="180" height="20" viewBox="0 0 180 20"><path fill="var(--water)" d="M0,10 Q24,-2 48,10 Q75,0 102,10 Q132,5 162,10Z" /></svg>
    </div>
    <div role="slider" tabindex="0" aria-orientation="vertical" aria-label={strings.webDrag}
      aria-valuemin="0" aria-valuemax="100" aria-valuenow={percent} aria-valuetext={label} title={strings.webDrag}
      class="handle" class:active={!!preview}
      style:top={"clamp(calc(22px - " + (1-edge)*100 + "dvh), 0px, calc(" + edge*100 + "dvh - 22px))"}
      onpointerdown={down} onpointermove={move} onpointerup={finish} onpointercancel={finish}
      onlostpointercapture={finish} onkeydown={key} onblur={() => finish()}>
      <span class="ball"></span>
    </div>
    {#if preview}
      <strong class:below={preview.fill > .84}>{strings.webPreview} <bdi dir="ltr">{label}</bdi></strong>
    {/if}
  </div>
</div>

<style>
  .track, .line, .scale { position: absolute; inset: 0; pointer-events: none; }
  .track { z-index: 6; }
  .line { transform: translateY(var(--line)); transition: transform var(--fill-motion); }
  .handle {
    position: absolute;
    inset-inline-start: calc(var(--x) - 23px);
    margin-top: -23px;
    width: 46px;
    height: 46px;
    display: grid;
    place-items: center;
    border-radius: 50%;
    pointer-events: auto;
    touch-action: none;
    user-select: none;
    cursor: grab;
    transition: inset-inline-start .3s cubic-bezier(.2,.8,.2,1);
    -webkit-tap-highlight-color: transparent;
  }
  .ball {
    width: 22px;
    height: 22px;
    border-radius: 50%;
    background: var(--water);
    border: 3px solid var(--ink);
    animation: bob 4s ease-in-out infinite;
    transition: scale .18s, box-shadow .18s;
  }
  .handle:is(:hover,:focus-visible,:active,.active) .ball {
    scale: 1.22;
    box-shadow: 0 0 0 6px color-mix(in srgb, var(--ink) 15%, transparent);
  }
  .handle:is(:active,.active) { cursor: grabbing; transition: none; }
  .active .ball { animation: none; }
  strong, .scale span {
    position: absolute;
    font-variant-numeric: tabular-nums;
    font-size: .875rem;
    background: var(--ink);
    color: var(--ground);
    padding: 7px 14px;
    border-radius: 30px;
  }
  strong {
    inset-inline-start: clamp(10px, calc(var(--x) - 95px), 100% - 200px);
    top: -58px;
    text-align: center;
    width: 190px;
  }
  strong.below { top: 26px; }
  .scale span {
    inset-inline-end: 8px;
    translate: 0 -50%;
    opacity: .68;
    border-radius: 6px;
    font-size: .75rem;
    padding: 2px 6px;
  }
  .scale span.near { opacity: 1; }
  .scale span.covered { visibility: hidden; }
  @media (max-width: 959px) {
    strong { inset-inline-start: clamp(10px, calc(var(--x) - 95px), 100% - 240px); }
    .scale span { font-size: .69rem; padding: 2px 4px; }
  }
  .wave {
    position: absolute;
    height: 20px;
    top: -10px;
    inset-inline-start: var(--x);
    opacity: 0;
    transform-origin: 0 50%;
  }
  .wave:dir(rtl) svg { transform: scaleX(-1); }
  @keyframes bob { 25% { translate: 0 -1.5px } 75% { translate: 0 1.5px } }
  :global(html.hidden-tab) .ball { animation-play-state: paused; }
  @media (prefers-reduced-motion: reduce) {
    .line, .handle, .ball { transition: none !important; }
    .wave { display: none; }
  }
</style>
