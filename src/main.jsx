import React, {useEffect, useMemo, useRef, useState} from 'react';
import {createRoot} from 'react-dom/client';
import {Player} from '@remotion/player';
import {ChatVideo} from '../remotion-chat/src/video.jsx';
import santajStory from '../remotion-chat/src/santaj-story.json';
import bankaStory from '../remotion-chat/src/banka-story.json';
import maasStory from '../remotion-chat/src/maas-story.json';
import dugunStory from '../remotion-chat/src/dugun-story.json';
import yatirimStory from '../remotion-chat/src/yatirim-story.json';
import patronStory from '../remotion-chat/src/patron-story.json';
import yapayzekaStory from '../remotion-chat/src/yapayzeka-story.json';
import WALLPAPERS from '../remotion-chat/src/wallpapers.json';
import WALLPAPER_CATALOG from '../remotion-chat/src/wallpapers.catalog.json';
import {PLATFORMS, getSkin} from '../remotion-chat/src/skins.js';
import {EXPORT_QUALITIES, checkMp4Support, downloadMp4File, fileNameFor, getBrowserStorageMb, purgeRenderTempFiles, renderStoryMp4, shareMp4File, toFileSystemWritable, supportsFolderPicker, supportsNativeShare} from './exportVideo.js';
import {discardRenderJob, inspectRenderJob, pruneOldRenderJobs, purgeAllRenderJobs, renderStoryMp4Resumable, setJobAutoResume} from './resumableRender.js';
import './styles.css';

const STORIES = {
  yapayzeka: {
    data: yapayzekaStory,
    headline: <>Yapay zekâ sevgilimi<br/><em>benden iyi tanıyor!</em></>,
    description: 'Merto sevgilisini analiz ettirdiğini sanıyor; Aga ise yapay zekânın aslında kimi çözdüğünü fark ediyor.',
    out: 'out/yapay-zeka-sevgili.mp4',
    sceneDefs: [[0, 'Yapay zekâ analizi'], ['z09', 'Mesafe koy'], ['z15', 'Daha az telefon'], ['z20', 'Kendi fotoğrafın mı?'], ['z21', 'LAN! 💀']],
  },
  patron: {
    data: patronStory,
    headline: <>Patron beni<br/><em>işten çıkaramaz!</em></>,
    description: 'Merto patrona meydan okuyup toplantıyı terk ettiğini anlatıyor; Aga ise devrimin tam mesai bitimine denk geldiğini fark ediyor.',
    out: 'out/patron-isten-cikaramaz.mp4',
    sceneDefs: [[0, 'Patronla papaz oldum'], ['p09', 'Toplantı bitmişti'], ['p13', 'Çıkışımı vermişler'], ['p14', 'Erken kutlama']],
  },
  yatirim: {
    data: yatirimStory,
    headline: <>Ben artık<br/><em>yatırımcıyım!</em></>,
    description: 'Merto 300 liralık dev sermayesiyle yatırım dünyasına giriş yapıyor; Kankiş ise portföyün gerçek getirisini sorguluyor.',
    out: 'out/ben-artik-yatirmciyim.mp4',
    sceneDefs: [[0, '300 lira sermaye'], ['y06', 'Deneme sürümü'], ['y13', 'Zarar tablosu'], ['y16', 'Sponsorluk']],
  },
  dugun: {
    data: dugunStory,
    headline: <>Eski sevgilim<br/><em>evleniyormuş!</em></>,
    description: 'Burak artık onu hiç düşünmüyor; sadece gece üçte düğün fotoğraflarına, gelinlik fiyatına ve salon konumuna bakmış.',
    out: 'out/eski-sevgilim-evleniyormus.mp4',
    sceneDefs: [[0, 'Evleniyormuş'], ['d08', 'Gece üçte'], ['d13', 'Nereden biliyorsun?'], ['d16', 'Organizasyon takibi']],
  },
  maas: {
    data: maasStory,
    headline: <>Oğlum maaşım<br/><em>nihayet yattı!</em></>,
    description: 'Mert bu ay kesinlikle para biriktirmeye başlıyor; Emre ise planın küçük bir açığını yakalıyor.',
    out: 'out/maas-ve-birikim.mp4',
    sceneDefs: [[0, 'Maaş yattı'], ['m07', 'Kredi kartı planı'], ['m12', 'Maaşı beslemek'], ['m15', 'Beş yüz lira']],
  },
  santaj: {
    data: santajStory,
    headline: <>100 bin lira<br/><em>atmazsan…</em></>,
    description: 'Tarık’a otel fotoğraflarıyla şantaj yapan bilinmeyen numara, hiç beklemediği bir karşı teklifle köşeye sıkışıyor.',
    out: 'out/santajciya-ters-kose.mp4',
    readyVideo: 'videos/santajciya-ters-kose.mp4',
    sceneDefs: [[0, 'Şantaj'], ['s04', 'Karşı teklif'], ['s07', 'Benim, Seda!'], ['s10', 'Kapıcı Haydar abi']],
  },
  banka: {
    data: bankaStory,
    headline: <>Ben aslında<br/><em>çok zenginim.</em></>,
    description: 'Ali, Mert’e kimseye söylememesi gereken bir sır veriyor: bankalar onunla özel ilgileniyor.',
    out: 'out/banka-sirri.mp4',
    readyVideo: 'videos/banka-sirri.mp4',
    sceneDefs: [[0, 'Sır'], ['b04', 'Nasıl yani?'], ['b07', 'Hepsi.'], ['b09', 'Gerçek ortaya çıkıyor']],
  },
};

function formatClock(frame, fps) {
  const secs = Math.max(0, Math.floor(frame / fps));
  return `${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`;
}

function Icon({name,size=20}) {
  if(name==='pause') return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="currentColor"><path d="M7 5h4v14H7zm6 0h4v14h-4z"/></svg>;
  if(name==='volume') return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M17 9a4 4 0 0 1 0 6m2-9a8 8 0 0 1 0 12"/></svg>;
  if(name==='mute') return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 9v6h4l5 4V5L8 9zM17 9l5 6m0-6-5 6"/></svg>;
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="currentColor"><path d="m8 5 12 7-12 7z"/></svg>;
}


function formatMb(bytes) {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function ExportPanel({storyKey, story, look, onBeforeRender}) {
  const lookKey = `${look.platform}|${look.theme}|${look.wallpaper}|${look.wallpaperDim ?? ''}|${look.wallpaperVeil ?? ''}`;
  const [mp4Support, setMp4Support] = useState(null);
  const [quality, setQualityState] = useState(() => {
    try {
      const q = localStorage.getItem('mesaj-quality');
      return EXPORT_QUALITIES.some(x => x.id === q) ? q : '720p';
    } catch { return '720p'; }
  });
  const setQuality = q => { setQualityState(q); try { localStorage.setItem('mesaj-quality', q); } catch {} };
  const [phase, setPhase] = useState('idle'); // idle | rendering | finalizing | ready | error
  const [stage, setStage] = useState('rendering');
  const [progress, setProgress] = useState(0);
  const [chunkInfo, setChunkInfo] = useState({chunk: 0, totalChunks: 0});
  const [jobInfo, setJobInfo] = useState({jobKey: null, doneCount: 0, totalChunks: 0, opfs: true});
  const [blob, setBlob] = useState(null);
  const [message, setMessage] = useState('');
  const [savedNote, setSavedNote] = useState('');
  const [storageMb, setStorageMb] = useState(null);
  const abortRef = useRef(null);
  const wakeLockRef = useRef(null);
  const jobKeyRef = useRef(null);
  const startRenderRef = useRef(null);
  const autoStartedRef = useRef(null);
  const filename = fileNameFor(storyKey, story);
  const canPickFolder = useMemo(() => supportsFolderPicker(), []);
  const canShare = useMemo(() => supportsNativeShare(), []);
  const scale = EXPORT_QUALITIES.find(q => q.id === quality)?.scale ?? 1;
  const isBusy = phase === 'rendering' || phase === 'finalizing';

  const refreshStorage = async () => setStorageMb(await getBrowserStorageMb());

  const acquireWakeLock = async () => {
    try {
      if ('wakeLock' in navigator && document.visibilityState === 'visible') {
        wakeLockRef.current = await navigator.wakeLock.request('screen');
      }
    } catch { /* best effort */ }
  };
  const releaseWakeLock = () => {
    try { wakeLockRef.current?.release(); } catch { /* ignore */ }
    wakeLockRef.current = null;
  };

  useEffect(() => {
    const onVis = () => { if (isBusy) acquireWakeLock(); };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [isBusy]);

  useEffect(() => {
    let alive = true;
    const prevJob = jobKeyRef.current;
    abortRef.current?.abort();
    releaseWakeLock();
    if (prevJob) setJobAutoResume(prevJob, false).catch(() => {});
    setPhase('idle'); setProgress(0); setBlob(null); setMessage('');
    setChunkInfo({chunk: 0, totalChunks: 0});
    (async () => {
      await purgeRenderTempFiles();
      const [info, sup] = await Promise.all([
        inspectRenderJob({storyKey, story, look, scale, filename}).catch(() => null),
        checkMp4Support({scale}).catch(() => ({canRender: false, reason: 'MP4 desteği kontrol edilemedi.'})),
      ]);
      if (!alive) return;
      setMp4Support(sup);
      if (info) {
        jobKeyRef.current = info.jobKey;
        setJobInfo(info);
        setChunkInfo({chunk: info.doneCount, totalChunks: info.totalChunks});
        pruneOldRenderJobs([info.jobKey]).then(refreshStorage);
        if (info.hasFinal && info.file) {
          setBlob(info.file); setProgress(1); setPhase('ready');
        } else if (info.autoResume && sup.canRender && autoStartedRef.current !== info.jobKey) {
          autoStartedRef.current = info.jobKey;
          setSavedNote(`Sayfa yenilendi — ${info.doneCount}/${info.totalChunks}. parçadan otomatik devam ediliyor.`);
          startRenderRef.current?.(true);
        } else if (info.doneCount > 0) {
          setProgress((info.doneCount / info.totalChunks) * 0.94);
        }
      }
      refreshStorage();
    })();
    return () => { alive = false; };
  }, [storyKey, lookKey, quality]);

  useEffect(() => () => { abortRef.current?.abort(); releaseWakeLock(); }, []);

  function runGuarded(fn) {
    return async () => {
      setMessage(''); setSavedNote('');
      try { await fn(); } catch (err) { setMessage(err?.message || 'İşlem tamamlanamadı.'); }
      refreshStorage();
    };
  }

  async function writeBlobWithPicker(b) {
    const handle = await window.showSaveFilePicker({
      suggestedName: filename,
      types: [{description: 'MP4 Video', accept: {'video/mp4': ['.mp4']}}],
    });
    const writable = await handle.createWritable();
    await writable.write(b);
    await writable.close();
    setSavedNote('Seçtiğin klasöre kaydedildi ✓');
  }

  async function startRender(isAutoResume = false) {
    if (abortRef.current && !abortRef.current.signal.aborted) return;
    onBeforeRender?.();
    if (!isAutoResume) setSavedNote('');
    setMessage('');
    const support = mp4Support || await checkMp4Support({scale});
    if (!support.canRender) { setPhase('error'); setMessage(support.reason); return; }

    const ctrl = new AbortController();
    abortRef.current = ctrl;
    const thisJobKey = jobKeyRef.current;
    setPhase('rendering'); setStage('rendering');
    if (!jobInfo.doneCount) setProgress(0);
    await acquireWakeLock();
    try {
      const outFile = await renderStoryMp4Resumable({
        storyKey, story, look, scale, filename, signal: ctrl.signal,
        onStage: st => { setStage(st); setPhase(st === 'finalizing' ? 'finalizing' : 'rendering'); },
        onProgress: (p, meta) => {
          setProgress(Math.max(0, Math.min(1, p || 0)));
          if (meta) setChunkInfo(meta);
        },
      });
      if (ctrl.signal.aborted) return;
      setBlob(outFile); setProgress(1); setPhase('ready');
      setJobInfo(j => ({...j, doneCount: j.totalChunks}));
      setSavedNote('MP4 hazır ✓ Sayfayı yenilesen bile tekrar üretmeden kaydedebilirsin.');
    } catch (err) {
      if (err?.name === 'AbortError' || ctrl.signal.aborted) {
        setPhase('idle');
        inspectRenderJob({storyKey, story, look, scale, filename}).then(info => {
          setJobInfo(info); setChunkInfo({chunk: info.doneCount, totalChunks: info.totalChunks});
        }).catch(() => {});
      } else {
        if (thisJobKey) setJobAutoResume(thisJobKey, false).catch(() => {});
        setPhase('error');
        setMessage(err?.message || 'MP4 oluşturulamadı. Biten parçalar kaydedildi; tekrar deneyince kaldığı yerden devam eder.');
      }
    } finally {
      releaseWakeLock();
      if (abortRef.current === ctrl) abortRef.current = null;
      refreshStorage();
    }
  }
  startRenderRef.current = startRender;

  const cancelRender = runGuarded(async () => {
    if (jobKeyRef.current) await setJobAutoResume(jobKeyRef.current, false);
    abortRef.current?.abort();
    setSavedNote('Duraklatıldı. Biten parçalar silinmedi; “Devam et” ile kaldığı yerden sürer.');
  });

  const restartFromZero = runGuarded(async () => {
    if (jobKeyRef.current) await discardRenderJob(jobKeyRef.current);
    setJobInfo(j => ({...j, doneCount: 0}));
    setChunkInfo({chunk: 0, totalChunks: jobInfo.totalChunks});
    setProgress(0); setBlob(null); setPhase('idle');
    await startRender(false);
  });

  const saveRendered = runGuarded(async () => {
    if (!blob) return;
    if (canPickFolder) await writeBlobWithPicker(blob);
    else if (canShare) {
      const r = await shareMp4File(blob, filename);
      if (r === 'share') setSavedNote('Menü açıldı: “Dosyalara Kaydet” / “Drive” / “Dosyalar” ile klasör seç. MP4 burada da saklı kalıyor.');
      else setSavedNote('Paylaşım kapatıldı; video silinmedi, istediğinde tekrar dokun.');
    } else {
      downloadMp4File(blob, filename);
      setSavedNote('İndirilenler klasörüne gönderildi ✓');
    }
  });

  const clearTemp = runGuarded(async () => {
    if (jobKeyRef.current) await setJobAutoResume(jobKeyRef.current, false);
    abortRef.current?.abort();
    releaseWakeLock();
    await purgeAllRenderJobs();
    const removed = await purgeRenderTempFiles();
    setBlob(null); setPhase('idle'); setProgress(0);
    setJobInfo(j => ({...j, doneCount: 0}));
    setChunkInfo(c => ({chunk: 0, totalChunks: c.totalChunks}));
    await refreshStorage();
    setSavedNote(`Geçici dosyalar temizlendi ✓${removed ? ` (${removed} sistem dosyası)` : ''}`);
  });

  const platLabel = PLATFORMS.find(p => p.id === look.platform)?.label || look.platform;
  const wpLabel = WALLPAPERS.find(w => w.id === look.wallpaper)?.title || (look.wallpaper === 'default' ? 'Varsayılan arka plan' : look.wallpaper);
  const dimOut = Math.round((look.wallpaperDim ?? (look.theme === 'dark' ? 0.55 : getSkin(look.platform, look.theme).defaultDim)) * 100);
  const veilOut = look.wallpaperVeil ?? (look.theme === 'dark' ? 'dark' : 'light');
  const hasPartial = jobInfo.doneCount > 0 && jobInfo.doneCount < jobInfo.totalChunks;

  const copyLookCode = runGuarded(async () => {
    const code = `${storyKey}: ${look.platform} | ${look.theme} | ${look.wallpaper} | ${veilOut} | ${dimOut}`;
    try {
      await navigator.clipboard.writeText(code);
      setSavedNote(`Ayar kodu kopyalandı ✓ Sohbete yapıştır: ${code}`);
    } catch {
      setSavedNote(`Şu satırı sohbete yaz: ${code}`);
    }
  });

  return <div className="export-card" aria-label="MP4 kaydet">
    <div className="export-top">
      <span className="export-title">1,2× MP4 · {platLabel} · {look.theme === 'dark' ? 'Koyu' : 'Açık'}{look.wallpaper !== 'default' ? ` · ${wpLabel}` : ''}</span>
      <span className="export-badge">Yarım kalmaz</span>
    </div>

    <div style={{marginTop: 8, display: 'grid', gap: 8}}>
      <div className="export-top" style={{marginBottom: 0}}>
        <span style={{fontSize: 10.5, color: '#53675a', fontWeight: 700}}>Kalite</span>
        <select className="export-quality" aria-label="Video kalitesi" value={quality} disabled={isBusy} onChange={e => setQuality(e.target.value)}>
          {EXPORT_QUALITIES.map(q => <option key={q.id} value={q.id}>{q.label}</option>)}
        </select>
      </div>

      {!isBusy && phase !== 'ready' && (
        mp4Support && !mp4Support.canRender ? (
          <>
            <p className="export-hint" style={{margin: 0, color: '#9a3412'}}>{mp4Support.reason} Ayar kodunu kopyalayıp sohbete yapıştırabilirsin.</p>
            <button type="button" className="export-primary" onClick={copyLookCode}>Ayar kodunu kopyala</button>
          </>
        ) : (
          <>
            <button type="button" className="export-primary" onClick={() => startRender(false)}>
              {hasPartial ? `Devam et (${jobInfo.doneCount}/${jobInfo.totalChunks} parça hazır)` : phase === 'error' ? 'Kaldığı yerden tekrar dene' : 'Hızlı MP4 oluştur (1,2×)'}
            </button>
            <p className="export-hint" style={{margin: 0}}>
              {hasPartial
                ? `${jobInfo.doneCount} parça telefonda hazır. Sayfayı yenilesen de sıfırdan başlamaz.`
                : '8 sn’lik parçalar halinde kaydeder; sayfa yenilense bile kaldığı yerden devam eder.'}
            </p>
            {(hasPartial || phase === 'error') && jobInfo.opfs && (
              <button type="button" className="export-inline-link" style={{justifySelf: 'start'}} onClick={restartFromZero}>Baştan başla</button>
            )}
          </>
        )
      )}

      {isBusy && (
        <div className="export-progress-wrap">
          <div className="export-progress-info">
            <span>
              {stage === 'finalizing'
                ? `Ses ekleniyor ve birleştiriliyor… %${Math.round(progress * 100)}`
                : `Parça ${Math.min(chunkInfo.chunk + 1, chunkInfo.totalChunks || 1)}/${chunkInfo.totalChunks || '…'} · %${Math.round(progress * 100)}`}
            </span>
            <button type="button" className="export-cancel" onClick={cancelRender}>Duraklat</button>
          </div>
          <div className="export-bar"><div style={{width: `${Math.max(2, progress * 100)}%`}} /></div>
          <span className="export-hint">
            {stage === 'finalizing'
              ? 'Video kareleri hazır; ses tek seferde ekleniyor (birkaç saniye).'
              : 'Her biten parça telefona yazılır. Sayfa yenilenirse otomatik devam eder.'}
          </span>
        </div>
      )}

      {phase === 'ready' && (
        <div className="export-ready">
          <div className="export-file-line"><span>✓ {filename}</span><span>{blob ? formatMb(blob.size) : ''}</span></div>
          <button type="button" className="export-primary" onClick={saveRendered}>
            {canPickFolder ? 'Klasör seçerek kaydet' : canShare ? 'Klasöre kaydet / Paylaş' : 'MP4’ü indir'}
          </button>
          {!canPickFolder && <button type="button" className="export-ready-btn" style={{marginTop: 0}} onClick={() => { downloadMp4File(blob, filename); setSavedNote('İndirilenler klasörüne gönderildi ✓'); }}>İndirilenler’e indir</button>}
          <button type="button" className="export-inline-link" style={{justifySelf: 'start', marginTop: 4}} onClick={restartFromZero}>Aynı ayarla yeniden üret</button>
        </div>
      )}
    </div>

    {message && <p className="export-error" role="alert">{message}</p>}
    {savedNote && <p className="export-saved">{savedNote}</p>}
    <div className="export-storage-row">
      <span>Tarayıcı alanı: {storageMb === null ? '—' : `${storageMb.toFixed(1)} MB`}</span>
      <button type="button" onClick={clearTemp}>Geçici dosyaları temizle</button>
    </div>
  </div>;
}


const WP_CATS = [
  ['all', 'Tümü'], ['erkek', 'Erkek'], ['manzara', 'Manzara'], ['kadin', 'Kadın'], ['uzay', 'Uzay'], ['genel', 'Genel'],
];

function storyDefaultLook(story) {
  return {
    platform: story.platform || 'whatsapp',
    theme: story.theme || 'light',
    wallpaper: story.wallpaper || 'default',
    wallpaperDim: typeof story.wallpaperDim === 'number' ? story.wallpaperDim : null,
    wallpaperVeil: story.wallpaperVeil || null,
  };
}

function readStoredLooks() {
  try { return JSON.parse(localStorage.getItem('mesaj-looks') || '{}'); } catch { return {}; }
}

function readUrlLook(storyKey, story) {
  const p = new URLSearchParams(window.location.search);
  if ((p.get('story') || storyKey) !== storyKey) return null;
  if (!p.has('platform') && !p.has('theme') && !p.has('wp')) return null;
  const def = storyDefaultLook(story);
  const dim = p.has('dim') ? Number(p.get('dim')) : NaN;
  return {
    platform: PLATFORMS.some(x => x.id === p.get('platform')) ? p.get('platform') : def.platform,
    theme: p.get('theme') === 'dark' ? 'dark' : (p.get('theme') === 'light' ? 'light' : def.theme),
    wallpaper: p.get('wp') || def.wallpaper,
    wallpaperDim: Number.isFinite(dim) ? Math.max(0, Math.min(80, dim)) / 100 : def.wallpaperDim,
    wallpaperVeil: p.get('veil') === 'dark' ? 'dark' : (p.get('veil') === 'light' ? 'light' : def.wallpaperVeil),
  };
}

function LookSettings({storyKey, story, look, onChange, onReset}) {
  const [cat, setCat] = useState('all');
  const [note, setNote] = useState('');
  const skin = getSkin(look.platform, look.theme);
  const shown = WALLPAPERS.filter(w => cat === 'all' || w.cat === cat);
  const dimPct = Math.round((look.wallpaperDim ?? (look.theme === 'dark' ? 0.55 : skin.defaultDim)) * 100);
  const veil = look.wallpaperVeil ?? (look.theme === 'dark' ? 'dark' : 'light');

  useEffect(() => setNote(''), [storyKey]);

  function downloadJson() {
    const updated = {
      ...story,
      platform: look.platform,
      theme: look.theme,
      wallpaper: look.wallpaper,
      wallpaperDim: Number((dimPct / 100).toFixed(2)),
      wallpaperVeil: veil,
    };
    const blob = new Blob([JSON.stringify(updated, null, 2) + '\n'], {type: 'application/json'});
    downloadMp4File(blob, `${storyKey}-story.json`);
    setNote(`${storyKey}-story.json indirildi ✓`);
  }

  async function copyCode() {
    const code = `${storyKey}: ${look.platform} | ${look.theme} | ${look.wallpaper} | ${veil} | ${dimPct}`;
    try {
      await navigator.clipboard.writeText(code);
      setNote(`Kopyalandı ✓ Buraya yapıştır: ${code}`);
    } catch {
      setNote(`Şu satırı buraya yaz: ${code}`);
    }
  }
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setNote('Bu görünümün bağlantısı kopyalandı ✓');
    } catch {
      setNote('Bağlantı adres çubuğunda hazır.');
    }
  }

  return <div className="look-card" aria-label="Görünüm ayarları">
    <div className="look-row">
      <div className="look-seg" role="group" aria-label="Uygulama arayüzü">
        {PLATFORMS.map(p => (
          <button key={p.id} type="button" className={look.platform === p.id ? 'active' : ''} onClick={() => onChange({...look, platform: p.id})}>{p.label}</button>
        ))}
      </div>
      <div className="look-seg look-seg-sm" role="group" aria-label="Tema">
        <button type="button" className={look.theme === 'light' ? 'active' : ''} onClick={() => onChange({...look, theme: 'light'})}>Açık</button>
        <button type="button" className={look.theme === 'dark' ? 'active' : ''} onClick={() => onChange({...look, theme: 'dark'})}>Koyu</button>
      </div>
    </div>

    <details className="look-details">
      <summary>Arka plan seç <span>({WALLPAPERS.length}/{WALLPAPER_CATALOG.length} AI)</span></summary>
      <div className="look-cats">
        {WP_CATS.map(([id, label]) => <button key={id} type="button" className={cat === id ? 'active' : ''} onClick={() => setCat(id)}>{label}</button>)}
      </div>
      <div className="wp-grid">
        <button type="button" className={`wp-tile ${look.wallpaper === 'default' ? 'active' : ''}`} onClick={() => onChange({...look, wallpaper: 'default'})}>
          <span className="wp-default" style={{background: skin.paper, backgroundImage: skin.defaultWallpaper ? `url(${import.meta.env.BASE_URL}${skin.defaultWallpaper})` : 'none', backgroundSize: '54px 54px', color: skin.nameInk}}>Varsayılan</span>
        </button>
        {shown.map(w => (
          <button key={w.id} type="button" className={`wp-tile ${look.wallpaper === w.id ? 'active' : ''}`} title={w.title} onClick={() => onChange({...look, wallpaper: w.id})}>
            <img src={`${import.meta.env.BASE_URL}${w.thumb}`} alt={w.title} loading="lazy" width="108" height="192"/>
            <span>{w.title}</span>
          </button>
        ))}
      </div>
    </details>

    {look.wallpaper !== 'default' && (
      <div className="look-veil">
        <div className="look-seg look-seg-sm" role="group" aria-label="Maske rengi">
          <button type="button" className={veil === 'dark' ? 'active' : ''} onClick={() => onChange({...look, wallpaperVeil: 'dark'})}>Siyah maske</button>
          <button type="button" className={veil === 'light' ? 'active' : ''} onClick={() => onChange({...look, wallpaperVeil: 'light'})}>Beyaz maske</button>
        </div>
        <label className="look-dim">
          <span>Maske yoğunluğu: %{dimPct}</span>
          <input type="range" min="0" max="80" value={dimPct} onChange={e => onChange({...look, wallpaperDim: Number(e.target.value) / 100})}/>
        </label>
      </div>
    )}

    <div className="look-actions">
      <button type="button" className="look-save" onClick={copyCode}>Ayar kodunu kopyala</button>
      <button type="button" onClick={copyLink}>Link</button>
      <button type="button" onClick={downloadJson}>JSON</button>
      <button type="button" onClick={onReset}>Sıfırla</button>
    </div>
    {note && <p className="look-note">{note}</p>}
  </div>;
}

function InstallAppButton() {
  const [deferred, setDeferred] = useState(null);
  const [installed, setInstalled] = useState(() => window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true);
  const [showHelp, setShowHelp] = useState(false);

  useEffect(() => {
    const onPrompt = e => { e.preventDefault(); setDeferred(() => e); };
    const onInstalled = () => { setInstalled(true); setDeferred(null); setShowHelp(false); };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (installed) return <span className="header-state"><span className="live-dot"/> Uygulama</span>;
  const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);

  async function handleClick() {
    if (deferred) {
      deferred.prompt();
      const choice = await deferred.userChoice;
      if (choice?.outcome === 'accepted') { setDeferred(null); setShowHelp(false); return; }
    }
    setShowHelp(v => !v);
  }

  return <div className="install-wrap">
    <button type="button" className="install-btn" onClick={handleClick} aria-expanded={showHelp}>
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3v12m0 0 4-4m-4 4-4-4M5 17v2a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-2"/></svg>
      <span>Uygulamayı indir</span>
    </button>
    {showHelp && <div className="install-popover" role="dialog" aria-label="Uygulamayı yükleme">
      {isIos ? <>
        <strong>iPhone / iPad’e yükle</strong>
        <ol>
          <li>Safari’de <b>Paylaş</b> (kare içinde yukarı ok) simgesine dokun.</li>
          <li><b>Ana Ekrana Ekle</b> seçeneğini bul.</li>
          <li><b>Ekle</b> de; ana ekrandan uygulama gibi tam ekran açılır.</li>
        </ol>
      </> : <>
        <strong>Ana ekrana / bilgisayara yükle</strong>
        <p>Tarayıcı menüsünde (⋮) <b>Uygulamayı yükle</b> veya <b>Ana ekrana ekle</b> seçeneğine dokun. Yayınlandıktan sonra burada tek dokunuşla yükleme penceresi de açılır.</p>
      </>}
      <button type="button" className="install-close" onClick={() => setShowHelp(false)}>Kapat</button>
    </div>}
  </div>;
}

function App(){
  const playerRef=useRef(null);
  const [storyKey,setStoryKey]=useState(()=>{const q=new URLSearchParams(window.location.search).get('story');return STORIES[q]?q:'yapayzeka';});
  const [showGuides,setShowGuides]=useState(false);
  const [frame,setFrame]=useState(0);
  const [playing,setPlaying]=useState(false);
  const [started,setStarted]=useState(false);
  const [muted,setMuted]=useState(false);
  const [error,setError]=useState('');
  const [sessionLooks,setSessionLooks]=useState({});
  const [storedLooks,setStoredLooks]=useState(readStoredLooks);

  const entry=STORIES[storyKey];
  const story=entry.data;
  const FPS=story.fps;
  const VIDEO_DURATION=story.durationInFrames;
  const scenes=useMemo(()=>entry.sceneDefs.map(([ref,title])=>{
    const f=typeof ref==='number'?ref:(story.messages.find(m=>m.id===ref)?.startFrame??0);
    return {frame:f,stamp:formatClock(f,FPS),title};
  }),[entry,story,FPS]);
  const look=sessionLooks[storyKey]||readUrlLook(storyKey,story)||storedLooks[storyKey]||storyDefaultLook(story);
  const inputProps=useMemo(()=>({dialogueSrc:null,storyData:story,uiSounds:true,contactName:story.contactName,showSafeGuides:showGuides,...look}),[story,showGuides,look]);

  function syncLookUrl(key,next){
    const u=new URL(window.location.href);
    u.searchParams.set('story',key);
    u.searchParams.set('platform',next.platform);
    u.searchParams.set('theme',next.theme);
    u.searchParams.set('wp',next.wallpaper);
    if(next.wallpaperDim!=null) u.searchParams.set('dim',String(Math.round(next.wallpaperDim*100))); else u.searchParams.delete('dim');
    if(next.wallpaperVeil) u.searchParams.set('veil',next.wallpaperVeil); else u.searchParams.delete('veil');
    window.history.replaceState(null,'',u);
  }
  function updateLook(next){
    setSessionLooks(m=>({...m,[storyKey]:next}));
    setStoredLooks(m=>{const n={...m,[storyKey]:next};try{localStorage.setItem('mesaj-looks',JSON.stringify(n));}catch{}return n;});
    syncLookUrl(storyKey,next);
  }
  function resetLook(){
    const def=storyDefaultLook(story);
    setSessionLooks(m=>({...m,[storyKey]:def}));
    setStoredLooks(m=>{const n={...m};delete n[storyKey];try{localStorage.setItem('mesaj-looks',JSON.stringify(n));}catch{}return n;});
    syncLookUrl(storyKey,def);
  }

  useEffect(()=>{
    const player=playerRef.current;if(!player)return;
    const onFrame=e=>setFrame(e.detail.frame);
    const onPlay=()=>setPlaying(true),onPause=()=>setPlaying(false),onEnded=()=>setPlaying(false);
    const onError=e=>setError(e.detail.error?.message||'Önizleme yüklenemedi.');
    player.addEventListener('frameupdate',onFrame);player.addEventListener('seeked',onFrame);
    player.addEventListener('play',onPlay);player.addEventListener('pause',onPause);player.addEventListener('ended',onEnded);player.addEventListener('error',onError);
    return ()=>{player.removeEventListener('frameupdate',onFrame);player.removeEventListener('seeked',onFrame);player.removeEventListener('play',onPlay);player.removeEventListener('pause',onPause);player.removeEventListener('ended',onEnded);player.removeEventListener('error',onError);};
  },[]);

  function togglePlayback(){
    const player=playerRef.current;if(!player)return;
    if(player.isPlaying()){player.pause();return;}
    if(!started||player.getCurrentFrame()>=VIDEO_DURATION-2){player.seekTo(0);setFrame(0);}
    setStarted(true);player.play();
  }
  function seekTo(target){const player=playerRef.current;if(!player)return;const next=Math.max(0,Math.min(VIDEO_DURATION-1,Math.round(target)));setStarted(true);player.seekTo(next);setFrame(next);}
  function toggleSound(){const player=playerRef.current;if(!player)return;if(player.isMuted()){player.unmute();setMuted(false);}else{player.mute();setMuted(true);}}
  function changeStory(key){
    const player=playerRef.current;
    if(player){player.pause();player.seekTo(0);}
    setPlaying(false);setStarted(false);setFrame(0);setError('');setStoryKey(key);const nextStory=STORIES[key].data;const nextLook=storedLooks[key]||storyDefaultLook(nextStory);syncLookUrl(key,nextLook);
  }

  const sceneIndex=Math.max(0,scenes.findLastIndex(s=>frame>=s.frame));
  const progress=100*frame/(VIDEO_DURATION-1);
  return <div className="site">
    <header className="site-header">
      <div className="header-inner">
        <div className="brand"><span className="brand-mark">ms.</span><span>Mesaj Stüdyosu</span></div>
        <span className="project-label">{story.title} <i/> Reels şablonu</span>
        <InstallAppButton/>
      </div>
    </header>

    <main className="layout">
      <section className="story-column">
        <div className="eyebrow"><span/> SESLİ SOHBET VİDEOSU</div>
        <h1>{entry.headline}</h1>
        <p className="story-description">{entry.description}</p>
        <div className="meta-row"><span>9:16 DİKEY</span><i/>{story.messages.length} MESAJ<i/>{formatClock(VIDEO_DURATION,FPS)}</div>
        <div className="scene-list" aria-label="Sahneye atla">
          {scenes.map((scene,index)=><button key={scene.title} className={`scene-link ${sceneIndex===index?'active':''}`} onClick={()=>seekTo(scene.frame)}>
            <span className="scene-time">{scene.stamp}</span><span className="scene-title">{scene.title}</span><span className="scene-arrow">↗</span>
          </button>)}
        </div>
        <p className="safe-note">Kilitli Reels şablonu: mesajlar üst arayüzün altında (y 206+, BUGÜN altına kadar kayar), açıklama bandının üstünde (y ≤ 944 sabit) ve sağ ikon rayının solunda (x ≤ 598) kalır.</p>
      </section>

      <section className="preview-column" aria-label="Video önizlemesi">
        <div className="preview-heading" style={{gap:8}}>
          <select aria-label="Hikâye seç" value={storyKey} onChange={e=>changeStory(e.target.value)} style={{fontSize:10,fontWeight:700,padding:'4px 6px',borderRadius:6,border:'1px solid #d5e2d6',background:'#fbfcfa',color:'#355343',maxWidth:145}}>
            {Object.entries(STORIES).map(([k,v])=><option key={k} value={k}>{v.data.title}</option>)}
          </select>
          <button onClick={()=>setShowGuides(g=>!g)} style={{fontSize:10,fontWeight:800,padding:'4px 8px',borderRadius:6,border:`1px solid ${showGuides?'#ef4444':'#d5e2d6'}`,background:showGuides?'#fef2f2':'#fbfcfa',color:showGuides?'#b91c1c':'#355343'}}>
            Güvenli alan: {showGuides?'Açık':'Kapalı'}
          </button>
        </div>
        <div className="player-window">
          <Player ref={playerRef} component={ChatVideo} inputProps={inputProps} compositionWidth={720} compositionHeight={1280} durationInFrames={VIDEO_DURATION} fps={FPS} initialFrame={0} controls={false} autoPlay={false} clickToPlay={false} acknowledgeRemotionLicense style={{width:'100%',height:'100%'}}/>
          {!started&&<button className="poster-button" onClick={togglePlayback} aria-label="Videoyu baştan oynat"><span className="poster-play"><Icon name="play" size={20}/></span><span>Önizlemeyi oynat</span></button>}
        </div>
        <div className="player-controls">
          <button className="play-control" onClick={togglePlayback} aria-label={playing?'Duraklat':'Oynat'}><Icon name={playing?'pause':'play'}/></button>
          <span className="timecode">{formatClock(frame,FPS)}</span>
          <input className="seekbar" aria-label="Video zaman çizelgesi" type="range" min="0" max={VIDEO_DURATION-1} value={frame} style={{'--progress':`${progress}%`}} onChange={e=>seekTo(Number(e.target.value))}/>
          <span className="timecode muted-time">{formatClock(VIDEO_DURATION,FPS)}</span>
          <button className="sound-control" onClick={toggleSound} aria-label={muted?'Sesi aç':'Sesi kapat'}><Icon name={muted?'mute':'volume'}/></button>
        </div>
        <LookSettings storyKey={storyKey} story={story} look={look} onChange={updateLook} onReset={resetLook}/>
        <ExportPanel storyKey={storyKey} story={story} look={look} onBeforeRender={()=>playerRef.current?.pause()} />
        {error&&<p className="player-error" role="alert">{error}</p>}
        <p className="preview-footnote">Kırmızı alanlar Instagram/TikTok arayüzüdür; MP4’e katman eklenmez.</p>
      </section>
    </main>
    <footer className="site-footer"><span>MESAJ STÜDYOSU</span><span>MP4 • {fileNameFor(storyKey, story)}</span></footer>
  </div>;
}

if (import.meta.env.DEV || new URLSearchParams(window.location.search).has('qa')) {
  window.__mesajStudio = {STORIES, renderStoryMp4, checkMp4Support};
}

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {});
  });
}

createRoot(document.getElementById('root')).render(<App/>);
