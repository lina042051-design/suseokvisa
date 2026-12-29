/* =========================================================
   수석행정사 사무소 — main.js
   글 목록은 posts.json(서버) 또는 posts.js(로컬 파일)에서 읽습니다.
   ========================================================= */
(function () {
  'use strict';

  /* ---------------- utils ---------------- */
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
  function fmtDate(d) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(d || ''));
    return m ? m[1] + '.' + m[2] + '.' + m[3] : (d || '');
  }

  /* ---------------- minimal markdown ---------------- */
  function inline(t) {
    var s = esc(t);
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
    s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
    s = s.replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, '$1<a href="$2" target="_blank" rel="noopener">$2</a>');
    return s;
  }

  function mdToHtml(md) {
    var lines = String(md || '').replace(/\r/g, '').split('\n');
    var out = [], i = 0, para = [];

    function flushPara() {
      if (para.length) {
        out.push('<p>' + inline(para.join(' ')) + '</p>');
        para = [];
      }
    }
    function isTableRow(l) { return /^\s*\|.*\|\s*$/.test(l); }
    function isSep(l) { return /^\s*\|?[\s:|-]+\|[\s:|-]*$/.test(l) && l.indexOf('-') > -1; }

    while (i < lines.length) {
      var line = lines[i];
      var t = line.trim();

      if (!t) { flushPara(); i++; continue; }

      /* table */
      if (isTableRow(line) && i + 1 < lines.length && isSep(lines[i + 1])) {
        flushPara();
        var head = line.split('|').slice(1, -1).map(function (c) { return c.trim(); });
        var rows = [];
        i += 2;
        while (i < lines.length && isTableRow(lines[i])) {
          rows.push(lines[i].split('|').slice(1, -1).map(function (c) { return c.trim(); }));
          i++;
        }
        var html = '<table><thead><tr>' + head.map(function (c) { return '<th>' + inline(c) + '</th>'; }).join('') + '</tr></thead><tbody>';
        rows.forEach(function (r) {
          html += '<tr>' + r.map(function (c) { return '<td>' + inline(c) + '</td>'; }).join('') + '</tr>';
        });
        out.push(html + '</tbody></table>');
        continue;
      }

      /* heading */
      if (/^■\s+/.test(t)) { flushPara(); out.push('<h3>' + inline(t.replace(/^■\s+/, '')) + '</h3>'); i++; continue; }
      var h = /^(#{1,6})\s+(.*)$/.exec(t);
      if (h) {
        flushPara();
        var lvl = Math.min(h[1].length + 1, 4);
        out.push('<h' + lvl + '>' + inline(h[2]) + '</h' + lvl + '>');
        i++; continue;
      }

      /* hr */
      if (/^-{3,}$/.test(t) || /^\*{3,}$/.test(t)) { flushPara(); out.push('<hr>'); i++; continue; }

      /* blockquote */
      if (/^>\s?/.test(t)) {
        flushPara();
        var q = [];
        while (i < lines.length && /^>\s?/.test(lines[i].trim())) { q.push(lines[i].trim().replace(/^>\s?/, '')); i++; }
        out.push('<blockquote>' + inline(q.join(' ')) + '</blockquote>');
        continue;
      }

      /* list */
      var li = /^(\s*)[·•\-]\s+(.*)$/.exec(line);
      if (li) {
        flushPara();
        var items = [];
        while (i < lines.length) {
          var m2 = /^(\s*)[·•\-]\s+(.*)$/.exec(lines[i]);
          if (!m2) break;
          items.push('<li>' + inline(m2[2]) + '</li>');
          i++;
        }
        out.push('<ul>' + items.join('') + '</ul>');
        continue;
      }

      /* paragraphs: merge consecutive plain lines */
      para.push(t);
      i++;
    }
    flushPara();
    return out.join('\n');
  }

  /* ---------------- header / menu ---------------- */
  var header = $('#siteHeader');
  if (header) {
    var onScroll = function () {
      if (window.scrollY > 8) header.classList.add('is-scrolled');
      else header.classList.remove('is-scrolled');
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  var menuBtn = $('#menuBtn'), nav = $('#nav');
  if (menuBtn && nav) {
    menuBtn.addEventListener('click', function () {
      var open = nav.classList.toggle('open');
      menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      menuBtn.setAttribute('aria-label', open ? '메뉴 닫기' : '메뉴 열기');
    });
    $$('a', nav).forEach(function (a) {
      a.addEventListener('click', function () {
        nav.classList.remove('open');
        menuBtn.setAttribute('aria-expanded', 'false');
      });
    });
  }

  /* ---------------- body scroll lock ---------------- */
  var locks = 0;
  function lockScroll(on) {
    locks = Math.max(0, locks + (on ? 1 : -1));
    document.body.style.overflow = locks ? 'hidden' : '';
  }

  /* ---------------- business modal ---------------- */
  var modal = $('#bizModal');
  var modalTitle = $('#bizModalTitle'), modalNo = $('#bizModalNo'),
      modalSub = $('#bizModalSub'), modalBody = $('#bizModalBody');
  var lastFocus = null;

  var bizMeta = {
    visa: { no: '01', sub: '체류자격 변경·연장 · 사증 · 결혼이민 · 숙련기능인력 · 지역특화형' },
    iso: { no: '02', sub: 'HACCP · 메인비즈 · 이노비즈 · ISO 9001·14001·45001 · ESG' },
    appeal: { no: '03', sub: '토지보상 · 영업정지 · 음주운전 · 과징금 등 행정처분 대응' },
    corp: { no: '04', sub: '사단법인 · 재단법인 · 사회적협동조합 · 사회적기업 · 공장등록' },
    procure: { no: '05', sub: '나라장터 입찰 · 조달청 등록 · 입찰 서류' },
    permit: { no: '06', sub: '재가복지 · 요양원 · 요양병원 인허가 · 폐기물 수집·운반업 허가' }
  };

  function openBiz(key, trigger) {
    if (!modal) return;
    var src = $('[data-biz-detail="' + key + '"]');
    if (!src) return;
    var card = $('.biz-card[data-biz="' + key + '"]');
    var title = card ? $('h3', card).firstChild.textContent.trim() : '';
    var meta = bizMeta[key] || {};
    modalNo.textContent = 'PRACTICE ' + (meta.no || '');
    modalTitle.textContent = title;
    modalSub.textContent = meta.sub || '';
    modalBody.innerHTML = src.innerHTML;
    modalBody.scrollTop = 0;
    lastFocus = trigger || document.activeElement;
    modal.hidden = false;
    lockScroll(true);
    $('#bizModalClose').focus();
  }
  function closeBiz() {
    if (!modal || modal.hidden) return;
    modal.hidden = true;
    lockScroll(false);
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  $$('.biz-card').forEach(function (card) {
    card.addEventListener('click', function () { openBiz(card.getAttribute('data-biz'), card); });
    card.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openBiz(card.getAttribute('data-biz'), card); }
    });
  });
  if (modal) {
    modal.addEventListener('click', function (e) {
      if (e.target.hasAttribute('data-close') || e.target.id === 'bizModalClose') closeBiz();
    });
  }

  /* ---------------- journal ---------------- */
  var listEl = $('#journalList'), chipsEl = $('#journalChips'), searchEl = $('#journalSearch');
  var state = { all: [], cat: '전체', q: '' };

  function renderChips(cats) {
    if (!chipsEl) return;
    var items = ['전체'].concat(cats);
    chipsEl.innerHTML = items.map(function (c, idx) {
      return '<button class="chip" type="button" data-cat="' + esc(c) + '" aria-pressed="' + (idx === 0) + '">' + esc(c) + '</button>';
    }).join('');
    $$('.chip', chipsEl).forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.cat = btn.getAttribute('data-cat');
        $$('.chip', chipsEl).forEach(function (b) { b.setAttribute('aria-pressed', String(b === btn)); });
        renderList();
      });
    });
  }

  function filtered() {
    var q = state.q.trim().toLowerCase();
    return state.all.filter(function (p) {
      if (state.cat !== '전체' && p.category !== state.cat) return false;
      if (!q) return true;
      var hay = (p.title + ' ' + p.summary + ' ' + (p.tags || []).join(' ') + ' ' + p.body).toLowerCase();
      return hay.indexOf(q) > -1;
    });
  }

  function renderList() {
    if (!listEl) return;
    var rows = filtered();
    if (!rows.length) {
      listEl.innerHTML = '<p class="journal-empty">' + (state.q ? '검색 결과가 없습니다.' : '등록된 글이 없습니다.') + '</p>';
      return;
    }
    listEl.innerHTML = rows.map(function (p, i) {
      return '' +
        '<button class="post-item" type="button" data-id="' + esc(p.id) + '" aria-label="' + esc(p.title) + ' 글 읽기">' +
          '<span class="post-index">' + String(i + 1).padStart(2, '0') + '</span>' +
          '<span class="post-main">' +
            '<span class="post-cat">' + esc(p.category) + '</span>' +
            '<span class="post-title">' + esc(p.title) + '</span>' +
            '<span class="post-sum">' + esc(p.summary) + '</span>' +
          '</span>' +
          '<span class="post-side">' +
            '<span class="post-date">' + fmtDate(p.date) + '</span>' +
            '<span class="post-arrow" aria-hidden="true">→</span>' +
          '</span>' +
        '</button>';
    }).join('');
    $$('.post-item', listEl).forEach(function (btn) {
      btn.addEventListener('click', function () { openPost(btn.getAttribute('data-id')); });
    });
  }

  if (searchEl) {
    searchEl.addEventListener('input', function () {
      state.q = searchEl.value;
      renderList();
    });
  }

  /* ---------------- reader ---------------- */
  var reader = $('#reader');
  var readerTitle = $('#readerTitle'), readerMeta = $('#readerMeta'), readerCat = $('#readerCat'),
      readerImg = $('#readerImg'), readerContent = $('#readerContent'), readerTags = $('#readerTags');

  function findPost(id) {
    return state.all.filter(function (p) { return p.id === id; })[0];
  }

  function openPost(id, pushHash) {
    var p = findPost(id);
    if (!p || !reader) return;
    readerTitle.textContent = p.title;
    readerCat.textContent = p.category;
    var metaHtml = '<span>' + fmtDate(p.date) + '</span><span>·</span><span>수석행정사 사무소</span>';
    var blogSrc = p.url || p.blog_url;
    if (blogSrc) metaHtml += '<a class="reader-src" href="' + esc(blogSrc) + '" target="_blank" rel="noopener">네이버 블로그 원문 보기 <span aria-hidden="true">↗</span></a>';
    readerMeta.innerHTML = metaHtml;
    if (p.image) {
      readerImg.src = p.image;
      readerImg.alt = p.title;
      readerImg.parentNode.style.display = '';
    } else {
      readerImg.parentNode.style.display = 'none';
    }
    readerContent.innerHTML = mdToHtml(p.body);
    readerTags.innerHTML = (p.tags || []).map(function (t) { return '<li>#' + esc(t) + '</li>'; }).join('');
    reader.hidden = false;
    reader.scrollTop = 0;
    document.documentElement.style.scrollBehavior = 'auto';
    lockScroll(true);
    if (pushHash !== false && history.replaceState) history.replaceState(null, '', '#post-' + p.id);
    $('#readerBack').focus();
  }

  function closePost() {
    if (!reader || reader.hidden) return;
    reader.hidden = true;
    lockScroll(false);
    if (history.replaceState) history.replaceState(null, '', location.pathname + location.search);
    var t = $('.post-item[data-id="' + (readerTitle.dataset.id || '') + '"]');
    if (t) t.focus();
  }

  if (reader) {
    $('#readerBack').addEventListener('click', closePost);
  }

  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (reader && !reader.hidden) { closePost(); return; }
    if (modal && !modal.hidden) { closeBiz(); }
  });

  /* ---------------- load posts ---------------- */
  function apply(data) {
    var posts = (data && data.posts) || [];
    posts = posts.slice().sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });
    state.all = posts;
    var cats = (data && data.categories) || [];
    var used = posts.map(function (p) { return p.category; }).filter(function (c, i, arr) { return arr.indexOf(c) === i; });
    var ordered = cats.filter(function (c) { return used.indexOf(c) > -1; }).concat(used.filter(function (c) { return cats.indexOf(c) < 0; }));
    renderChips(ordered);
    renderList();

    var m = /#post-([\w-]+)/.exec(location.hash || '');
    if (m && findPost(m[1])) openPost(m[1], false);
  }

  function load() {
    if (location.protocol === 'file:') {
      if (window.POSTS_DATA) return apply(window.POSTS_DATA);
      return empty();
    }
    fetch('posts.json', { cache: 'no-cache' })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(apply)
      .catch(function () {
        if (window.POSTS_DATA) apply(window.POSTS_DATA);
        else empty();
      });
  }
  function empty() {
    if (listEl) listEl.innerHTML = '<p class="journal-empty">글 목록을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</p>';
  }

  /* 글 목록 영역이 있는 페이지(index.html)에서만 글을 불러옵니다.
     지역 페이지처럼 목록이 없는 화면에서는 posts.json 요청을 보내지 않습니다. */
  if (listEl) load();
})();
