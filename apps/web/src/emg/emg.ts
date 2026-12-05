/**
 * M13 optional EMG game input (P2, hardware; ADR-0016). A muscle sensor's activity drives a simple game so even very weak
 * muscle activity can be practised and seen. Three sources behind one interface:
 * - Web Serial: a microcontroller (e.g. Arduino + a hobby EMG board) printing one integer per line;
 * - Web Bluetooth: a BLE device notifying int16 samples on the Nordic UART TX characteristic (a common default);
 * - Simulator: a recorded stroke-patient envelope from MUSED-I (no hardware needed; labelled as a simulation).
 * Processing is the same for all: rectified, smoothed envelope → normalised activation between the resting level and
 * the person's own best effort (calibrated, never a population norm).
 */
import { MUSED_SIM } from "./musedSim";

export type EmgKind = "serial" | "ble" | "sim";
export interface EmgSource { kind: EmgKind; start(onValue: (v: number, tMs: number) => void): Promise<void>; stop(): void }

/** Envelope follower: |x − baseline| through a one-pole low-pass (time constant ~150 ms at the given rate). */
export class Envelope {
  private dc = NaN;
  private env = 0;
  constructor(private hz = 200, private tauS = 0.15) {}
  push(x: number): number {
    this.dc = Number.isFinite(this.dc) ? 0.999 * this.dc + 0.001 * x : x;
    const a = 1 - Math.exp(-1 / (this.hz * this.tauS));
    this.env += a * (Math.abs(x - this.dc) - this.env);
    return this.env;
  }
}

/** Activation 0..1 between the resting level and the calibrated best effort. */
export class Activation {
  private rest: number[] = [];
  private max: number[] = [];
  lo = NaN; hi = NaN;
  addRest(v: number) { this.rest.push(v); }
  addMax(v: number) { this.max.push(v); }
  finish(): boolean {
    const q = (a: number[], p: number) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))] ?? NaN; };
    this.lo = q(this.rest, 0.5); this.hi = q(this.max, 0.9);
    if (!(this.hi > this.lo)) { this.hi = this.lo + 1; return false; }
    return true;
  }
  value(v: number): number { return Math.max(0, Math.min(1, (v - this.lo) / (this.hi - this.lo))); }
}

export function simSource(speed = 1): EmgSource {
  let timer: ReturnType<typeof setInterval> | null = null;
  return {
    kind: "sim",
    async start(onValue) {
      let i = 0;
      const t0 = performance.now();
      timer = setInterval(() => { onValue(MUSED_SIM.envelope[i % MUSED_SIM.envelope.length]!, performance.now() - t0); i++; }, 1000 / MUSED_SIM.hz / speed);
    },
    stop() { if (timer) clearInterval(timer); timer = null; },
  };
}

type SerialPortLike = { open(o: { baudRate: number }): Promise<void>; close(): Promise<void>; readable: ReadableStream<Uint8Array> | null };
export const serialSupported = () => typeof navigator !== "undefined" && "serial" in navigator;
export const bleSupported = () => typeof navigator !== "undefined" && "bluetooth" in navigator;

export function serialSource(baudRate = 115200): EmgSource {
  let port: SerialPortLike | null = null;
  let reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  let on = false;
  const env = new Envelope(500);
  return {
    kind: "serial",
    async start(onValue) {
      port = await (navigator as unknown as { serial: { requestPort(): Promise<SerialPortLike> } }).serial.requestPort();
      await port.open({ baudRate });
      on = true;
      const t0 = performance.now(), dec = new TextDecoder();
      let buf = "";
      reader = port.readable!.getReader();
      void (async () => {
        while (on) {
          const { value, done } = await reader!.read();
          if (done) break;
          buf += dec.decode(value, { stream: true });
          const lines = buf.split(/\r?\n/);
          buf = lines.pop() ?? "";
          for (const l of lines) { const n = Number(l.trim().split(/[ ,;\t]/)[0]); if (Number.isFinite(n)) onValue(env.push(n), performance.now() - t0); }
        }
      })();
    },
    stop() { on = false; void reader?.cancel().catch(() => undefined); void port?.close().catch(() => undefined); },
  };
}

const NUS_SERVICE = "6e400001-b5a3-f393-e0a9-e50e24dcca9e";
const NUS_TX = "6e400003-b5a3-f393-e0a9-e50e24dcca9e";
export function bleSource(service = NUS_SERVICE, characteristic = NUS_TX): EmgSource {
  let device: { gatt?: { connected: boolean; disconnect(): void } } | null = null;
  const env = new Envelope(500);
  return {
    kind: "ble",
    async start(onValue) {
      type Ch = EventTarget & { value?: DataView; startNotifications(): Promise<void> };
      const bt = (navigator as unknown as { bluetooth: { requestDevice(o: unknown): Promise<{ gatt: { connect(): Promise<{ getPrimaryService(s: string): Promise<{ getCharacteristic(c: string): Promise<Ch> }> }>; connected: boolean; disconnect(): void } }> } }).bluetooth;
      const dev = await bt.requestDevice({ filters: [{ services: [service] }] });
      device = dev;
      const ch = await (await (await dev.gatt.connect()).getPrimaryService(service)).getCharacteristic(characteristic);
      const t0 = performance.now();
      ch.addEventListener("characteristicvaluechanged", () => {
        const dv = ch.value;
        if (!dv) return;
        for (let i = 0; i + 1 < dv.byteLength; i += 2) onValue(env.push(dv.getInt16(i, true)), performance.now() - t0);
      });
      await ch.startNotifications();
    },
    stop() { if (device?.gatt?.connected) device.gatt.disconnect(); },
  };
}

/** Balloon game: activation lifts the balloon; holding it in the band for 1 s collects a star. */
export class BalloonGame {
  y = 0; stars = 0; private inBandSince: number | null = null; band = { lo: 0.4, hi: 0.8 };
  push(activation: number, tMs: number): { y: number; stars: number; star: boolean } {
    this.y += 0.25 * (activation - this.y);
    let star = false;
    if (this.y >= this.band.lo && this.y <= this.band.hi) {
      this.inBandSince ??= tMs;
      if (tMs - this.inBandSince >= 1000) { this.stars++; star = true; this.inBandSince = null; this.band = nextBand(this.stars); }
    } else this.inBandSince = null;
    return { y: this.y, stars: this.stars, star };
  }
}
const nextBand = (k: number) => { const lo = [0.4, 0.25, 0.55, 0.3, 0.6][k % 5]!; return { lo, hi: lo + 0.3 }; };
