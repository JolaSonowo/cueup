/* Live: one Server-Sent Events connection per tab, plus WebRTC for real broadcasts.
   The broadcaster opens a peer connection to each viewer; the server just relays signalling messages. */
import { api } from './api.js';

export const clientId = (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36)).replace(/[^\w-]/g, '');
const ICE = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };

let es = null;
let ready = null;
const handlers = new Set();
const reconnectHooks = new Set();

// Resolves once the server has registered this tab, so joins and signals can be sent.
export function connect() {
  if (es && es.readyState !== EventSource.CLOSED) return ready;
  es = new EventSource(`/api/live/stream?clientId=${clientId}`);
  let first = true;
  ready = new Promise(res => {
    es.onopen = () => {
      res();
      if (!first) for (const fn of reconnectHooks) fn();
      first = false;
    };
  });
  es.onmessage = e => {
    let msg;
    try { msg = JSON.parse(e.data); } catch { return; }
    for (const fn of handlers) fn(msg);
  };
  return ready;
}
// Call after sign-in/out so the server knows who this tab belongs to.
export function reconnect() { if (es) es.close(); es = null; return connect(); }
export function onLiveMessage(fn) { handlers.add(fn); return () => handlers.delete(fn); }

const signal = (to, data) => api('/api/live/signal', { method: 'POST', body: { clientId, to, data } }).catch(() => {});

/* ---------- viewer ---------- */

export class LiveViewer {
  constructor(live, cb) {
    this.live = live;
    this.cb = cb; // { onStream, onChat, onViewers, onHeart, onEnded }
    this.pc = null;
    this.off = onLiveMessage(m => this.handle(m));
    this.rejoin = () => this.join().catch(() => {});
    reconnectHooks.add(this.rejoin);
  }
  async join() {
    await connect();
    const r = await api(`/api/live/${encodeURIComponent(this.live.id)}/join`, { method: 'POST', body: { clientId } });
    this.cb.onViewers?.(r.live.viewers);
    for (const msg of r.chat) this.cb.onChat?.(msg);
    return r.live;
  }
  handle(m) {
    if (m.liveId && m.liveId !== this.live.id) return;
    if (m.type === 'chat') this.cb.onChat?.(m.msg);
    else if (m.type === 'viewers') this.cb.onViewers?.(m.count);
    else if (m.type === 'heart') this.cb.onHeart?.();
    else if (m.type === 'ended') this.cb.onEnded?.();
    else if (m.type === 'signal' && !this.live.demo) this.onSignal(m.from, m.data);
  }
  async onSignal(from, data) {
    if (data.sdp?.type === 'offer') {
      this.pc?.close();
      const pc = this.pc = new RTCPeerConnection(ICE);
      pc.onicecandidate = e => e.candidate && signal(from, { candidate: e.candidate });
      pc.ontrack = e => this.cb.onStream?.(e.streams[0]);
      await pc.setRemoteDescription(data.sdp);
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      signal(from, { sdp: pc.localDescription });
    } else if (data.candidate && this.pc) {
      try { await this.pc.addIceCandidate(data.candidate); } catch { /* stale candidate */ }
    }
  }
  leave() {
    this.off();
    reconnectHooks.delete(this.rejoin);
    this.pc?.close();
    api(`/api/live/${encodeURIComponent(this.live.id)}/leave`, { method: 'POST', body: { clientId } }).catch(() => {});
  }
}

/* ---------- broadcaster ---------- */

export class LiveBroadcaster {
  constructor(stream, cb) {
    this.stream = stream;
    this.cb = cb; // { onViewers, onChat, onHeart }
    this.peers = new Map();
    this.live = null;
    this.off = onLiveMessage(m => this.handle(m));
  }
  async start({ title, genre }) {
    await connect();
    const { live } = await api('/api/live/start', { method: 'POST', body: { clientId, title, genre, video: this.stream.getVideoTracks().length > 0 } });
    this.live = live;
    return live;
  }
  async handle(m) {
    if (!this.live) return;
    if (m.type === 'viewer-joined') this.connectViewer(m.viewer);
    else if (m.type === 'viewer-left') { this.peers.get(m.viewer)?.close(); this.peers.delete(m.viewer); }
    else if (m.type === 'viewers' && m.liveId === this.live.id) this.cb.onViewers?.(m.count);
    else if (m.type === 'chat' && m.liveId === this.live.id) this.cb.onChat?.(m.msg);
    else if (m.type === 'heart' && m.liveId === this.live.id) this.cb.onHeart?.();
    else if (m.type === 'signal') {
      const pc = this.peers.get(m.from);
      if (!pc) return;
      if (m.data.sdp) await pc.setRemoteDescription(m.data.sdp);
      else if (m.data.candidate) { try { await pc.addIceCandidate(m.data.candidate); } catch { /* stale */ } }
    }
  }
  async connectViewer(viewer) {
    this.peers.get(viewer)?.close();
    const pc = new RTCPeerConnection(ICE);
    this.peers.set(viewer, pc);
    for (const t of this.stream.getTracks()) pc.addTrack(t, this.stream);
    pc.onicecandidate = e => e.candidate && signal(viewer, { candidate: e.candidate });
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    signal(viewer, { sdp: pc.localDescription });
  }
  // Swap in a different camera or audio input mid-stream without reconnecting viewers.
  replaceTrack(track) {
    for (const pc of this.peers.values()) {
      const sender = pc.getSenders().find(s => s.track?.kind === track.kind);
      sender?.replaceTrack(track);
    }
  }
  async end() {
    this.off();
    for (const pc of this.peers.values()) pc.close();
    this.peers.clear();
    if (this.live) await api(`/api/live/${this.live.id}/end`, { method: 'POST' }).catch(() => {});
    this.live = null;
  }
}

// Music-friendly capture: phone-call processing (echo cancel, noise suppression, auto gain) ruins DJ audio.
export function captureConstraints({ videoId, audioId, video = true }) {
  return {
    video: video ? { deviceId: videoId ? { exact: videoId } : undefined, width: { ideal: 1080 }, height: { ideal: 1920 }, aspectRatio: { ideal: 9 / 16 } } : false,
    audio: { deviceId: audioId ? { exact: audioId } : undefined, echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: { ideal: 2 }, sampleRate: { ideal: 48000 } },
  };
}
