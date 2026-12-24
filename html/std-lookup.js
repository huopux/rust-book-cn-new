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
    '<div class="std-dialog" role="dialog" aria-modal="true" aria-labelledby="std-title">',
    '  <div class="std-head">',
    '    <div>',
    '      <h2 id="std-title">标准库速查</h2>',
    '      <div class="std-kicker"></div>',
    '    </div>',
    '    <button type="button" class="std-close" aria-label="关闭标准库速查">×</button>',
    '  </div>',
    '  <div class="std-search">',
    '    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">',
    '      <circle cx="11" cy="11" r="7"></circle><path d="m20 20-3.5-3.5"></path>',
    '    </svg>',
    '    <label for="std-search" class="std-sr">搜索标准库条目</label>',
    '    <input id="std-search" type="search" placeholder="搜方法名或 trait 名，如 push_str、Copy"',
    '      autocomplete="off" spellcheck="false" enterkeyhint="search">',
    '    <span class="std-shortcut" aria-hidden="true">Ctrl K</span>',
    '  </div>',
    '  <div class="std-filters">',
    '    <div class="std-scope" role="group" aria-label="搜索范围">',
    '      <button type="button" class="std-filter-btn is-active" data-scope="all" aria-pressed="true">全书 <span class="std-scope-count" id="std-all-count"></span></button>',
    '      <button type="button" class="std-filter-btn" data-scope="chapter" aria-pressed="false">本章相关 <span class="std-scope-count" id="std-chapter-count"></span></button>',
    '    </div>',
    '    <label class="std-kind-wrap" for="std-kind-filter"><span>类型</span>',
    '      <select id="std-kind-filter"><option value="">全部</option></select>',
    '    </label>',
    '  </div>',
    '  <div class="std-body">',
    '    <div class="std-results-pane">',
    '      <div class="std-count" id="std-count" aria-live="polite"></div>',
    '      <ul class="std-results" id="std-results"></ul>',
    '    </div>',
    '    <div class="std-detail-pane" id="std-detail"></div>',
    '  </div>',
    '  <div class="std-foot"><span id="std-foot-note"></span><span id="std-foot-tool"></span></div>',
    '</div>'
  ].join('\n');
  document.body.appendChild(overlay);

  var dialog = overlay.querySelector('.std-dialog');
  var closeBtn = overlay.querySelector('.std-close');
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

    var sig = document.createElement('pre');
    sig.className = 'std-sig';
    sig.textContent = entry.signature || '';
    detailEl.appendChild(sig);

    addText('它是干什么的', 'std-summary', entry.summary || '');

    addLabel('最小例子');
    var example = document.createElement('pre');
    example.className = 'std-code';
    var code = document.createElement('code');
    code.textContent = entry.example || '';
    example.appendChild(code);
    detailEl.appendChild(example);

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

  function openModal() {
    if (!overlay.hidden) {
      searchInput.focus();
      searchInput.select();
      return;
    }
    lastFocus = document.activeElement;
    overlay.hidden = false;
    document.body.classList.add('std-modal-open');
    openBtn.setAttribute('aria-expanded', 'true');
    searchInput.value = '';
    activeId = entries.length ? entries[0].id : null;
    applyQuery('');
    listEl.scrollTop = 0;
    detailEl.scrollTop = 0;
    searchInput.focus();
    searchInput.select();
  }

  function closeModal() {
    if (overlay.hidden) return;
    overlay.hidden = true;
    document.body.classList.remove('std-modal-open');
    openBtn.setAttribute('aria-expanded', 'false');
    if (lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus();
  }

  function syncFilters() {
    for (var i = 0; i < scopeBtns.length; i++) {
      var on = scopeBtns[i].getAttribute('data-scope') === scope;
      scopeBtns[i].classList.toggle('is-active', on);
      scopeBtns[i].setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  }

  function trapFocus(e) {
    var nodes = dialog.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])');
    var items = [];
    for (var i = 0; i < nodes.length; i++) {
      if (nodes[i].offsetParent !== null) items.push(nodes[i]);
    }
    if (!items.length) return;
    var first = items[0];
    var last = items[items.length - 1];
    var cur = document.activeElement;
    if (!dialog.contains(cur)) {
      e.preventDefault();
      (e.shiftKey ? last : first).focus();
      return;
    }
    if (e.shiftKey && cur === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && cur === last) {
      e.preventDefault();
      first.focus();
    }
  }

  openBtn.addEventListener('click', openModal);
  closeBtn.addEventListener('click', closeModal);
  overlay.addEventListener('click', function (e) {
    if (e.target === overlay) closeModal();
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
      openModal();
      return;
    }
    if (overlay.hidden) return;

    if (key === 'Escape') {
      e.preventDefault();
      closeModal();
      return;
    }
    if (key === 'Tab') {
      trapFocus(e);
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
