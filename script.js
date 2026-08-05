const CONFIG = {
  csvUrl: './data.csv',
  expectedColumns: 7,
  searchDelay: 180,
  searchDotDelay: 280,
  fallbackMachineColor: '#9CA3AF'
};

const MACHINE_COLORS = {
  'thi tran xanh': '#2F9E44',
  'rung phap thuat': '#8B5CF6',
  'cao nguyen du muc': '#F97316',
  'ben cang cuop bien': '#2563EB',
  'rung ngu say': '#EC4899',
  'thanh dia nam': '#A16207',
  'suoi nuoc nong': '#06B6D4',
  'thanh pho la moi': '#10B981',
  'lang tuyet': '#60A5FA',
  singapore: '#1D4ED8',
  'thanh pho hon loan': '#EF4444'
};

const state = {
  items: [],
  selectedQuickStat: '',
  typingTimer: null,
  searchingDotsTimer: null,
  heightFrame: null
};

const elements = {
  itemName: document.getElementById('itemName'),
  basicStat: document.getElementById('basicStat'),
  upgrade: document.getElementById('upgrade'),
  category: document.getElementById('category'),
  job: document.getElementById('job'),
  machine: document.getElementById('machine'),
  resetButton: document.getElementById('resetButton'),
  status: document.getElementById('status'),
  resultBody: document.getElementById('resultBody'),
  content: document.querySelector('.content'),
  tableScroll: document.querySelector('.table-scroll'),
  quickGroup: document.querySelector('.quick-group'),
  quickChips: [...document.querySelectorAll('.quick-chip')]
};

const FILTER_FIELDS = {
  basicStat: {
    element: elements.basicStat,
    source: item => item.raw[1],
    normalized: item => item.normalized.basicStat
  },
  upgrade: {
    element: elements.upgrade,
    source: item => item.raw[2],
    normalized: item => item.normalized.upgrade
  },
  category: {
    element: elements.category,
    source: item => item.raw[4],
    normalized: item => item.normalized.category
  },
  job: {
    element: elements.job,
    source: item => item.jobs,
    normalized: item => item.normalized.jobs,
    multiple: true
  },
  machine: {
    element: elements.machine,
    source: item => item.machines,
    normalized: item => item.normalized.machines,
    multiple: true
  }
};

const FILTER_SELECTS = Object.values(FILTER_FIELDS).map(field => field.element);

const COLUMN_CLASSES = [
  'column-name',
  'column-stats',
  'column-upgrade',
  'column-requirement',
  'column-category',
  'column-job'
];

const numberFormatter = new Intl.NumberFormat('vi-VN');
const vietnameseCollator = new Intl.Collator('vi', {
  numeric: true,
  sensitivity: 'base'
});

document.addEventListener('DOMContentLoaded', init);

function init() {
  attachEvents();
  loadData();
}

function attachEvents() {
  elements.resetButton.addEventListener('click', () => resetFilters(true));
  elements.itemName.addEventListener('input', handleNameInput);

  FILTER_SELECTS.forEach(select => {
    select.addEventListener('change', () => handleSelectChange(select));
  });

  elements.quickGroup.addEventListener('click', handleQuickFilterClick);
  elements.resultBody.addEventListener('click', handleMachineBadgeClick);
  window.addEventListener('resize', scheduleTableHeightUpdate);
}

function handleNameInput() {
  clearTypingTimer();
  startSearchingStatus();

  state.typingTimer = window.setTimeout(() => {
    state.typingTimer = null;
    syncQuickChips();
    filterAndRender();
  }, CONFIG.searchDelay);
}

function handleSelectChange(select) {
  if (select === elements.basicStat) {
    state.selectedQuickStat = '';
  }

  syncFilterControls();
  filterAndRender();
}

function handleQuickFilterClick(event) {
  const chip = event.target.closest('.quick-chip');
  if (!chip || !elements.quickGroup.contains(chip)) return;

  applyQuickFilter(chip);
}

function handleMachineBadgeClick(event) {
  const badge = event.target.closest('.machine-badge');
  if (!badge || !elements.resultBody.contains(badge)) return;

  toggleMachineFilter(badge.dataset.machine ?? '');
}

async function loadData() {
  setStatus('Đang tải dữ liệu...');
  showMessage('Đang tải dữ liệu...');

  try {
    const response = await fetch(`${CONFIG.csvUrl}?t=${Date.now()}`);

    if (!response.ok) {
      throw new Error(`Không tải được data.csv: HTTP ${response.status}`);
    }

    const parsedRows = parseCsv(await response.text());

    if (parsedRows.length < 2) {
      throw new Error('File data.csv không có dữ liệu.');
    }

    state.items = parsedRows
      .slice(1)
      .map(createItem)
      .filter(item => item.raw[0] !== '');

    createDropdowns();
    resetFilters(false);
    filterAndRender();
  } catch (error) {
    stopSearchingStatus();
    setStatus('Không thể tải dữ liệu');
    showMessage(`Lỗi: ${error.message}`);
  }
}

function createItem(row) {
  const raw = normalizeRowLength(row, CONFIG.expectedColumns)
    .map(value => String(value ?? '').trim());

  const jobs = splitJobs(raw[5]);
  const machines = splitMachines(raw[6]);

  return {
    raw,
    jobs,
    machines,
    normalized: {
      name: normalize(raw[0]),
      basicStat: normalize(raw[1]),
      basicStatCompact: normalize(raw[1]).replace(/\s+/g, ''),
      upgrade: normalize(raw[2]),
      category: normalize(raw[4]),
      jobs: jobs.map(normalize),
      machines: machines.map(normalize),
      groupKey: raw.slice(0, 6).map(normalize).join('|||')
    }
  };
}

function createDropdowns() {
  Object.values(FILTER_FIELDS).forEach(field => {
    const values = field.multiple
      ? uniqueSorted(state.items.flatMap(field.source))
      : uniqueSorted(state.items.map(field.source).filter(Boolean));

    fillSelect(field.element, values);
  });
}

function uniqueSorted(values) {
  return [...new Set(values)].sort((a, b) => vietnameseCollator.compare(a, b));
}

function fillSelect(select, values) {
  const fragment = document.createDocumentFragment();
  const allOption = new Option('', '');
  allOption.setAttribute('aria-label', 'Tất cả');
  fragment.appendChild(allOption);

  values.forEach(value => fragment.appendChild(new Option(value, value)));
  select.replaceChildren(fragment);
}

function applyQuickFilter(chip) {
  const { filterType, filterValue } = chip.dataset;

  if (filterType === 'stat') {
    state.selectedQuickStat =
      state.selectedQuickStat === filterValue ? '' : filterValue;
    elements.basicStat.value = '';
  } else if (filterType === 'item-name') {
    toggleInputValue(elements.itemName, filterValue);
  } else if (filterType === 'category') {
    toggleSelectValue(elements.category, filterValue);
  }

  syncFilterControls();
  filterAndRender();
}

function toggleInputValue(input, wantedValue) {
  input.value = normalize(input.value) === normalize(wantedValue) ? '' : wantedValue;
}

function toggleSelectValue(select, wantedValue) {
  const wanted = normalize(wantedValue);
  const isSame = normalize(select.value) === wanted;

  select.value = isSame ? '' : findRealOptionValue(select, wanted);
}

function findRealOptionValue(select, normalizedWantedValue) {
  return [...select.options].find(
    option => normalize(option.value) === normalizedWantedValue
  )?.value ?? '';
}

function syncFilterControls() {
  syncQuickChips();
  syncSelectIcons();
}

function syncQuickChips() {
  const normalizedName = normalize(elements.itemName.value);
  const normalizedCategory = normalize(elements.category.value);

  elements.quickChips.forEach(chip => {
    const { filterType, filterValue } = chip.dataset;
    const normalizedValue = normalize(filterValue);

    const isActive =
      (filterType === 'stat' && state.selectedQuickStat === filterValue) ||
      (filterType === 'item-name' && normalizedName === normalizedValue) ||
      (filterType === 'category' && normalizedCategory === normalizedValue);

    chip.classList.toggle('active', isActive);
  });
}

function syncSelectIcons() {
  FILTER_SELECTS.forEach(select => {
    select.closest('.select-wrapper')?.classList.toggle(
      'has-value',
      Boolean(select.value.trim())
    );
  });
}

function startSearchingStatus() {
  stopSearchingStatus();

  let dotCount = 1;
  setStatus('Đang tìm.');

  state.searchingDotsTimer = window.setInterval(() => {
    dotCount = (dotCount % 3) + 1;
    setStatus(`Đang tìm${'.'.repeat(dotCount)}`);
  }, CONFIG.searchDotDelay);
}

function stopSearchingStatus() {
  if (state.searchingDotsTimer === null) return;

  window.clearInterval(state.searchingDotsTimer);
  state.searchingDotsTimer = null;
}

function clearTypingTimer() {
  if (state.typingTimer === null) return;

  window.clearTimeout(state.typingTimer);
  state.typingTimer = null;
}

function getFilters() {
  return {
    itemName: normalize(elements.itemName.value),
    basicStat: normalize(elements.basicStat.value),
    upgrade: normalize(elements.upgrade.value),
    category: normalize(elements.category.value),
    job: normalize(elements.job.value),
    machine: normalize(elements.machine.value)
  };
}

function hasActiveFilters() {
  return Boolean(
    elements.itemName.value.trim() ||
    FILTER_SELECTS.some(select => select.value.trim()) ||
    state.selectedQuickStat
  );
}

function filterAndRender() {
  const filters = getFilters();
  const filteredItems = state.items.filter(item => matchesFilters(item, filters));
  const groupedRows = groupDuplicateItems(filteredItems);

  stopSearchingStatus();
  renderRows(groupedRows, hasActiveFilters());
}

function matchesFilters(item, filters) {
  return (
    (!filters.itemName || item.normalized.name.includes(filters.itemName)) &&
    (!filters.basicStat || item.normalized.basicStat === filters.basicStat) &&
    quickStatMatch(item.normalized.basicStatCompact, state.selectedQuickStat) &&
    (!filters.upgrade || item.normalized.upgrade === filters.upgrade) &&
    (!filters.category || item.normalized.category === filters.category) &&
    (!filters.job || item.normalized.jobs.includes(filters.job)) &&
    (!filters.machine || item.normalized.machines.includes(filters.machine))
  );
}

function quickStatMatch(compactStat, quickStat) {
  if (!quickStat) return true;

  const hasMagicAttack =
    compactStat.includes('m.att') ||
    compactStat.includes('matt') ||
    compactStat.includes('magicattack');

  if (quickStat === '+ATT') {
    const hasAttack = compactStat.includes('+att') || compactStat.includes('att+');
    return hasAttack && !hasMagicAttack;
  }

  if (quickStat === '+M.ATT') {
    return (
      compactStat.includes('+m.att') ||
      compactStat.includes('m.att+') ||
      compactStat.includes('+matt') ||
      compactStat.includes('matt+') ||
      compactStat.includes('magicattack')
    );
  }

  return true;
}

function groupDuplicateItems(items) {
  const groups = new Map();

  items.forEach(item => {
    let group = groups.get(item.normalized.groupKey);

    if (!group) {
      group = {
        values: item.raw.slice(0, 6),
        machines: [],
        machineKeys: new Set()
      };
      groups.set(item.normalized.groupKey, group);
    }

    item.machines.forEach((machine, index) => {
      const machineKey = item.normalized.machines[index];

      if (!group.machineKeys.has(machineKey)) {
        group.machineKeys.add(machineKey);
        group.machines.push(machine);
      }
    });
  });

  return [...groups.values()].map(group => [
    ...group.values,
    group.machines.join(', ')
  ]);
}

function renderRows(rows, filtersAreActive) {
  scrollTableToTop();

  if (rows.length === 0) {
    setStatus('Không có kết quả');
    showMessage('Không có kết quả');
    return;
  }

  setStatus(`${filtersAreActive ? '✓ ' : ''}${formatNumber(rows.length)} kết quả`);

  const fragment = document.createDocumentFragment();

  rows.forEach((rowData, index) => {
    const row = document.createElement('tr');
    appendCell(row, index + 1, 'column-number');

    rowData.forEach((value, columnIndex) => {
      if (columnIndex === 6) {
        appendMachineCell(row, value);
      } else {
        appendCell(row, value, COLUMN_CLASSES[columnIndex] ?? '');
      }
    });

    fragment.appendChild(row);
  });

  elements.resultBody.replaceChildren(fragment);
  scheduleTableHeightUpdate();
}

function appendCell(row, value, className = '') {
  const cell = document.createElement('td');
  cell.textContent = String(value ?? '');
  if (className) cell.className = className;
  row.appendChild(cell);
}

function appendMachineCell(row, value) {
  const cell = document.createElement('td');
  cell.className = 'column-machine';

  const selectedMachine = normalize(elements.machine.value);

  splitMachines(value).forEach(machine => {
    const badge = document.createElement('button');
    badge.type = 'button';
    badge.className = 'machine-badge';
    badge.dataset.machine = machine;
    badge.classList.toggle('active', selectedMachine === normalize(machine));

    const dot = document.createElement('span');
    dot.className = 'machine-dot';
    dot.style.setProperty('--machine-color', getMachineColor(machine));

    const label = document.createElement('span');
    label.textContent = machine;

    badge.append(dot, label);
    cell.appendChild(badge);
  });

  row.appendChild(cell);
}

function toggleMachineFilter(machine) {
  toggleSelectValue(elements.machine, machine);
  syncFilterControls();
  filterAndRender();
}

function getMachineColor(machine) {
  return MACHINE_COLORS[normalize(machine)] ?? CONFIG.fallbackMachineColor;
}

function resetFilters(renderAfterReset = true) {
  clearTypingTimer();
  stopSearchingStatus();

  elements.itemName.value = '';
  FILTER_SELECTS.forEach(select => {
    select.value = '';
  });
  state.selectedQuickStat = '';

  syncFilterControls();

  if (renderAfterReset) {
    filterAndRender();
  }
}

function setStatus(message) {
  elements.status.textContent = message;
}

function showMessage(message) {
  scrollTableToTop();

  const row = document.createElement('tr');
  const cell = document.createElement('td');
  cell.colSpan = 8;
  cell.className = 'message';
  cell.textContent = message;
  row.appendChild(cell);

  elements.resultBody.replaceChildren(row);
  scheduleTableHeightUpdate();
}

function scrollTableToTop() {
  elements.tableScroll.scrollTop = 0;
}

function scheduleTableHeightUpdate() {
  if (state.heightFrame !== null) {
    window.cancelAnimationFrame(state.heightFrame);
  }

  state.heightFrame = window.requestAnimationFrame(() => {
    state.heightFrame = null;
    updateTableHeightMode();
  });
}

function updateTableHeightMode() {
  elements.content.classList.remove('table-compact');

  state.heightFrame = window.requestAnimationFrame(() => {
    state.heightFrame = null;

    const fits =
      elements.tableScroll.scrollHeight <= elements.tableScroll.clientHeight + 1;

    elements.content.classList.toggle('table-compact', fits);
  });
}

function normalize(value) {
  return String(value ?? '')
    .trim()
    .toLocaleLowerCase('vi')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
}

function splitJobs(value) {
  return splitValue(value, /[,;/|]+/);
}

function splitMachines(value) {
  return splitValue(value, ',');
}

function splitValue(value, separator) {
  return String(value ?? '')
    .split(separator)
    .map(item => item.trim())
    .filter(Boolean);
}

function normalizeRowLength(row, expectedLength) {
  return Array.from({ length: expectedLength }, (_, index) => row[index] ?? '');
}

function formatNumber(value) {
  return numberFormatter.format(value);
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let insideQuotes = false;

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    const nextCharacter = text[index + 1];

    if (insideQuotes) {
      if (character === '"' && nextCharacter === '"') {
        field += '"';
        index += 1;
      } else if (character === '"') {
        insideQuotes = false;
      } else {
        field += character;
      }
      continue;
    }

    if (character === '"') {
      insideQuotes = true;
    } else if (character === ',') {
      row.push(field);
      field = '';
    } else if (character === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (character !== '\r') {
      field += character;
    }
  }

  row.push(field);
  if (row.some(value => value !== '')) rows.push(row);

  return rows;
}
