(function () {
  'use strict';

  var data = window.RUST_STD_INDEX;
  var openBtn = document.getElementById('std-open');
  if (!openBtn || !data || !Array.isArray(data.entries)) return;

  var entries = data.entries;
  var meta = data.meta || {};
  var byId = {};
  entries.forEach(function (e, i) {
    e._order = i;
    byId[e.id] = e;
  });

  var GROUP_ORDER = ['类型', '宏', '方法与函数', 'trait'];

  var pageFile = '';
  try {
    pageFile = decodeURIComponent((window.location.pathname || '').split('/').pop() || '');
  } catch (err) {
    pageFile = '';
  }

  function usedHref(href) {
    try { return decodeURIComponent(href || ''); } catch (err) { return href || ''; }
  }

  var chapterEntries = [];
  if (pageFile) {
    chapterEntries = entries.filter(function (e) {
      var used = e.usedIn || [];
      for (var i = 0; i < used.length; i++) {
        if (usedHref(used[i].href) === pageFile) return true;
      }
      return false;
    });
  }
  var chapterIds = {};
  chapterEntries.forEach(function (e) { chapterIds[e.id] = 1; });

  var overlay = document.createElement('div');
  overlay.className = 'std-overlay';
  overlay.hidden = true;
  overlay.innerHTML = [
    '<div class="std-dialog" role="dialog" aria-modal="false" aria-labelledby="std-title" aria-describedby="std-kicker">',
    '  <div class="std-head" tabindex="0" aria-label="标题栏：拖动可移动窗口，方向键也可移动">',
    '    <span class="std-grip" aria-hidden="true">⋮⋮</span>',
    '    <div class="std-head-text">',
    '      <h2 id="std-title">标准库速查</h2>',
    '      <div class="std-kicker" id="std-kicker"></div>',
    '    </div>',
    '    <div class="std-win-actions">',
    '      <button type="button" class="std-collapse" aria-label="收起标准库速查面板" title="收起面板" aria-expanded="true">−</button>',
    '      <button type="button" class="std-close" aria-label="关闭标准库速查" title="关闭">×</button>',
    '    </div>',
    '  </div>',
    '  <div class="std-panel">',
    '    <div class="std-search">',
    '      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">',
    '        <circle cx="11" cy="11" r="7"></circle><path d="m20 20-3.5-3.5"></path>',
    '      </svg>',
    '      <label for="std-search" class="std-sr">搜索标准库条目</label>',
    '      <input id="std-search" type="search" placeholder="搜方法名或 trait 名，如 push_str、Copy"',
    '        autocomplete="off" spellcheck="false" enterkeyhint="search">',
    '      <span class="std-shortcut" aria-hidden="true">Ctrl K</span>',
    '    </div>',
    '    <div class="std-filters">',
    '      <div class="std-scope" role="group" aria-label="搜索范围">',
    '        <button type="button" class="std-filter-btn is-active" data-scope="all" aria-pressed="true">全书 <span class="std-scope-count" id="std-all-count"></span></button>',
    '        <button type="button" class="std-filter-btn" data-scope="chapter" aria-pressed="false">本章相关 <span class="std-scope-count" id="std-chapter-count"></span></button>',
    '      </div>',
    '      <label class="std-kind-wrap" for="std-kind-filter"><span>类型</span>',
    '        <select id="std-kind-filter"><option value="">全部</option></select>',
    '      </label>',
    '    </div>',
    '    <div class="std-body">',
    '      <div class="std-results-pane">',
    '        <div class="std-count" id="std-count" aria-live="polite"></div>',
    '        <ul class="std-results" id="std-results"></ul>',
    '      </div>',
    '      <div class="std-detail-pane" id="std-detail"></div>',
    '    </div>',
    '    <div class="std-foot"><span id="std-foot-note"></span><span id="std-foot-tool"></span></div>',
    '  </div>',
    '  <div class="std-resize" role="button" tabindex="0" aria-label="调整标准库速查窗口大小，方向键调整，按住 Shift 加快" title="拖动调整窗口大小"></div>',
    '</div>'
  ].join('\n');
  document.body.appendChild(overlay);

  var dialog = overlay.querySelector('.std-dialog');
  var head = overlay.querySelector('.std-head');
  var closeBtn = overlay.querySelector('.std-close');
  var collapseBtn = overlay.querySelector('.std-collapse');
  var panel = overlay.querySelector('.std-panel');
  var resizeHandle = overlay.querySelector('.std-resize');
  var searchInput = overlay.querySelector('#std-search');
  var listEl = overlay.querySelector('#std-results');
  var countEl = overlay.querySelector('#std-count');
  var detailEl = overlay.querySelector('#std-detail');
  var scopeWrap = overlay.querySelector('.std-scope');
  var scopeBtns = overlay.querySelectorAll('.std-scope .std-filter-btn');
  var kindSelect = overlay.querySelector('#std-kind-filter');

  overlay.querySelector('#std-all-count').textContent = entries.length;
  overlay.querySelector('#std-chapter-count').textContent = chapterEntries.length;
  if (!chapterEntries.length) scopeWrap.hidden = true;

  var KIND_ORDER = ['类型', 'trait', '宏', '固有方法', 'trait 方法', '关联函数', '函数', '常量', '类型别名'];
  var kinds = [];
  entries.forEach(function (e) {
    if (e.kind && kinds.indexOf(e.kind) === -1) kinds.push(e.kind);
  });
  kinds.sort(function (a, b) {
    var ia = KIND_ORDER.indexOf(a);
    var ib = KIND_ORDER.indexOf(b);
    if (ia === -1) ia = KIND_ORDER.length;
    if (ib === -1) ib = KIND_ORDER.length;
    return ia - ib;
  });
  kinds.forEach(function (k) {
    var opt = document.createElement('option');
    opt.value = k;
    opt.textContent = k;
    kindSelect.appendChild(opt);
  });

  var kickerText = (meta.title || '').replace(/^标准库速查\s*[·\-]\s*/, '');
  overlay.querySelector('.std-kicker').textContent = (kickerText ? kickerText + ' · ' : '') + entries.length + ' 条 · 本地离线可查';
  overlay.querySelector('#std-foot-note').textContent = meta.notice || '';
  overlay.querySelector('#std-foot-tool').textContent =
    (meta.toolchain || '') + (meta.edition ? ' · ' + meta.edition + ' edition' : '');

  var activeId = null;
  var visible = [];
  var lastFocus = null;
  var scope = 'all';
  var kindFilter = '';
  var hasOpened = false;
  var collapsed = false;
  var rect = null;
  var drag = null;
  var STORAGE_KEY = 'rust-book.std-lookup.rect.v1';
  var MIN_WIDTH = 360;
  var MIN_HEIGHT = 280;

  function viewport() {
    var docEl = document.documentElement;
    return {
      w: Math.max(1, docEl.clientWidth || window.innerWidth || 1),
      h: Math.max(1, docEl.clientHeight || window.innerHeight || 1)
    };
  }

  function clampRect(r) {
    var vp = viewport();
    var edge = vp.w <= 600 ? 8 : 12;
    var maxW = Math.max(1, vp.w - edge * 2);
    var maxH = Math.max(1, vp.h - edge * 2);
    var minW = Math.min(MIN_WIDTH, maxW);
    var minH = Math.min(MIN_HEIGHT, maxH);
    var width = Number(r.width) || minW;
    var height = Number(r.height) || minH;
    width = Math.min(Math.max(width, minW), maxW);
    height = Math.min(Math.max(height, minH), maxH);
    var left = Number(r.left) || 0;
    var top = Number(r.top) || 0;
    left = Math.min(Math.max(left, edge), Math.max(edge, vp.w - edge - width));
    top = Math.min(Math.max(top, edge), Math.max(edge, vp.h - edge - height));
    return {
      left: Math.round(left),
      top: Math.round(top),
      width: Math.round(width),
      height: Math.round(height)
    };
  }

  function defaultRect() {
    var vp = viewport();
    var edge = vp.w <= 600 ? 8 : 12;
    var width = Math.min(500, Math.max(1, vp.w - edge * 2));
    var height = Math.min(560, Math.round(vp.h * 0.62), Math.max(1, vp.h - edge * 2));
    height = Math.max(Math.min(MIN_HEIGHT, vp.h - edge * 2), height);
    var left = vp.w - width - (vp.w <= 600 ? 8 : 16);
    var top = Math.round(vp.h * 0.08);
    top = Math.max(edge, top);
    return clampRect({ left: left, top: top, width: width, height: height });
  }

  function loadRect() {
    try {
      var raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      var saved = JSON.parse(raw);
      return saved && typeof saved === 'object' ? saved : null;
    } catch (err) {
      return null;
    }
  }

  function saveRect() {
    if (!rect) return;
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(rect)); } catch (err) {}
  }

  function applyRect(r) {
    rect = clampRect(r);
    dialog.style.left = rect.left + 'px';
    dialog.style.top = rect.top + 'px';
    dialog.style.width = rect.width + 'px';
    dialog.style.height = rect.height + 'px';
  }

  function setCollapsed(next) {
    collapsed = !!next;
    dialog.classList.toggle('is-collapsed', collapsed);
    panel.hidden = collapsed;
    collapseBtn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
    collapseBtn.setAttribute('aria-label', collapsed ? '展开标准库速查面板' : '收起标准库速查面板');
    collapseBtn.title = collapsed ? '展开面板' : '收起面板';
    collapseBtn.textContent = collapsed ? '+' : '−';
    if (rect) applyRect(rect);
  }

  function focusSearch(select) {
    searchInput.focus();
    if (select) searchInput.select();
  }

  function copyText(text, btn) {
    function done(ok) {
      btn.textContent = ok ? '已复制 ✓' : '复制失败';
      if (btn.__stdTimer) clearTimeout(btn.__stdTimer);
      btn.__stdTimer = setTimeout(function () { btn.textContent = '复制'; }, 1500);
    }
    function fallback() {
      var prev = document.activeElement;
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-9999px';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      var ok = false;
      try {
        ta.select();
        ok = document.execCommand('copy');
      } catch (err) {
        ok = false;
      }
      document.body.removeChild(ta);
      if (prev && typeof prev.focus === 'function') prev.focus();
      done(ok);
    }
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(text).then(function () { done(true); }, fallback);
    } else {
      fallback();
    }
  }

  function makeCodeBox(text, className, heading, label) {
    var box = document.createElement('div');
    box.className = 'std-code-box';
    var row = document.createElement('div');
    row.className = 'std-section-row';
    var title = document.createElement('h3');
    title.className = 'std-section-title';
    title.textContent = heading;
    var pre = document.createElement('pre');
    pre.className = className;
    if (className === 'std-code') {
      var code = document.createElement('code');
      code.textContent = text;
      pre.appendChild(code);
    } else {
      pre.textContent = text;
    }
    var copy = document.createElement('button');
    copy.type = 'button';
    copy.className = 'std-copy';
    copy.textContent = '复制';
    copy.setAttribute('aria-label', label);
    copy.addEventListener('click', function () { copyText(text, copy); });
    row.appendChild(title);
    row.appendChild(copy);
    box.appendChild(row);
    box.appendChild(pre);
    detailEl.appendChild(box);
  }

  function lower(s) {
    return (s || '').toLowerCase();
  }

  function score(entry, q) {
    var name = lower(entry.name);
    var full = lower(entry.fullName);
    if (name === q || full === q) return 0;
    if (name.indexOf(q) === 0 || full.indexOf(q) === 0) return 1;
    if (name.indexOf(q) !== -1 || full.indexOf(q) !== -1) return 2;
    var kws = entry.keywords || [];
    for (var i = 0; i < kws.length; i++) {
      if (lower(kws[i]).indexOf(q) !== -1) return 3;
    }
    return 4;
  }

  function filterEntries(term) {
    var tokens = lower(term).split(/\s+/).filter(function (t) { return t.length > 0; });
    var hits = [];
    entries.forEach(function (e) {
      if (scope === 'chapter' && !chapterIds[e.id]) return;
      if (kindFilter && e.kind !== kindFilter) return;
      if (!tokens.length) {
        hits.push({ entry: e, score: e._order });
        return;
      }
      var hay = lower([e.name, e.fullName, e.owner, e.kind,
        (e.keywords || []).join(' '), e.summary, e.signature].join(' '));
      var total = 0;
      for (var i = 0; i < tokens.length; i++) {
        if (hay.indexOf(tokens[i]) === -1) return;
        total += score(e, tokens[i]);
      }
      hits.push({ entry: e, score: total });
    });
    if (tokens.length) {
      hits.sort(function (a, b) {
        return a.score - b.score || a.entry._order - b.entry._order;
      });
    }
    return hits.map(function (h) { return h.entry; });
  }

  function makeResultButton(entry) {
    var li = document.createElement('li');
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'std-result';
    btn.__stdId = entry.id;
    btn.title = entry.fullName || entry.name;
    btn.addEventListener('click', function () { selectEntry(entry.id); });

    var name = document.createElement('span');
    name.className = 'std-entry-name';
    name.textContent = entry.fullName || entry.name;
    var kind = document.createElement('span');
    kind.className = 'std-kind';
    kind.textContent = entry.kind || '';
    btn.appendChild(name);
    btn.appendChild(kind);

    li.appendChild(btn);
    return li;
  }

  function groupNames(items) {
    var names = GROUP_ORDER.slice();
    items.forEach(function (e) {
      if (names.indexOf(e.group) === -1) names.push(e.group);
    });
    return names;
  }

  function renderList(term) {
    listEl.innerHTML = '';
    var trimmed = term.trim();
    var countText;
    if (trimmed) {
      countText = '找到 ' + visible.length + ' 条';
      if (scope === 'chapter' && chapterEntries.length) countText += ' · 本章相关';
    } else if (scope === 'chapter' && chapterEntries.length) {
      countText = '本章相关 ' + visible.length + ' 条 · 全书 ' + entries.length + ' 条';
    } else {
      countText = (kindFilter ? '筛出 ' : '全书 ') + visible.length + ' 条';
    }
    if (kindFilter) countText += ' · ' + kindFilter;
    countEl.textContent = countText;

    if (!visible.length) {
      var empty = document.createElement('li');
      empty.className = 'std-empty';
      var hint = scope === 'chapter' && chapterEntries.length
        ? '当前只看本章相关的条目。可以点“全书”再找找，或者换个写法。'
        : '可以换个写法，或者直接试试英文 API 名。';
      empty.innerHTML = '没搜到符合条件的条目。<br>' + hint +
        ' 这份速查收了全书常见的 ' + entries.length +
        ' 个条目，不是完整标准库手册。<br><a href="https://doc.rust-lang.org/std/" target="_blank" rel="noopener noreferrer">去官方文档查 ↗</a>';
      listEl.appendChild(empty);
      return;
    }

    groupNames(visible).forEach(function (group) {
      var items = visible.filter(function (e) { return e.group === group; });
      if (!items.length) return;

      var heading = document.createElement('li');
      heading.className = 'std-group-title';
      var label = document.createElement('span');
      label.textContent = group;
      var num = document.createElement('span');
      num.textContent = items.length;
      heading.appendChild(label);
      heading.appendChild(num);
      listEl.appendChild(heading);

      items.forEach(function (entry) {
        listEl.appendChild(makeResultButton(entry));
      });
    });
  }

  function findResultButton(id) {
    var btns = listEl.querySelectorAll('.std-result');
    for (var i = 0; i < btns.length; i++) {
      if (btns[i].__stdId === id) return btns[i];
    }
    return null;
  }

  function syncActive() {
    var btns = listEl.querySelectorAll('.std-result');
    for (var i = 0; i < btns.length; i++) {
      var on = btns[i].__stdId === activeId;
      btns[i].classList.toggle('is-active', on);
      btns[i].setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  }

  function addLabel(text) {
    var h = document.createElement('h3');
    h.className = 'std-section-title';
    h.textContent = text;
    detailEl.appendChild(h);
  }

  function addText(section, className, text) {
    addLabel(section);
    var p = document.createElement('p');
    p.className = className;
    p.textContent = text;
    detailEl.appendChild(p);
  }

  function renderEmptyDetail() {
    detailEl.innerHTML = '';
    var wrap = document.createElement('div');
    wrap.className = 'std-detail-empty';
    var p1 = document.createElement('p');
    p1.textContent = '没有匹配的条目。';
    var p2 = document.createElement('p');
    p2.textContent = '这份速查收了全书常见的 ' + entries.length +
      ' 个条目，不是完整标准库手册。可以换个写法，或去看看官方文档。';
    var a = document.createElement('a');
    a.className = 'std-official';
    a.href = 'https://doc.rust-lang.org/std/';
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = '去官方标准库文档 ↗';
    wrap.appendChild(p1);
    wrap.appendChild(p2);
    wrap.appendChild(a);
    detailEl.appendChild(wrap);
  }

  function renderDetail(entry) {
    detailEl.innerHTML = '';
    if (!entry) {
      renderEmptyDetail();
      return;
    }

    var head = document.createElement('div');
    head.className = 'std-detail-head';
    var titleWrap = document.createElement('div');

    var h2 = document.createElement('h2');
    h2.textContent = entry.fullName || entry.name;
    titleWrap.appendChild(h2);

    var metaRow = document.createElement('div');
    metaRow.className = 'std-meta';
    var kind = document.createElement('span');
    kind.className = 'std-kind';
    kind.textContent = entry.kind || '';
    metaRow.appendChild(kind);
    if (entry.owner) {
      var owner = document.createElement('span');
      owner.className = 'std-owner';
      owner.textContent = entry.owner;
      metaRow.appendChild(owner);
    }
    titleWrap.appendChild(metaRow);
    head.appendChild(titleWrap);

    var official = document.createElement('a');
    official.className = 'std-official';
    official.href = entry.docs;
    official.target = '_blank';
    official.rel = 'noopener noreferrer';
    official.textContent = '官方文档 ↗';
    head.appendChild(official);
    detailEl.appendChild(head);

    makeCodeBox(entry.signature || '', 'std-sig', '函数签名', '复制函数签名');

    addText('它是干什么的', 'std-summary', entry.summary || '');

    makeCodeBox(entry.example || '', 'std-code', '最小例子', '复制示例代码');

    addText('注意 / 容易混', 'std-note', entry.note || '');

    if (entry.usedIn && entry.usedIn.length) {
      addLabel('书中相关小节');
      var links = document.createElement('div');
      links.className = 'std-links';
      entry.usedIn.forEach(function (used) {
        var a = document.createElement('a');
        a.className = 'std-chip';
        a.href = used.href;
        a.textContent = used.label;
        links.appendChild(a);
      });
      detailEl.appendChild(links);
    }

    if (entry.related && entry.related.length) {
      var relatedShown = 0;
      var relWrap = document.createElement('div');
      relWrap.className = 'std-links';
      entry.related.forEach(function (rid) {
        var rel = byId[rid];
        if (!rel) return;
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'std-chip std-rel';
        b.textContent = rel.fullName || rel.name;
        b.addEventListener('click', function () { jumpToRelated(rid); });
        relWrap.appendChild(b);
        relatedShown++;
      });
      if (relatedShown) {
        addLabel('相关条目');
        detailEl.appendChild(relWrap);
      }
    }
  }

  function selectEntry(id) {
    if (!byId[id]) return;
    activeId = id;
    syncActive();
    renderDetail(byId[id]);
    detailEl.scrollTop = 0;
  }

  function jumpToRelated(id) {
    if (!byId[id]) return;
    if (searchInput.value) {
      searchInput.value = '';
    }
    if (scope === 'chapter' && !chapterIds[id]) {
      scope = 'all';
      syncFilters();
    }
    if (kindFilter && byId[id].kind !== kindFilter) {
      kindFilter = '';
      kindSelect.value = '';
      syncFilters();
    }
    activeId = id;
    applyQuery('', false);
    var btn = findResultButton(id);
    if (btn && typeof btn.scrollIntoView === 'function') {
      btn.scrollIntoView({ block: 'nearest' });
    }
  }

  function applyQuery(term, keepDetailScroll) {
    visible = filterEntries(term);
    var found = false;
    for (var i = 0; i < visible.length; i++) {
      if (visible[i].id === activeId) { found = true; break; }
    }
    if (!found) activeId = visible.length ? visible[0].id : null;
    renderList(term);
    syncActive();
    renderDetail(activeId ? byId[activeId] : null);
    if (!keepDetailScroll) detailEl.scrollTop = 0;
  }

  function openModal(selectSearch) {
    if (!overlay.hidden) {
      focusSearch(!!selectSearch);
      return;
    }
    lastFocus = document.activeElement;
    if (!rect) rect = clampRect(loadRect() || defaultRect());
    else rect = clampRect(rect);
    setCollapsed(false);
    applyRect(rect);
    overlay.hidden = false;
    openBtn.setAttribute('aria-expanded', 'true');
    if (!hasOpened) {
      hasOpened = true;
      activeId = entries.length ? entries[0].id : null;
      applyQuery('');
      listEl.scrollTop = 0;
      detailEl.scrollTop = 0;
    }
    focusSearch(!!selectSearch);
  }

  function closeModal() {
    if (overlay.hidden) return;
    var hadFocus = dialog.contains(document.activeElement);
    endPointer();
    overlay.hidden = true;
    openBtn.setAttribute('aria-expanded', 'false');
    if (hadFocus && lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus();
  }

  function startPointer(e, mode) {
    if (overlay.hidden) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (!rect) rect = clampRect(loadRect() || defaultRect());
    var target = mode === 'move' ? head : resizeHandle;
    drag = {
      mode: mode,
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      left: rect.left,
      top: rect.top,
      width: rect.width,
      height: rect.height
    };
    if (mode === 'move') {
      head.classList.add('is-dragging');
      dialog.classList.add('is-dragging');
    } else {
      dialog.classList.add('is-resizing');
    }
    try { target.setPointerCapture(e.pointerId); } catch (err) {}
    e.preventDefault();
  }

  function movePointer(e) {
    if (!drag || e.pointerId !== drag.id) return;
    var dx = e.clientX - drag.x;
    var dy = e.clientY - drag.y;
    if (drag.mode === 'move') {
      applyRect({ left: drag.left + dx, top: drag.top + dy, width: drag.width, height: drag.height });
    } else {
      applyRect({ left: drag.left, top: drag.top, width: drag.width + dx, height: drag.height + dy });
    }
    e.preventDefault();
  }

  function endPointer(e) {
    if (!drag) return;
    if (e && e.pointerId !== undefined && e.pointerId !== drag.id) return;
    var d = drag;
    drag = null;
    var target = d.mode === 'move' ? head : resizeHandle;
    try { target.releasePointerCapture(d.id); } catch (err) {}
    head.classList.remove('is-dragging');
    dialog.classList.remove('is-dragging');
    dialog.classList.remove('is-resizing');
    if (rect) {
      applyRect(rect);
      saveRect();
    }
  }

  function nudgeRect(key, step, mode) {
    if (!rect || overlay.hidden) return false;
    var r = { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
    if (mode === 'move') {
      if (key === 'ArrowLeft') r.left -= step;
      else if (key === 'ArrowRight') r.left += step;
      else if (key === 'ArrowUp') r.top -= step;
      else if (key === 'ArrowDown') r.top += step;
      else return false;
    } else {
      if (key === 'ArrowLeft') r.width -= step;
      else if (key === 'ArrowRight') r.width += step;
      else if (key === 'ArrowUp') r.height -= step;
      else if (key === 'ArrowDown') r.height += step;
      else return false;
    }
    applyRect(r);
    saveRect();
    return true;
  }

  function syncFilters() {
    for (var i = 0; i < scopeBtns.length; i++) {
      var on = scopeBtns[i].getAttribute('data-scope') === scope;
      scopeBtns[i].classList.toggle('is-active', on);
      scopeBtns[i].setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  }

  openBtn.addEventListener('click', function () { openModal(false); });
  closeBtn.addEventListener('click', closeModal);
  collapseBtn.addEventListener('click', function () {
    setCollapsed(!collapsed);
    if (!collapsed) focusSearch(false);
  });
  head.addEventListener('pointerdown', function (e) {
    if (e.target && e.target.closest && e.target.closest('button')) return;
    startPointer(e, 'move');
  });
  head.addEventListener('pointermove', movePointer);
  head.addEventListener('pointerup', endPointer);
  head.addEventListener('pointercancel', endPointer);
  resizeHandle.addEventListener('pointerdown', function (e) { startPointer(e, 'resize'); });
  resizeHandle.addEventListener('pointermove', movePointer);
  resizeHandle.addEventListener('pointerup', endPointer);
  resizeHandle.addEventListener('pointercancel', endPointer);
  head.addEventListener('keydown', function (e) {
    if (e.target !== head) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      if (nudgeRect(e.key, e.shiftKey ? 48 : 16, 'move')) e.preventDefault();
    }
  });
  resizeHandle.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      if (nudgeRect(e.key, e.shiftKey ? 48 : 16, 'resize')) e.preventDefault();
    }
  });
  window.addEventListener('resize', function () {
    if (!overlay.hidden && rect) applyRect(rect);
  });

  searchInput.addEventListener('input', function () {
    applyQuery(searchInput.value, false);
    listEl.scrollTop = 0;
  });

  for (var si = 0; si < scopeBtns.length; si++) {
    scopeBtns[si].addEventListener('click', function () {
      var next = this.getAttribute('data-scope');
      if (next === scope) return;
      scope = next;
      syncFilters();
      applyQuery(searchInput.value, false);
      listEl.scrollTop = 0;
    });
  }

  kindSelect.addEventListener('change', function () {
    kindFilter = kindSelect.value;
    applyQuery(searchInput.value, false);
    listEl.scrollTop = 0;
  });

  document.addEventListener('keydown', function (e) {
    var key = e.key || '';
    var isK = key === 'k' || key === 'K' || e.code === 'KeyK';
    if ((e.ctrlKey || e.metaKey) && !e.altKey && isK) {
      e.preventDefault();
      openModal(true);
      return;
    }
    if (overlay.hidden) return;

    if (key === 'Escape') {
      e.preventDefault();
      closeModal();
      return;
    }
    if (document.activeElement === searchInput && (key === 'ArrowDown' || key === 'ArrowUp')) {
      if (!visible.length) return;
      e.preventDefault();
      var idx = -1;
      for (var i = 0; i < visible.length; i++) {
        if (visible[i].id === activeId) { idx = i; break; }
      }
      var next = key === 'ArrowDown'
        ? (idx < 0 ? 0 : Math.min(idx + 1, visible.length - 1))
        : (idx < 0 ? visible.length - 1 : Math.max(idx - 1, 0));
      var nextId = visible[next].id;
      if (nextId !== activeId) {
        activeId = nextId;
        syncActive();
        renderDetail(byId[activeId]);
        detailEl.scrollTop = 0;
        var btn = findResultButton(activeId);
        if (btn && typeof btn.scrollIntoView === 'function') {
          btn.scrollIntoView({ block: 'nearest' });
        }
      }
      return;
    }
    if (document.activeElement === searchInput && key === 'Enter') {
      if (activeId) {
        var activeBtn = findResultButton(activeId);
        if (activeBtn) {
          e.preventDefault();
          activeBtn.focus();
        }
      }
    }
  });
})();
