document.addEventListener('DOMContentLoaded', () => {
  document.documentElement.classList.add('ready');
});

const dropZone  = document.getElementById('drop-zone');
const fileInput = document.getElementById('file-input');
const fileNameEl = document.getElementById('file-name');
const fileNameTx = document.getElementById('file-name-text');
const analyzeBtn = document.getElementById('analyze-btn');
const loader    = document.getElementById('loader');
const resultsEl = document.getElementById('results');
const errorEl   = document.getElementById('error-msg');
const steps     = document.querySelectorAll('.loader-step');

let currentFile = null;
let stepIndex   = 0;
let stepTimer   = null;

function startSteps() {
  stepIndex = 0;
  steps.forEach(s => s.classList.remove('active'));
  steps[0].classList.add('active');
  stepTimer = setInterval(() => {
    steps[stepIndex]?.classList.remove('active');
    stepIndex = (stepIndex + 1) % steps.length;
    steps[stepIndex].classList.add('active');
  }, 1800);
}

function stopSteps() {
  clearInterval(stepTimer);
  steps.forEach(s => s.classList.remove('active'));
}

dropZone.addEventListener('click', () => fileInput.click());

dropZone.addEventListener('dragover', e => {
  e.preventDefault();
  dropZone.classList.add('drag-over');
});

dropZone.addEventListener('dragleave', () => dropZone.classList.remove('drag-over'));

dropZone.addEventListener('drop', e => {
  e.preventDefault();
  dropZone.classList.remove('drag-over');
  const f = e.dataTransfer.files[0];
  if (f) setFile(f);
});

fileInput.addEventListener('change', () => {
  if (fileInput.files[0]) setFile(fileInput.files[0]);
});

function setFile(file) {
  if (!file.name.toLowerCase().endsWith('.pdf')) {
    showError('Please upload a PDF file only.'); return;
  }
  currentFile = file;
  dropZone.classList.add('has-file');
  fileNameEl.classList.add('show');
  fileNameTx.textContent = file.name;
  hideError();
  resultsEl.innerHTML = '';
}

analyzeBtn.addEventListener('click', async () => {
  if (!currentFile) { showError('Please upload a PDF file first.'); return; }

  analyzeBtn.disabled = true;
  loader.classList.add('show');
  resultsEl.innerHTML = '';
  hideError();
  startSteps();

  const form = new FormData();
  form.append('pdf', currentFile);
  form.append('length', document.getElementById('length').value);
  form.append('model',  document.getElementById('model').value);

  try {
    const res  = await fetch('/analyze', { method: 'POST', body: form });
    const data = await res.json();
    if (data.error) { showError(data.error); return; }
    renderResults(data.summary, data.sentiment);
  } catch {
    showError('Something went wrong. Please try again.');
  } finally {
    analyzeBtn.disabled = false;
    loader.classList.remove('show');
    stopSteps();
  }
});

function renderResults(summary, sentiment) {
  const parsed = parseSentiment(sentiment);
  const length = document.getElementById('length').value;

  resultsEl.innerHTML = `
    <div class="result-card" id="card-sum">
      <div class="result-header" onclick="toggleCard('card-sum')">
        <div class="result-icon icon-s">📝</div>
        <span class="result-title">Summary — ${length}</span>
        <span class="chevron">▼</span>
      </div>
      <div class="result-body">
        <p>${esc(summary)}</p>
      </div>
    </div>

    <div class="result-card" id="card-sent" style="animation-delay:0.1s">
      <div class="result-header" onclick="toggleCard('card-sent')">
        <div class="result-icon icon-sa">💬</div>
        <span class="result-title">Sentiment Analysis</span>
        <span class="chevron">▼</span>
      </div>
      <div class="result-body">
        <div class="sent-grid">
          ${parsed.overall  ? sentItem('Overall',  parsed.overall)  : ''}
          ${parsed.tone     ? sentItem('Tone',     parsed.tone)     : ''}
          ${parsed.emotions ? sentItem('Emotions', parsed.emotions) : ''}
          ${parsed.score    ? sentItem('Score',    parsed.score+'/10') : ''}
        </div>
        <div class="score-wrap">
          <div class="score-labels">
            <span>Sentiment Score</span>
            <span>${parsed.score}/10</span>
          </div>
          <div class="score-track">
            <div class="score-fill" id="score-fill"></div>
          </div>
        </div>
        <div class="sent-raw">${esc(sentiment)}</div>
      </div>
    </div>

    <button class="btn-download" onclick="downloadReport()">
      <span class="dl-arrow">↓</span>
      <span>Download Full Report</span>
    </button>
  `;

  setTimeout(() => {
    const fill = document.getElementById('score-fill');
    if (fill) fill.style.width = `${(parsed.score / 10) * 100}%`;
  }, 400);

  resultsEl.scrollIntoView({ behavior: 'smooth', block: 'start' });

  window._summary   = summary;
  window._sentiment = sentiment;
}

function sentItem(label, value) {
  return `<div class="sent-item">
    <div class="sent-label">${label}</div>
    <div class="sent-value">${esc(value)}</div>
  </div>`;
}

function parseSentiment(text) {
  const get = key => {
    const m = text.match(new RegExp(`${key}:\\s*(.+)`, 'i'));
    return m ? m[1].trim() : '';
  };
  return {
    overall:  get('Overall'),
    score:    parseInt(get('Score')) || 5,
    tone:     get('Tone'),
    emotions: get('Emotions'),
    reason:   get('Reason'),
  };
}

function toggleCard(id) {
  document.getElementById(id).classList.toggle('collapsed');
}

function downloadReport() {
  const summary   = window._summary   || '';
  const sentiment = window._sentiment || '';
  const length    = document.getElementById('length').value;
  const filename  = currentFile ? currentFile.name : 'document.pdf';
  const now       = new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
  const name      = filename.replace('.pdf', '');

  const report = [
    '='.repeat(54),
    '          AI DOCUMENT SUMMARY REPORT',
    '='.repeat(54),
    `File    : ${filename}`,
    `Length  : ${length}`,
    `Date    : ${now}`,
    '='.repeat(54),
    '',
    `SUMMARY (${length.toUpperCase()})`,
    '-'.repeat(54),
    summary,
    '',
    '='.repeat(54),
    'SENTIMENT ANALYSIS',
    '-'.repeat(54),
    sentiment,
    '',
    '='.repeat(54),
    '               END OF REPORT',
    '='.repeat(54),
  ].join('\n');

  const blob = new Blob([report], { type: 'text/plain' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href     = url;
  a.download = `${name}_summary.txt`;
  a.click();
  URL.revokeObjectURL(url);
}

function showError(msg) { errorEl.textContent = '⚠ ' + msg; errorEl.classList.add('show'); }
function hideError()    { errorEl.classList.remove('show'); }
function esc(str)       {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}