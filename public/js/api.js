/* Talking to the Cueup server, and the signed-in user's session. */

export const session = { me: null, demo: false, liked: new Set(), following: new Set(), going: new Set() };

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
}

export async function refreshMe() {
  const r = await api('/api/me');
  session.demo = r.demo;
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
