/* Talking to the Cueup server, and the signed-in user's session. */

export const session = { me: null, demo: false, demoAdmin: false, inviteOnly: false, saved: new Set(), liked: new Set(), following: new Set(), going: new Set() };

export async function api(path, { method = 'GET', body } = {}) {
  const opts = { method, headers: {}, credentials: 'same-origin' };
  if (method !== 'GET') opts.headers['X-Cueup'] = '1';
  if (body !== undefined) { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(body); }
  let res;
  try { res = await fetch(path, opts); } catch { throw new Error('Can’t reach Cueup. Is the server running?'); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) { const e = new Error(data.error || 'Something went wrong'); e.status = res.status; throw e; }
  return data;
}

export function setMe(user) {
  session.me = user;
  session.liked = new Set(user?.liked || []);
  session.following = new Set(user?.following || []);
  session.going = new Set(user?.going || []);
  session.saved = new Set(user?.saved || []);
}

export async function refreshMe() {
  const r = await api('/api/me');
  session.demo = r.demo;
  session.inviteOnly = !!r.inviteOnly;
  session.demoAdmin = !!r.demoAdmin;
  setMe(r.user);
  return r.user;
}

const EXT_TYPES = { mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', wav: 'audio/wav', flac: 'audio/flac', ogg: 'audio/ogg', webm: 'audio/webm', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

// Raw-body upload with progress (fetch can't report upload progress).
export function uploadFile(path, file, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', path);
    xhr.setRequestHeader('X-Cueup', '1');
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    xhr.setRequestHeader('Content-Type', file.type || EXT_TYPES[ext] || 'application/octet-stream');
    xhr.upload.onprogress = e => e.lengthComputable && onProgress && onProgress(e.loaded / e.total);
    xhr.onload = () => {
      let data = {};
      try { data = JSON.parse(xhr.responseText); } catch { /* not json */ }
      if (xhr.status >= 200 && xhr.status < 300) resolve(data);
      else reject(new Error(data.error || 'Upload failed'));
    };
    xhr.onerror = () => reject(new Error('Upload failed. Check your connection.'));
    xhr.send(file);
  });
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

function putChunk(path, blob, type, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', path);
    xhr.setRequestHeader('X-Cueup', '1');
    xhr.setRequestHeader('Content-Type', type);
    xhr.upload.onprogress = e => e.lengthComputable && onProgress && onProgress(e.loaded / e.total);
    xhr.onload = () => {
      let data = {};
      try { data = JSON.parse(xhr.responseText); } catch { /* not json */ }
      if (xhr.status >= 200 && xhr.status < 300) resolve(data);
      else { const e = new Error(data.error || 'Upload failed'); e.status = xhr.status; reject(e); }
    };
    xhr.onerror = () => { const e = new Error('Connection lost'); e.status = 0; reject(e); };
    xhr.send(blob);
  });
}

/**
 * Uploads a mix's audio in 8 MB pieces. If the connection drops it waits and carries on
 * from the last piece the server has, and the same file can be picked again later to resume.
 */
export async function uploadResumable(mixId, file, onProgress, { onWaiting } = {}) {
  const CHUNK = 8 * 1024 * 1024;
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  const type = file.type || EXT_TYPES[ext] || 'application/octet-stream';
  const base = `/api/mixes/${encodeURIComponent(mixId)}/audio`;
  const where = async () => api(`${base}/status`).catch(() => null);
  let offset = 0;
  const st = await where();
  if (st && !st.done && st.total === file.size && st.name === file.name) offset = st.received;
  let tries = 0;
  for (;;) {
    const end = Math.min(file.size, offset + CHUNK);
    try {
      const r = await putChunk(`${base}/chunk?offset=${offset}&total=${file.size}&name=${encodeURIComponent(file.name)}`, file.slice(offset, end), type,
        p => onProgress?.((offset + p * (end - offset)) / file.size));
      tries = 0;
      onWaiting?.(false);
      offset = r.received;
      onProgress?.(offset / file.size);
      if (r.done) return r;
    } catch (err) {
      // A real refusal (wrong type, too big, not yours) won't fix itself; a dropped connection will.
      if (err.status && err.status >= 400 && err.status < 500 && err.status !== 408 && err.status !== 429) throw err;
      onWaiting?.(true);
      await sleep(Math.min(20000, 1000 * 2 ** Math.min(tries++, 5)));
      const s = await where();
      if (s && !s.done && s.total === file.size) offset = s.received;
    }
  }
}
