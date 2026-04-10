function switchPage(id) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
  document.getElementById(id + '-page').classList.add('active');
  const idx = { home: 0, tech: 1, settings: 2 }[id];
  document.querySelectorAll('.nav-btn')[idx].classList.add('active');
}

function showToast(msg, icon = '✅') {
  const t = document.getElementById('toast');
  document.getElementById('toastMsg').textContent = msg;
  document.getElementById('toastIcon').textContent = icon;
  t.classList.add('show');
  clearTimeout(t._t);
  t._t = setTimeout(() => t.classList.remove('show'), 2800);
}

let canvas, ctx, isDrawing = false, brushSize = 50, currentTool = 'blur';
let undoStack = [], redoStack = [];
let originalImage = null;

function initCanvas() {
  canvas = document.getElementById('mainCanvas');
  ctx = canvas.getContext('2d');
  canvas.addEventListener('mousedown', startDraw);
  canvas.addEventListener('mousemove', draw);
  canvas.addEventListener('mouseup', endDraw);
  canvas.addEventListener('mouseleave', endDraw);
  canvas.addEventListener('touchstart', e => { e.preventDefault(); startDraw(e.touches[0]); }, { passive: false });
  canvas.addEventListener('touchmove',  e => { e.preventDefault(); draw(e.touches[0]); },      { passive: false });
  canvas.addEventListener('touchend', endDraw);
}

function saveState() {
  undoStack.push(ctx.getImageData(0, 0, canvas.width, canvas.height));
  if (undoStack.length > 30) undoStack.shift();
  redoStack = [];
}

function undo() {
  if (!undoStack.length) return;
  redoStack.push(ctx.getImageData(0, 0, canvas.width, canvas.height));
  ctx.putImageData(undoStack.pop(), 0, 0);
}

function redo() {
  if (!redoStack.length) return;
  undoStack.push(ctx.getImageData(0, 0, canvas.width, canvas.height));
  ctx.putImageData(redoStack.pop(), 0, 0);
}

function getPos(e) {
  const r = canvas.getBoundingClientRect();
  const scaleX = canvas.width / r.width;
  const scaleY = canvas.height / r.height;
  return { x: (e.clientX - r.left) * scaleX, y: (e.clientY - r.top) * scaleY };
}

function startDraw(e) {
  isDrawing = true;
  saveState();
  applyTool(getPos(e));
}

function draw(e) {
  if (!isDrawing) return;
  applyTool(getPos(e));
}

function endDraw() { isDrawing = false; }

function applyTool(pos) {
  const r = brushSize / 2, x = pos.x, y = pos.y;

  if (currentTool === 'blur') {
    const offCanvas = document.createElement('canvas');
    offCanvas.width = canvas.width;
    offCanvas.height = canvas.height;
    const offCtx = offCanvas.getContext('2d');
    const bs = parseInt(document.getElementById('blurStrength') ? document.getElementById('blurStrength').value : 20);
    offCtx.filter = `blur(${bs}px)`;
    offCtx.drawImage(canvas, 0, 0);
    ctx.save();
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.clip();
    ctx.drawImage(offCanvas, 0, 0);
    ctx.restore();

  } else if (currentTool === 'pixelate') {
    const ps = parseInt(document.getElementById('pixelSize') ? document.getElementById('pixelSize').value : 12);
    const sx = Math.max(0, Math.floor((x - r) / ps) * ps);
    const sy = Math.max(0, Math.floor((y - r) / ps) * ps);
    const sw = Math.min(canvas.width  - sx, Math.ceil(brushSize / ps + 2) * ps);
    const sh = Math.min(canvas.height - sy, Math.ceil(brushSize / ps + 2) * ps);
    for (let px = sx; px < sx + sw; px += ps) {
      for (let py = sy; py < sy + sh; py += ps) {
        const data = ctx.getImageData(px, py, 1, 1).data;
        ctx.fillStyle = `rgb(${data[0]},${data[1]},${data[2]})`;
        const dx = px + ps / 2 - x, dy = py + ps / 2 - y;
        if (Math.sqrt(dx * dx + dy * dy) < r) ctx.fillRect(px, py, ps, ps);
      }
    }

  } else if (currentTool === 'black') {
    ctx.save();
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = '#000000';
    ctx.fillRect(x - r, y - r, brushSize, brushSize);
    ctx.restore();
  }
}

function setTool(t) {
  currentTool = t;
  document.querySelectorAll('.tool-pill').forEach(p => p.classList.remove('active'));
  document.getElementById('tool' + t.charAt(0).toUpperCase() + t.slice(1)).classList.add('active');
}

function resetBrush() {
  document.getElementById('brushSlider').value = 50;
  brushSize = 50;
  document.getElementById('sizeVal').textContent = '50';
}

function clearCanvas() {
  const doIt = () => {
    saveState();
    if (originalImage) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(originalImage, 0, 0);
    }
    showToast('Canvas cleared', '🧹');
  };
  const conf = document.getElementById('confirmToggle');
  if (conf && conf.classList.contains('on')) {
    if (confirm('Clear all redactions?')) doIt();
  } else {
    doIt();
  }
}

function newImage() {
  document.getElementById('editor-ui').style.display = 'none';
  document.getElementById('initial-state').style.display = 'block';
  document.getElementById('imageLoader').value = '';
  originalImage = null;
  undoStack = [];
  redoStack = [];
}

function loadFile(file) {
  if (!file || !file.type.startsWith('image/')) {
    return showToast('Please select an image file', '⚠️');
  }
  const reader = new FileReader();
  reader.onload = function (e) {
    const img = new Image();
    img.onload = function () {
      originalImage = img;
      const wrapper = document.getElementById('canvasWrapper');
      const maxW = Math.min(img.width, wrapper.offsetWidth || 600);
      const scale = maxW / img.width;
      canvas.width  = img.width;
      canvas.height = img.height;
      canvas.style.width  = Math.round(img.width  * scale) + 'px';
      canvas.style.height = Math.round(img.height * scale) + 'px';
      ctx.drawImage(img, 0, 0);
      undoStack = [];
      redoStack = [];
      document.getElementById('initial-state').style.display = 'none';
      document.getElementById('editor-ui').style.display = 'block';
      showToast('Image loaded — start painting!', '🖼');
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
}

function initDrop() {
  const zone = document.getElementById('dropZone');
  zone.addEventListener('dragover',  e => { e.preventDefault(); zone.classList.add('drag-over'); });
  zone.addEventListener('dragleave', () => zone.classList.remove('drag-over'));
  zone.addEventListener('drop', e => {
    e.preventDefault();
    zone.classList.remove('drag-over');
    const f = e.dataTransfer.files[0];
    if (f) loadFile(f);
  });
}

function downloadImage() {
  const fmt = document.getElementById('exportFormat') ? document.getElementById('exportFormat').value : 'png';
  const q   = parseFloat(document.getElementById('exportQuality') ? document.getElementById('exportQuality').value : 1);
  const mime = 'image/' + fmt;
  const a = document.createElement('a');
  a.download = 'redacted-image.' + fmt;
  a.href = canvas.toDataURL(mime, q);
  a.click();
  showToast('Image exported as ' + fmt.toUpperCase(), '💾');
}

function saveSettings() {
  showToast('Settings saved locally', '✅');
}

window.addEventListener('DOMContentLoaded', () => {
  initCanvas();
  initDrop();

  const loader = document.getElementById('imageLoader');
  loader.addEventListener('change', e => {
    if (e.target.files[0]) loadFile(e.target.files[0]);
  });

  const slider = document.getElementById('brushSlider');
  slider.addEventListener('input', () => {
    brushSize = parseInt(slider.value);
    document.getElementById('sizeVal').textContent = slider.value;
  });

  document.getElementById('downloadBtn').addEventListener('click', downloadImage);
});
