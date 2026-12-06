const STORAGE_KEY = 'omnipost_api_base';

export function getApiBase() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && /^https?:\/\//i.test(saved.trim())) {
      return saved.trim().replace(/\/+$/, '');
    }
  } catch {
    // Ignore storage access errors
  }
  if (typeof window !== 'undefined' && window.location) {
    const host = String(window.location.hostname || '').toLowerCase();
    if (host.endsWith('.antigem.invalid') || window.location.protocol === 'file:') {
      return 'http://127.0.0.1:7979';
    }
  }
  return '';
}

export function setApiBase(url = '') {
  try {
    const clean = String(url || '').trim().replace(/\/+$/, '');
    if (!clean) {
      localStorage.removeItem(STORAGE_KEY);
    } else if (/^https?:\/\//i.test(clean)) {
      localStorage.setItem(STORAGE_KEY, clean);
    }
  } catch {
    // Ignore storage access errors
  }
}

export function resolveApiUrl(url = '') {
  const s = String(url || '');
  if (!s || /^https?:\/\//i.test(s) || s.startsWith('data:') || s.startsWith('blob:')) {
    return s;
  }
  const base = getApiBase();
  if (!base) return s;
  return `${base}${s.startsWith('/') ? '' : '/'}${s}`;
}

function rewriteAssetUrls(value, base) {
  if (!base || !value || typeof value !== 'object') return value;
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      rewriteAssetUrls(value[i], base);
    }
    return value;
  }
  if (typeof value.url === 'string' && value.url.startsWith('/uploads/')) {
    value.url = `${base}${value.url}`;
  }
  for (const k of Object.keys(value)) {
    if (value[k] && typeof value[k] === 'object') {
      rewriteAssetUrls(value[k], base);
    }
  }
  return value;
}

export async function apiRequest(url, options = {}) {
  const opts = {
    credentials: 'include',
    headers: { ...(options.headers || {}) },
    ...options,
  };
  if (opts.body && typeof opts.body === 'object' && !(opts.body instanceof Blob)) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(opts.body);
  }

  const resp = await fetch(resolveApiUrl(url), opts);
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    const err = new Error(data.error || `Request failed (${resp.status})`);
    err.status = resp.status;
    err.data = data;
    throw err;
  }
  return rewriteAssetUrls(data, getApiBase());
}

/**
 * Stream a file directly to /api/media/upload with live upload percentage progress.
 */
export function uploadMediaFile(file, onProgress = null) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', resolveApiUrl(`/api/media/upload?filename=${encodeURIComponent(file.name)}`));
    xhr.withCredentials = true;
    xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
    xhr.setRequestHeader('X-File-Name', encodeURIComponent(file.name));

    if (xhr.upload && typeof onProgress === 'function') {
      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable) {
          onProgress(Math.round((ev.loaded / ev.total) * 100));
        }
      };
    }

    xhr.onload = () => {
      try {
        const data = JSON.parse(xhr.responseText || '{}');
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(rewriteAssetUrls(data.media, getApiBase()));
        } else {
          reject(new Error(data.error || `Upload failed (${xhr.status})`));
        }
      } catch {
        reject(new Error('Invalid upload response'));
      }
    };

    xhr.onerror = () => reject(new Error('Network error during upload'));
    xhr.send(file);
  });
}
