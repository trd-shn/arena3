import {renderMediaOnWeb} from '@remotion/web-renderer';
import {
  AudioBufferSource,
  EncodedPacket,
  EncodedPacketSink,
  EncodedVideoPacketSource,
  Input,
  BlobSource,
  MP4,
  Mp4OutputFormat,
  Output,
  StreamTarget,
} from 'mediabunny';
import {ChatVideo} from '../remotion-chat/src/video.jsx';
import {getSkin} from '../remotion-chat/src/skins.js';
import {toFileSystemWritable} from './exportVideo.js';

export const CHUNK_SECONDS = 8;
const JOBS_DIR = 'mesaj-jobs';

function fnv1a(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

export function resolveLook(story, look = null) {
  const platform = look?.platform ?? story.platform ?? 'whatsapp';
  const theme = look?.theme ?? story.theme ?? 'light';
  const skin = getSkin(platform, theme);
  const wallpaper = look?.wallpaper ?? story.wallpaper ?? 'default';
  const rawDim = look?.wallpaperDim ?? story.wallpaperDim ?? (theme === 'dark' ? 0.55 : skin.defaultDim);
  const wallpaperDim = Math.round(Math.max(0, Math.min(0.85, rawDim)) * 1000) / 1000;
  const wallpaperVeil = look?.wallpaperVeil ?? story.wallpaperVeil ?? (theme === 'dark' ? 'dark' : 'light');
  return {platform, theme, wallpaper, wallpaperDim, wallpaperVeil};
}

export function computeJobKey({storyKey, story, look, scale = 1}) {
  const resolved = resolveLook(story, look);
  const payload = JSON.stringify({
    v: 2,
    storyKey,
    fps: story.fps,
    durationInFrames: story.durationInFrames,
    masterAudio: story.masterAudio,
    look: resolved,
    scale,
  });
  return `job_${fnv1a(payload)}_${story.durationInFrames}`;
}

function supportsOpfs() {
  return typeof navigator !== 'undefined' && Boolean(navigator.storage?.getDirectory);
}

async function getRootDir(create = false) {
  if (!supportsOpfs()) return null;
  const root = await navigator.storage.getDirectory();
  if (!create) {
    try { return await root.getDirectoryHandle(JOBS_DIR, {create: false}); } catch { return null; }
  }
  return root.getDirectoryHandle(JOBS_DIR, {create: true});
}

async function getJobDir(jobKey, create = false) {
  const base = await getRootDir(create);
  if (!base) return null;
  if (!create) {
    try { return await base.getDirectoryHandle(jobKey, {create: false}); } catch { return null; }
  }
  return base.getDirectoryHandle(jobKey, {create: true});
}

async function readJsonFile(dir, name) {
  try {
    const fh = await dir.getFileHandle(name, {create: false});
    return JSON.parse(await (await fh.getFile()).text());
  } catch {
    return null;
  }
}

async function writeJsonFile(dir, name, obj) {
  const fh = await dir.getFileHandle(name, {create: true});
  const w = await fh.createWritable();
  await w.write(JSON.stringify(obj));
  await w.close();
}

async function fileSizeIfExists(dir, name) {
  try {
    const fh = await dir.getFileHandle(name, {create: false});
    return (await fh.getFile()).size;
  } catch {
    return -1;
  }
}

const chunkName = i => `chunk-${String(i).padStart(4, '0')}.part`;

export async function inspectRenderJob({storyKey, story, look, scale = 1, filename = 'video.mp4'}) {
  const jobKey = computeJobKey({storyKey, story, look, scale});
  if (!supportsOpfs()) {
    return {jobKey, opfs: false, doneCount: 0, totalChunks: Math.ceil(story.durationInFrames / (CHUNK_SECONDS * story.fps)), hasFinal: false, autoResume: false, file: null};
  }
  const chunkFrames = Math.round(CHUNK_SECONDS * story.fps);
  const totalChunks = Math.ceil(story.durationInFrames / chunkFrames);
  const dir = await getJobDir(jobKey, false);
  if (!dir) return {jobKey, opfs: true, doneCount: 0, totalChunks, hasFinal: false, autoResume: false, file: null};
  const manifest = await readJsonFile(dir, 'manifest.json');
  if (!manifest || manifest.jobKey !== jobKey) {
    return {jobKey, opfs: true, doneCount: 0, totalChunks, hasFinal: false, autoResume: false, file: null};
  }
  let doneCount = 0;
  for (let i = 0; i < totalChunks; i++) {
    const expected = manifest.done?.[i];
    if (!expected) break;
    const actual = await fileSizeIfExists(dir, chunkName(i));
    if (actual !== expected || actual < 512) break;
    doneCount++;
  }
  let file = null;
  let hasFinal = false;
  if (manifest.finalSize && doneCount === totalChunks) {
    const actual = await fileSizeIfExists(dir, 'final.part');
    if (actual === manifest.finalSize && actual > 1024) {
      hasFinal = true;
      const raw = await (await dir.getFileHandle('final.part')).getFile();
      file = new File([raw], filename, {type: 'video/mp4', lastModified: manifest.updatedAt || Date.now()});
    }
  }
  return {
    jobKey,
    opfs: true,
    doneCount,
    totalChunks,
    hasFinal,
    autoResume: Boolean(manifest.autoResume) && !hasFinal,
    file,
  };
}

export async function setJobAutoResume(jobKey, value) {
  const dir = await getJobDir(jobKey, false);
  if (!dir) return;
  const manifest = await readJsonFile(dir, 'manifest.json');
  if (!manifest) return;
  manifest.autoResume = Boolean(value);
  manifest.updatedAt = Date.now();
  await writeJsonFile(dir, 'manifest.json', manifest);
}

export async function discardRenderJob(jobKey) {
  const base = await getRootDir(false);
  if (!base) return;
  try { await base.removeEntry(jobKey, {recursive: true}); } catch { /* already gone */ }
}

async function assembleFinalMp4({dir, story, totalChunks, chunkFrames, signal, onProgress}) {
  const fps = story.fps;
  const audioUrl = `${import.meta.env.BASE_URL}${story.masterAudio || story.dialogueSrc || ''}`;
  const res = await fetch(audioUrl, {signal});
  if (!res.ok) throw new Error('Ses dosyası yüklenemedi.');
  const audioBytes = await res.arrayBuffer();
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  const offlineCtx = new OfflineAudioContext(1, 48000, 48000);
  const audioBuffer = await offlineCtx.decodeAudioData(audioBytes);

  const finalHandle = await dir.getFileHandle('final.part', {create: true});
  const finalWritable = await finalHandle.createWritable();
  const output = new Output({
    format: new Mp4OutputFormat(),
    target: new StreamTarget(toFileSystemWritable(finalWritable)),
  });

  let videoSource = null;
  let audioSource = null;
  let started = false;
  try {
    const firstHandle = await dir.getFileHandle(chunkName(0));
    const firstInput = new Input({source: new BlobSource(await firstHandle.getFile()), formats: [MP4]});
    const firstTrack = await firstInput.getPrimaryVideoTrack();
    if (!firstTrack?.codec) throw new Error('İlk video parçası okunamadı.');
    videoSource = new EncodedVideoPacketSource(firstTrack.codec);
    firstInput.dispose();

    output.addVideoTrack(videoSource);
    audioSource = new AudioBufferSource({codec: 'aac', bitrate: 160000});
    output.addAudioTrack(audioSource);
    await output.start();
    started = true;

    for (let i = 0; i < totalChunks; i++) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      const fh = await dir.getFileHandle(chunkName(i));
      const input = new Input({source: new BlobSource(await fh.getFile()), formats: [MP4]});
      try {
        const track = await input.getPrimaryVideoTrack();
        const decoderConfig = await track.getDecoderConfig();
        const sink = new EncodedPacketSink(track);
        const offsetSec = (i * chunkFrames) / fps;
        let baseTs = null;
        let isFirstPacket = true;
        for await (const pkt of sink.packets()) {
          if (baseTs === null) baseTs = pkt.timestamp;
          const ts = pkt.timestamp - baseTs + offsetSec;
          const seq = pkt.sequenceNumber >= 0 ? pkt.sequenceNumber + i * 100000 : -1;
          const shifted = new EncodedPacket(pkt.data, pkt.type, ts, pkt.duration, seq);
          await videoSource.add(shifted, isFirstPacket && decoderConfig ? {decoderConfig} : undefined);
          isFirstPacket = false;
        }
      } finally {
        input.dispose();
      }
      onProgress?.(0.94 + 0.04 * ((i + 1) / totalChunks));
    }
    videoSource.close();
    await audioSource.add(audioBuffer);
    audioSource.close();
    onProgress?.(0.99);
    await output.finalize();
  } catch (err) {
    if (started) { try { await output.cancel(); } catch { /* ignore */ } }
    try { await finalWritable.abort(); } catch { /* ignore */ }
    throw err;
  }
  try { await finalWritable.close(); } catch { /* StreamTarget may close it */ }
  const size = (await finalHandle.getFile()).size;
  if (size < 1024) throw new Error('Birleştirilen MP4 boş kaldı.');
  return size;
}

/**
 * Chunked, crash-safe MP4 render into OPFS:
 * - 4s video-only chunks (no per-frame audio extraction -> much faster)
 * - Each finished chunk is committed to OPFS manifest immediately
 * - Page reload / tab kill resumes at first missing chunk
 * - Audio is encoded once at the end and muxed without re-encoding video
 */
export async function renderStoryMp4Resumable({storyKey, story, look = null, scale = 1, filename = 'video.mp4', signal = null, onProgress, onStage}) {
  const resolved = resolveLook(story, look);
  const jobKey = computeJobKey({storyKey, story, look: resolved, scale});
  const fps = story.fps;
  const chunkFrames = Math.round(CHUNK_SECONDS * fps);
  const totalChunks = Math.ceil(story.durationInFrames / chunkFrames);

  if (!supportsOpfs()) {
    onStage?.('rendering');
    const {renderStoryMp4} = await import('./exportVideo.js');
    return renderStoryMp4({storyKey, story, look: resolved, scale, signal, onProgress: ({progress}) => onProgress?.(progress)});
  }

  try { await navigator.storage.persist?.(); } catch { /* best effort */ }
  const dir = await getJobDir(jobKey, true);
  let manifest = (await readJsonFile(dir, 'manifest.json')) || {jobKey, done: {}, finalSize: null};
  if (manifest.jobKey !== jobKey) manifest = {jobKey, done: {}, finalSize: null};
  manifest.autoResume = true;
  manifest.updatedAt = Date.now();
  await writeJsonFile(dir, 'manifest.json', manifest);

  if (manifest.finalSize && (await fileSizeIfExists(dir, 'final.part')) === manifest.finalSize) {
    const raw = await (await dir.getFileHandle('final.part')).getFile();
    onProgress?.(1);
    return new File([raw], filename, {type: 'video/mp4'});
  }

  let startChunk = 0;
  while (startChunk < totalChunks) {
    const expected = manifest.done?.[startChunk];
    if (!expected || (await fileSizeIfExists(dir, chunkName(startChunk))) !== expected) break;
    startChunk++;
  }

  onStage?.('rendering');
  for (let i = startChunk; i < totalChunks; i++) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const from = i * chunkFrames;
    const to = Math.min(story.durationInFrames - 1, from + chunkFrames - 1);
    const partHandle = await dir.getFileHandle(chunkName(i), {create: true});
    // Truncate stale partial file before writing
    let closed = false;
    let lastErr = null;
    for (const accel of ['no-preference', 'prefer-software']) {
      const partWritable = await partHandle.createWritable({keepExistingData: false});
      closed = false;
      try {
        await renderMediaOnWeb({
          composition: {
            id: `mesaj-chunk-${storyKey}`,
            component: ChatVideo,
            width: 720,
            height: 1280,
            fps,
            durationInFrames: story.durationInFrames,
          },
          inputProps: {
            dialogueSrc: null,
            storyData: story,
            uiSounds: false,
            contactName: story.contactName,
            showSafeGuides: false,
            useMediaAudio: false,
            muteAudio: true,
            ...resolved,
          },
          container: 'mp4',
          muted: true,
          scale,
          frameRange: [from, to],
          hardwareAcceleration: accel,
          keyframeIntervalInSeconds: 2,
          pageResponsiveness: 'low',
          outputWritable: toFileSystemWritable(partWritable),
          licenseKey: 'free-license',
          logLevel: 'error',
          mediaCacheSizeInBytes: 32 * 1024 * 1024,
          signal,
          onProgress: ({progress: cp}) => {
            onProgress?.(((i + (cp || 0)) / totalChunks) * 0.94, {chunk: i, totalChunks});
          },
        });
        try { await partWritable.close(); } catch { /* already closed */ }
        closed = true;
        lastErr = null;
        break;
      } catch (err) {
        lastErr = err;
        if (!closed) { try { await partWritable.abort(); } catch { /* ignore */ } }
        if (signal?.aborted || !/not supported|encoder|codec/i.test(err?.message || '')) throw err;
      }
    }
    if (!closed && lastErr) throw lastErr;
    const size = (await partHandle.getFile()).size;
    if (size < 512) throw new Error(`Parça ${i + 1} yazılamadı.`);
    manifest.done[i] = size;
    manifest.updatedAt = Date.now();
    await writeJsonFile(dir, 'manifest.json', manifest);
    onProgress?.(((i + 1) / totalChunks) * 0.94, {chunk: i + 1, totalChunks});
  }

  onStage?.('finalizing');
  const finalSize = await assembleFinalMp4({
    dir, story, totalChunks, chunkFrames, signal,
    onProgress: p => onProgress?.(p, {chunk: totalChunks, totalChunks}),
  });
  manifest.finalSize = finalSize;
  manifest.autoResume = false;
  manifest.updatedAt = Date.now();
  await writeJsonFile(dir, 'manifest.json', manifest);

  const raw = await (await dir.getFileHandle('final.part')).getFile();
  onProgress?.(1, {chunk: totalChunks, totalChunks});
  return new File([raw], filename, {type: 'video/mp4', lastModified: Date.now()});
}

/** Remove old finished/stale jobs, keeping at most `keepKeys` (current look/story). */
export async function pruneOldRenderJobs(keepKeys = []) {
  const keep = new Set(keepKeys.filter(Boolean));
  const base = await getRootDir(false);
  if (!base) return 0;
  let removed = 0;
  const names = [];
  for await (const [name, handle] of base.entries()) {
    if (handle.kind === 'directory' && !keep.has(name)) names.push(name);
  }
  for (const name of names) {
    try {
      const dir = await base.getDirectoryHandle(name);
      const manifest = await readJsonFile(dir, 'manifest.json');
      // Keep unfinished jobs younger than 24h so switching skins back can still resume
      const freshUnfinished = !manifest?.finalSize && manifest?.updatedAt && (Date.now() - manifest.updatedAt < 24 * 3600 * 1000);
      if (freshUnfinished) continue;
      await base.removeEntry(name, {recursive: true});
      removed++;
    } catch { /* in use */ }
  }
  return removed;
}

export async function purgeAllRenderJobs() {
  const root = await navigator.storage?.getDirectory?.();
  if (!root) return;
  try { await root.removeEntry(JOBS_DIR, {recursive: true}); } catch { /* none */ }
}
