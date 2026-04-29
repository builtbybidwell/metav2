
/* -----------------------------------------------------------------
 * Safe-zone definitions
 * Each placement has a target aspect (w/h) and inset percentages
 * of the placement frame that are reserved for Meta UI.
 * Sources: Meta Creative Hub / Ads Manager creative guidance.
 * ----------------------------------------------------------------- */
const PLACEMENTS = [
  { id: 'stories',     name: 'Stories (FB/IG)',  aspect: 9/16,  insets: { top: 0.13, bottom: 0.20, left: 0.00, right: 0.00 },
    note: 'Top: profile/sponsored. Bottom: caption + CTA.' },
  { id: 'reels',       name: 'Reels (FB/IG)',    aspect: 9/16,  insets: { top: 0.115, bottom: 0.35, left: 0.00, right: 0.13 },
    note: 'Heavy bottom UI: caption, audio, profile. Right column: actions.' },
  { id: 'feed_1_1',    name: 'Feed 1:1',         aspect: 1/1,   insets: { top: 0.05, bottom: 0.05, left: 0.05, right: 0.05 },
    note: 'Recommended margin to keep content from cropping.' },
  { id: 'feed_4_5',    name: 'Feed 4:5',         aspect: 4/5,   insets: { top: 0.05, bottom: 0.11, left: 0.05, right: 0.05 },
    note: 'Bottom area can be covered by caption / first comment on some surfaces.' },
  { id: 'instream',    name: 'In-Stream 16:9',   aspect: 16/9,  insets: { top: 0.05, bottom: 0.15, left: 0.05, right: 0.05 },
    note: 'Bottom: video controls and captions overlay.' },
  { id: 'marketplace', name: 'Marketplace',      aspect: 1/1,   insets: { top: 0.05, bottom: 0.12, left: 0.05, right: 0.05 },
    note: 'Bottom can be covered by listing meta.' },
];

const state = {
  files: [],            // { id, file, kind: 'image'|'video', el (HTMLImageElement|HTMLVideoElement), section }
  enabledPlacements: new Set(PLACEMENTS.map(p => p.id)),
  fitMode: 'contain',
  ocr: true,
  ocrWorker: null,
};

/* ---------- UI scaffolding ---------- */
const drop = document.getElementById('drop');
const fileInput = document.getElementById('fileInput');
const filesEl = document.getElementById('files');
const emptyEl = document.getElementById('empty');
const filtersEl = document.getElementById('placementFilters');
const ocrToggle = document.getElementById('ocrToggle');
const clearBtn = document.getElementById('clearBtn');

function buildFilters() {
  filtersEl.innerHTML = '';
  PLACEMENTS.forEach(p => {
    const c = document.createElement('div');
    c.className = 'chip on';
    c.textContent = p.name;
    c.title = p.note;
    c.onclick = () => {
      if (state.enabledPlacements.has(p.id)) {
        state.enabledPlacements.delete(p.id);
        c.classList.remove('on');
      } else {
        state.enabledPlacements.add(p.id);
        c.classList.add('on');
      }
      rebuildAll();
    };
    filtersEl.appendChild(c);
  });
}
buildFilters();

document.querySelectorAll('input[name=fit]').forEach(r => {
  r.addEventListener('change', e => { state.fitMode = e.target.value; rebuildAll(); });
});
ocrToggle.addEventListener('change', e => { state.ocr = e.target.checked; rebuildAll(); });
clearBtn.addEventListener('click', () => {
  state.files.forEach(f => { try { URL.revokeObjectURL(f.el.src); } catch(_){} });
  state.files = []; renderFiles();
});

drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('hover'); });
drop.addEventListener('dragleave', () => drop.classList.remove('hover'));
drop.addEventListener('drop', e => {
  e.preventDefault(); drop.classList.remove('hover');
  handleFiles(e.dataTransfer.files);
});
fileInput.addEventListener('change', e => handleFiles(e.target.files));

async function handleFiles(fileList) {
  for (const file of Array.from(fileList)) {
    const isImage = file.type.startsWith('image/');
    const isVideo = file.type.startsWith('video/');
    if (!isImage && !isVideo) continue;
    const id = 'f' + Math.random().toString(36).slice(2, 9);
    const url = URL.createObjectURL(file);
    let el;
    if (isImage) {
      el = new Image();
      el.crossOrigin = 'anonymous';
      el.src = url;
      await el.decode().catch(()=>{});
    } else {
      el = document.createElement('video');
      el.src = url; el.muted = true; el.playsInline = true; el.preload = 'auto';
      await new Promise(res => {
        el.addEventListener('loadeddata', () => res(), { once: true });
        el.addEventListener('error', () => res(), { once: true });
      });
    }
    state.files.push({ id, file, kind: isImage ? 'image' : 'video', el });
  }
  renderFiles();
}

/* ---------- Rendering ---------- */
function renderFiles() {
  filesEl.innerHTML = '';
  emptyEl.style.display = state.files.length ? 'none' : 'block';
  state.files.forEach(buildFileSection);
}

function buildFileSection(f) {
  const sec = document.createElement('section');
  sec.className = 'file-section';
  sec.dataset.fid = f.id;

  const head = document.createElement('div');
  head.className = 'file-head';
  const dim = f.kind === 'image'
    ? `${f.el.naturalWidth}×${f.el.naturalHeight}`
    : `${f.el.videoWidth}×${f.el.videoHeight} • ${f.el.duration ? f.el.duration.toFixed(1)+'s' : '?'}`;
  head.innerHTML = `<div class="name">${escapeHtml(f.file.name)}</div>
    <div class="meta">${f.kind} • ${dim} • ${(f.file.size/1024).toFixed(0)} KB</div>
    <div class="spacer"></div>`;
  const rm = document.createElement('button');
  rm.className = 'remove'; rm.textContent = 'Remove';
  rm.onclick = () => {
    state.files = state.files.filter(x => x.id !== f.id);
    try { URL.revokeObjectURL(f.el.src); } catch(_){}
    renderFiles();
  };
  head.appendChild(rm);
  sec.appendChild(head);

  if (f.kind === 'video') {
    const vc = document.createElement('div');
    vc.className = 'video-controls';
    const slider = document.createElement('input');
    slider.type = 'range'; slider.min = 0; slider.max = (f.el.duration || 0) * 1000; slider.step = 1; slider.value = 0;
    const time = document.createElement('div'); time.className = 'time'; time.textContent = '0.00 / ' + (f.el.duration||0).toFixed(2) + 's';
    let scrubTimer;
    slider.addEventListener('input', () => {
      const t = parseFloat(slider.value)/1000;
      f.el.currentTime = t;
      time.textContent = t.toFixed(2) + ' / ' + (f.el.duration||0).toFixed(2) + 's';
      clearTimeout(scrubTimer);
      scrubTimer = setTimeout(() => updateAllCardsForFile(f), 80);
    });
    const sampleBtn = document.createElement('button');
    sampleBtn.className = 'btn secondary'; sampleBtn.textContent = 'Scan 5 frames';
    sampleBtn.onclick = () => scanVideoFrames(f);
    vc.append(slider, time, sampleBtn);
    sec.appendChild(vc);
  }

  const grid = document.createElement('div');
  grid.className = 'grid';
  sec.appendChild(grid);

  PLACEMENTS.forEach(p => {
    if (!state.enabledPlacements.has(p.id)) return;
    grid.appendChild(buildPlacementCard(f, p));
  });

  filesEl.appendChild(sec);

  // Initial render
  setTimeout(() => updateAllCardsForFile(f), 0);
}

function buildPlacementCard(f, p) {
  const card = document.createElement('div');
  card.className = 'card';
  card.dataset.fid = f.id; card.dataset.pid = p.id;
  card.innerHTML = `
    <div class="head">
      <div>
        <div class="label">${p.name}</div>
        <div class="ratio">${ratioLabel(p.aspect)} • ${p.note}</div>
      </div>
      <div class="status pending" data-status>…</div>
    </div>
    <div class="canvas-wrap"><canvas></canvas></div>
    <div class="findings" data-findings>Rendering…</div>
  `;
  return card;
}

function ratioLabel(a) {
  if (Math.abs(a - 9/16) < 0.01) return '9:16';
  if (Math.abs(a - 16/9) < 0.01) return '16:9';
  if (Math.abs(a - 1) < 0.01) return '1:1';
  if (Math.abs(a - 4/5) < 0.01) return '4:5';
  return a.toFixed(2);
}

function rebuildAll() { renderFiles(); }

function updateAllCardsForFile(f) {
  document.querySelectorAll(`.card[data-fid="${f.id}"]`).forEach(card => {
    const p = PLACEMENTS.find(p => p.id === card.dataset.pid);
    if (p) renderCard(card, f, p);
  });
}

/* ---------- Card render ---------- */
const CANVAS_W = 540; // logical preview width per card

function renderCard(card, f, p) {
  const canvas = card.querySelector('canvas');
  const findings = card.querySelector('[data-findings]');
  const status = card.querySelector('[data-status]');

  const w = CANVAS_W;
  const h = Math.round(w / p.aspect);
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h);

  // Source dims
  const srcW = f.kind === 'image' ? f.el.naturalWidth : f.el.videoWidth;
  const srcH = f.kind === 'image' ? f.el.naturalHeight : f.el.videoHeight;
  if (!srcW || !srcH) { findings.textContent = 'Could not read source dimensions.'; return; }

  const fit = computeFit(srcW, srcH, w, h, state.fitMode);
  ctx.drawImage(f.el, fit.sx, fit.sy, fit.sw, fit.sh, fit.dx, fit.dy, fit.dw, fit.dh);

  // Draw safe zone overlay
  const insets = p.insets;
  const ix = w * insets.left;
  const iy = h * insets.top;
  const iw = w - w * (insets.left + insets.right);
  const ih = h - h * (insets.top + insets.bottom);

  // Tint unsafe regions
  ctx.fillStyle = 'rgba(255,91,106,0.32)';
  // Top
  if (insets.top > 0) ctx.fillRect(0, 0, w, iy);
  // Bottom
  if (insets.bottom > 0) ctx.fillRect(0, iy + ih, w, h - (iy + ih));
  // Left
  if (insets.left > 0) ctx.fillRect(0, iy, ix, ih);
  // Right
  if (insets.right > 0) ctx.fillRect(ix + iw, iy, w - (ix + iw), ih);

  // Dashed safe boundary
  ctx.save();
  ctx.strokeStyle = 'rgba(62,207,142,0.95)';
  ctx.setLineDash([6, 4]);
  ctx.lineWidth = 1.5;
  ctx.strokeRect(ix + 0.75, iy + 0.75, iw - 1.5, ih - 1.5);
  ctx.restore();

  // Run OCR if enabled and source has actual content
  if (state.ocr) {
    findings.textContent = 'Scanning text…';
    status.textContent = 'scanning'; status.className = 'status pending';
    runOCROnCard(card, f, p, { ix, iy, iw, ih, w, h });
  } else {
    findings.innerHTML = `<span class="none">Overlay only — enable OCR to auto-detect text.</span>`;
    status.textContent = 'overlay';
    status.className = 'status pending';
  }
}

function computeFit(sw, sh, dw, dh, mode) {
  const sa = sw / sh, da = dw / dh;
  if (mode === 'cover') {
    if (sa > da) {
      // crop sides
      const newSw = sh * da;
      return { sx: (sw - newSw)/2, sy: 0, sw: newSw, sh, dx: 0, dy: 0, dw, dh };
    } else {
      const newSh = sw / da;
      return { sx: 0, sy: (sh - newSh)/2, sw, sh: newSh, dx: 0, dy: 0, dw, dh };
    }
  } else {
    // contain
    if (sa > da) {
      const newDh = dw / sa;
      return { sx: 0, sy: 0, sw, sh, dx: 0, dy: (dh - newDh)/2, dw, dh: newDh };
    } else {
      const newDw = dh * sa;
      return { sx: 0, sy: 0, sw, sh, dx: (dw - newDw)/2, dy: 0, dw: newDw, dh };
    }
  }
}

/* ---------- OCR ---------- */
async function getWorker() {
  if (state.ocrWorker) return state.ocrWorker;
  const worker = await Tesseract.createWorker('eng', 1, {
    logger: () => {},
  });
  state.ocrWorker = worker;
  return worker;
}

let ocrQueue = Promise.resolve();
function runOCROnCard(card, f, p, geom) {
  ocrQueue = ocrQueue.then(() => doOCR(card, f, p, geom)).catch(err => {
    console.error('OCR error', err);
    const findings = card.querySelector('[data-findings]');
    if (findings) findings.textContent = 'OCR failed: ' + err.message;
  });
}

async function doOCR(card, f, p, geom) {
  const findings = card.querySelector('[data-findings]');
  const status = card.querySelector('[data-status]');
  const canvas = card.querySelector('canvas');
  // Snapshot the rendered creative WITHOUT the overlay for OCR
  // We'll use an offscreen canvas with same dims, drawing only the source.
  const off = document.createElement('canvas');
  off.width = canvas.width; off.height = canvas.height;
  const octx = off.getContext('2d');
  octx.fillStyle = '#000'; octx.fillRect(0, 0, off.width, off.height);
  const srcW = f.kind === 'image' ? f.el.naturalWidth : f.el.videoWidth;
  const srcH = f.kind === 'image' ? f.el.naturalHeight : f.el.videoHeight;
  const fit = computeFit(srcW, srcH, off.width, off.height, state.fitMode);
  octx.drawImage(f.el, fit.sx, fit.sy, fit.sw, fit.sh, fit.dx, fit.dy, fit.dw, fit.dh);

  let result;
  try {
    const worker = await getWorker();
    result = await worker.recognize(off);
  } catch (err) {
    findings.textContent = 'OCR error: ' + err.message;
    status.textContent = 'overlay'; status.className = 'status pending';
    return;
  }
  const words = (result.data.words || []).filter(w => w.text && w.text.trim().length >= 2 && w.confidence > 55);

  // Annotate violations on the visible canvas
  const ctx = canvas.getContext('2d');
  const violations = [];
  for (const wd of words) {
    const b = wd.bbox; // bbox in offscreen coords (== visible canvas coords)
    const inUnsafe = !(
      b.x0 >= geom.ix && b.x1 <= geom.ix + geom.iw &&
      b.y0 >= geom.iy && b.y1 <= geom.iy + geom.ih
    );
    if (inUnsafe) {
      violations.push(wd);
      ctx.save();
      ctx.strokeStyle = 'rgba(255,184,77,1)';
      ctx.fillStyle = 'rgba(255,184,77,0.35)';
      ctx.lineWidth = 1.5;
      ctx.fillRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
      ctx.strokeRect(b.x0 + 0.5, b.y0 + 0.5, b.x1 - b.x0 - 1, b.y1 - b.y0 - 1);
      ctx.restore();
    }
  }

  if (violations.length === 0) {
    if (words.length === 0) {
      findings.innerHTML = `<span class="none">No text detected.</span>`;
      status.textContent = 'no text'; status.className = 'status ok';
    } else {
      findings.innerHTML = `<span class="none">All ${words.length} detected words are inside the safe zone.</span>`;
      status.textContent = 'safe'; status.className = 'status ok';
    }
  } else {
    const list = violations.map(v => `<span class="word">"${escapeHtml(v.text)}"</span>`).join(', ');
    findings.innerHTML = `${violations.length} text element${violations.length>1?'s':''} in restricted area: ${list}`;
    status.textContent = violations.length + ' issue' + (violations.length>1?'s':''); status.className = 'status bad';
  }
}

/* ---------- Video frame scan ---------- */
async function scanVideoFrames(f) {
  if (!f.el.duration) return;
  const points = [0, 0.25, 0.5, 0.75, 0.99].map(t => t * f.el.duration);
  for (const t of points) {
    f.el.currentTime = t;
    await new Promise(r => f.el.addEventListener('seeked', r, { once: true }));
    updateAllCardsForFile(f);
    // give OCR queue a moment
    await new Promise(r => setTimeout(r, 100));
  }
}

/* ---------- utils ---------- */
function escapeHtml(s) {
  return s.replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' })[c]);
}
