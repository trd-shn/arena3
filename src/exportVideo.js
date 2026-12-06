import {canRenderMediaOnWeb, renderMediaOnWeb} from '@remotion/web-renderer';
import {ChatVideo} from '../remotion-chat/src/video.jsx';

export const EXPORT_QUALITIES = [
  {id: '720p', label: '720p · Hızlı', scale: 1},
  {id: '540p', label: '540p · En hızlı', scale: 0.75},
];

export function fileNameFor(storyKey, story = null) {
  if (story?.outFile) return story.outFile;
  const names = {
    yatirim: 'kanka-yatirimciyim.mp4',
    dugun: 'eski-sevgilim-evleniyormus.mp4',
    maas: 'maas-ve-birikim.mp4',
    santaj: 'santajciya-ters-kose.mp4',
    banka: 'banka-sirri.mp4',
  };
  return names[storyKey] || `mesaj-${storyKey}.mp4`;
}

function makeTestFile() {
  return new File(['x'], 'video.mp4', {type: 'video/mp4'});
}

export function supportsFolderPicker() {
  return typeof window !== 'undefined' && typeof window.showSaveFilePicker === 'function';
}

export function supportsNativeShare() {
  try {
    return (
      typeof navigator !== 'undefined' &&
      typeof navigator.canShare === 'function' &&
      typeof navigator.share === 'function' &&
      typeof File === 'function' &&
      navigator.canShare({files: [makeTestFile()]})
    );
  } catch {
    return false;
  }
}

export function getSaveMode() {
  if (supportsFolderPicker()) return 'picker';
  if (supportsNativeShare()) return 'share';
  return 'download';
}

function isMobileDevice() {
  return typeof navigator !== 'undefined' && (/Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.deviceMemory && navigator.deviceMemory <= 4));
}

export async function checkMp4Support({scale = 1} = {}) {
  if (typeof window === 'undefined') return {canRender: false, reason: 'Tarayıcı ortamı gerekli.'};
  const local = ['localhost', '127.0.0.1'].includes(window.location.hostname);
  if (!window.isSecureContext && !local) {
    return {canRender: false, reason: 'MP4 üretimi için sayfayı HTTPS ile açmalısın.'};
  }
  try {
    const res = await canRenderMediaOnWeb({width: 720, height: 1280, scale, container: 'mp4'});
    if (res.canRender) return {canRender: true, res};
    const err = res.issues.find(i => i.severity === 'error');
    return {
      canRender: false,
      reason: 'Bu tarayıcı MP4 kodlamayı desteklemiyor. Sayfayı Chrome veya güncel Safari’de aç.',
      detail: err?.message || '',
    };
  } catch (e) {
    return {canRender: false, reason: e?.message || 'MP4 desteği kontrol edilemedi.'};
  }
}

export async function renderStoryMp4({storyKey, story, look = null, scale = 1, signal = null, frameRange = null, outputWritable = null, onProgress}) {
  const result = await renderMediaOnWeb({
    composition: {
      id: `mesaj-${storyKey}`,
      component: ChatVideo,
      width: 720,
      height: 1280,
      fps: story.fps,
      durationInFrames: story.durationInFrames,
    },
    inputProps: {
      dialogueSrc: null,
      storyData: story,
      uiSounds: true,
      contactName: story.contactName,
      showSafeGuides: false,
      useMediaAudio: true,
      ...(look || {}),
    },
    container: 'mp4',
    scale,
    frameRange,
    outputWritable,
    licenseKey: 'free-license',
    logLevel: 'error',
    hardwareAcceleration: 'no-preference',
    mediaCacheSizeInBytes: (isMobileDevice() ? 64 : 128) * 1024 * 1024,
    signal,
    onProgress: ({progress, renderedFrames, encodedFrames}) => {
      onProgress?.({progress, renderedFrames, encodedFrames});
    },
  });
  if (outputWritable) return null;
  return await result.getBlob();
}

/**
 * Desktop Chrome/Edge: ask for folder/file BEFORE rendering and stream MP4 chunks
 * straight to that file on disk. No in-memory MP4 Blob, no Downloads copy.
 */

/**
 * Remotion's StreamTarget emits {data, position} (out-of-order header/moov writes).
 * FileSystemWritableFileStream requires explicit seek() + write(data).
 */
export function toFileSystemWritable(writable) {
  return new WritableStream({
    async write(chunk) {
      if (chunk && typeof chunk.position === 'number' && chunk.data !== undefined) {
        await writable.seek(chunk.position);
        await writable.write(chunk.data);
      } else {
        await writable.write(chunk);
      }
    },
    async close() { try { await writable.close(); } catch { /* already closed */ } },
    async abort(reason) { try { await writable.abort(reason); } catch { /* ignore */ } },
  });
}

export async function renderStoryDirectToFolder({storyKey, story, scale = 1, signal = null, onProgress}) {
  const handle = await window.showSaveFilePicker({
    suggestedName: fileNameFor(storyKey),
    types: [{description: 'MP4 Video', accept: {'video/mp4': ['.mp4']}}],
  });
  const writable = await handle.createWritable();
  try {
    await renderStoryMp4({storyKey, story, scale, signal, outputWritable: toFileSystemWritable(writable), onProgress});
  } finally {
    try { await writable.close(); } catch { /* already closed by muxer */ }
  }
  return handle.name || fileNameFor(storyKey);
}

/**
 * Mobile folder choice goes through the native OS share sheet (Dosyalara Kaydet / Drive / Dosyalar).
 * Must be called synchronously from a tap handler with an already-loaded Blob.
 * NEVER silently falls back to Downloads on error.
 */
export async function shareMp4File(blob, filename) {
  if (!supportsNativeShare()) {
    throw new Error('Bu tarayıcı dosya paylaşım menüsünü desteklemiyor. Sayfayı telefonun Chrome veya Safari tarayıcısında aç (WhatsApp/Instagram içi tarayıcıda değil).');
  }
  const file = blob instanceof File && blob.name === filename
    ? blob
    : new File([blob], filename, {type: 'video/mp4'});
  try {
    await navigator.share({files: [file], title: filename.replace(/\.mp4$/i, '')});
    return 'share';
  } catch (err) {
    if (err?.name === 'AbortError') return 'cancelled';
    if (err?.name === 'NotAllowedError') {
      throw new Error('Paylaşım izni zaman aşımına uğradı; butona tekrar dokun.');
    }
    throw new Error(`Paylaşım menüsü açılamadı (${err?.name || 'hata'}). İndirilenler’e düşürmedim.`);
  }
}

/**
 * Explicit Downloads fallback only when user chooses it.
 */
export function downloadMp4File(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 15_000);
  return 'download';
}

/**
 * Removes Remotion OPFS temp files so browser storage never accumulates across renders.
 */
export async function purgeRenderTempFiles() {
  let removed = 0;
  try {
    if (navigator.storage?.getDirectory) {
      const root = await navigator.storage.getDirectory();
      const names = [];
      for await (const [name] of root.entries()) {
        if (name.startsWith('__remotion_render:')) names.push(name);
      }
      for (const name of names) {
        try { await root.removeEntry(name); removed++; } catch { /* in use */ }
      }
    }
  } catch { /* OPFS unavailable */ }
  return removed;
}

export async function getBrowserStorageMb() {
  try {
    if (!navigator.storage?.estimate) return null;
    const {usage} = await navigator.storage.estimate();
    return typeof usage === 'number' ? usage / (1024 * 1024) : null;
  } catch {
    return null;
  }
}
