const form = document.getElementById('analyze-form');
const urlInput = document.getElementById('drive-url');
const submitBtn = document.getElementById('submit-btn');
const statusEl = document.getElementById('status');
const resultEl = document.getElementById('result');
const personTableBody = document.querySelector('#person-table tbody');
const transcriptEl = document.getElementById('transcript');
const rawJsonEl = document.getElementById('raw-json');

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const url = urlInput.value.trim();
  if (!url) return;

  setLoading(true);
  setStatus('Analyzing…', false);
  resultEl.hidden = true;

  try {
    const response = await fetch('/api/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url }),
    });

    const data = await response.json();
    if (!response.ok) {
      const message = data?.error || `HTTP ${response.status}`;
      throw new Error(message);
    }

    renderResult(data);
    setStatus('', false);
  } catch (err) {
    setStatus(`Error: ${err.message}`, true);
  } finally {
    setLoading(false);
  }
});

function setLoading(loading) {
  submitBtn.disabled = loading;
  submitBtn.textContent = loading ? 'Аналізуємо…' : 'Аналізувати';
}

function setStatus(text, isError) {
  statusEl.textContent = text;
  statusEl.classList.toggle('error', Boolean(isError));
}

function clearChildren(node) {
  while (node.firstChild) node.removeChild(node.firstChild);
}

function renderResult(data) {
  rawJsonEl.textContent = JSON.stringify(data, null, 2);

  clearChildren(personTableBody);
  const person = data?.person;
  if (person && typeof person === 'object') {
    for (const [key, value] of Object.entries(person)) {
      const row = document.createElement('tr');
      const th = document.createElement('th');
      th.textContent = formatLabel(key);
      const td = document.createElement('td');
      td.textContent = value == null ? '—' : String(value);
      row.appendChild(th);
      row.appendChild(td);
      personTableBody.appendChild(row);
    }
  } else {
    const row = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 2;
    td.textContent = 'У кадрі немає людини у фокусі.';
    row.appendChild(td);
    personTableBody.appendChild(row);
  }

  transcriptEl.textContent = data?.transcript ?? '— (немає мови у креативі)';
  resultEl.hidden = false;
}

function formatLabel(key) {
  return key
    .replace(/([A-Z])/g, ' $1')
    .replace(/^./, (c) => c.toUpperCase())
    .trim();
}
