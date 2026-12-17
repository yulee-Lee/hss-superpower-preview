/* 我的人社超能力：永續未來術 — 前端互動
   GSAP 未載入或使用者偏好減少動態時，內容一律直接呈現，不預先隱藏。 */
(function () {
  'use strict';

  var doc = document;
  var root = doc.documentElement;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var hasGsap = typeof window.gsap !== 'undefined' && typeof window.ScrollTrigger !== 'undefined';
  var animate = hasGsap && !reduce;
  root.classList.add('js');

  function $(sel, ctx) { return (ctx || doc).querySelector(sel); }
  function $all(sel, ctx) { return Array.prototype.slice.call((ctx || doc).querySelectorAll(sel)); }

  var store = {
    get: function (k) { try { return window.localStorage.getItem(k); } catch (err) { return null; } },
    set: function (k, v) { try { window.localStorage.setItem(k, v); } catch (err) { /* 私密模式或封鎖儲存時略過 */ } }
  };

  /* ---------- 導覽列：下捲隱藏、上捲出現、閱讀進度、回頂端 ---------- */
  var header = $('[data-header]');
  var bar = $('[data-progress]');
  var toTop = $('[data-to-top]');
  var lastY = window.scrollY;
  var ticking = false;
  var jumpLock = false; /* 年代／區段跳轉期間固定收起頁首，讓大→小、小→大的落點一致（12/1 校方手機版 11-2） */
  $all('.subnav-bar a[href^="#"]').forEach(function (a) {
    a.addEventListener('click', function () {
      if (!window.matchMedia('(max-width: 720px)').matches) return; /* 只限手機，電腦版維持原行為 */
      if (header && !header.classList.contains('menu-open')) header.classList.add('is-hidden');
      jumpLock = true;
      window.setTimeout(function () { jumpLock = false; lastY = window.scrollY; }, 1600);
    });
  });

  function onScroll() {
    var y = window.scrollY;
    var max = doc.documentElement.scrollHeight - window.innerHeight;
    if (bar) bar.style.transform = 'scaleX(' + (max > 0 ? Math.min(1, y / max) : 0) + ')';
    if (header && !header.classList.contains('menu-open') && !jumpLock) {
      if (y > lastY && y > 240) header.classList.add('is-hidden');
      else if (y < lastY - 4 || y < 120) header.classList.remove('is-hidden');
    }
    if (toTop) toTop.classList.toggle('is-on', y > window.innerHeight);
    lastY = y;
    ticking = false;
  }
  window.addEventListener('scroll', function () {
    if (!ticking) { window.requestAnimationFrame(onScroll); ticking = true; }
  }, { passive: true });
  onScroll();

  if (toTop) {
    toTop.addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
      var skip = $('.brand');
      if (skip) skip.focus({ preventScroll: true });
    });
  }

  /* ---------- 行動版選單 ---------- */
  var menuBtn = $('[data-menu-btn]');
  var menu = $('[data-menu]');
  /* 選單開啟時，被遮住的頁面內容不可聚焦，Tab 不會跑到看不見的位置 */
  var behindMenu = $all('.skip, #main, .pager, .site-footer, [data-to-top]');
  function setMenu(open) {
    if (!menuBtn || !menu) return;
    menuBtn.setAttribute('aria-expanded', String(open));
    menu.classList.toggle('is-open', open);
    header.classList.toggle('menu-open', open);
    doc.body.style.overflow = open ? 'hidden' : '';
    behindMenu.forEach(function (el) { el.inert = open; });
    if (open) {
      header.classList.remove('is-hidden');
      var first = $('a', menu);
      if (first) first.focus();
    }
  }
  if (menuBtn && menu) {
    menuBtn.addEventListener('click', function () {
      setMenu(menuBtn.getAttribute('aria-expanded') !== 'true');
    });
    doc.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' && menu.classList.contains('is-open')) { setMenu(false); menuBtn.focus(); }
    });
    $all('a', menu).forEach(function (a) { a.addEventListener('click', function () { setMenu(false); }); });
    /* 與 CSS 行動版斷點同一條件，避免 1080～1081 之間的小數寬度留下 inert 與捲動鎖定 */
    window.matchMedia('(max-width: 1080px)').addEventListener('change', function (mq) { if (!mq.matches) setMenu(false); });
  }

  /* ---------- 進場動畫與顯影 ----------
     11/28 第二次校稿：區塊依頁內編號串接——
     每個 [data-reveal] 是一個動畫單位；同一群組（整頁、單一關卡、單一角色介紹）內依版面順序，
     前一個單位播完才接下一個；單位要進入視窗才開始，已捲過而不在畫面上的單位不會擋住後面。
     標 data-chars 的標題自左至右逐字出現；其餘以「整段／整塊」為單位由下往上浮現（少數區塊保留左右進場）。
     data-seq-with：與前一個單位同時出現。完全離開視窗後重設，再次進入畫面時重播。
     任何例外或逾時都直接把內容顯示出來，不會停在透明狀態。 */
  function revealAll() {
    $all('[data-reveal], [data-reveal] .ch, .page-supply .vthumb').forEach(function (el) {
      el.style.opacity = ''; el.style.transform = ''; el.style.translate = ''; el.style.rotate = ''; el.style.scale = '';
    });
  }
  window.__hssSeq = { hold: function () {}, replay: function () {}, group: function () { return null; } };
  if (animate && typeof window.IntersectionObserver === 'function') {
    try {
      var gsap = window.gsap;
      gsap.registerPlugin(window.ScrollTrigger);

      /* 背景特效：半色調網點與畫格外框以不同速度位移，形成景深 */
      var scrubBody = { trigger: doc.body, start: 'top top', end: 'bottom bottom', scrub: 0.8 };
      gsap.to('.bg-halftone', { y: -180, ease: 'none', scrollTrigger: scrubBody });

      /* 首頁主視覺：展名由潛影浮現 */
      var heroLines = $all('[data-hero-line]');
      var heroTl = null;
      if (heroLines.length) {
        heroTl = gsap.timeline({ delay: 0.15, paused: true })
          .from(heroLines, { opacity: 0, filter: 'blur(10px) contrast(0.6)', y: 36, duration: 1.8, stagger: 0.3, ease: 'power2.out' })
          .from('.hero-en, .hero-meta', { opacity: 0, y: 22, duration: 1.3, stagger: 0.2, ease: 'power2.out' }, '-=1.0');
      }

      /* 各區塊進場方向：預設由下往上；少數區塊沿用左右進場（手機版位移縮小，避免橫向溢出） */
      var DX = window.matchMedia('(max-width: 720px)').matches ? 24 : 56;
      var FX = [
        ['.page-powers .power-big', function (el) {
          var i = $all('.power-block').indexOf(el.closest('.power-block'));
          return { x: i % 2 ? DX : -DX, y: 0 };
        }],
        ['.page-awaken .intro-h', function () { return { x: -DX, y: 0 }; }],
        ['.page-timeline .events', function () { return { x: -DX, y: 0 }; }],
        ['.page-events .ticket', function () { return { x: -DX, y: 0 }; }],
        ['.page-events .lecture', function () { return { x: DX, y: 0 }; }]
      ];
      var fxFrom = function (el) {
        var d = el.getAttribute('data-fx');
        if (d === 'l') return { x: -DX, y: 0 };
        if (d === 'r') return { x: DX, y: 0 };
        for (var i = 0; i < FX.length; i++) { if (el.matches(FX[i][0])) return FX[i][1](el); }
        return { x: 0, y: 32 };
      };

      var groups = [];
      var groupFor = function (el) {
        var root = el.closest('.power-block, [data-stage]') || el.closest('main') || doc.body;
        for (var i = 0; i < groups.length; i++) { if (groups[i].root === root) return groups[i]; }
        var g = { root: root, items: [], busy: false, hold: false };
        groups.push(g);
        return g;
      };

      /* 逐字只拆標題（data-chars）；拆字只在這裡由 JS 完成，HTML 與文案不變、保留不換行詞組的 span */
      var splitChars = function (el) {
        var chars = [];
        var walker = doc.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        var nodes = [];
        while (walker.nextNode()) { nodes.push(walker.currentNode); }
        nodes.forEach(function (node) {
          var frag = doc.createDocumentFragment();
          Array.from(node.nodeValue).forEach(function (c) {
            var s = doc.createElement('span');
            s.className = 'ch';
            s.textContent = c;
            frag.appendChild(s);
            chars.push(s);
          });
          node.parentNode.replaceChild(frag, node);
        });
        return chars;
      };

      var units = [];
      $all('[data-reveal]').forEach(function (el) {
        if (el.parentElement && el.parentElement.closest('[data-reveal]')) return; /* 巢狀者隨外層單位一起出現 */
        if (!el.textContent.trim() && !el.querySelector('img')) return;
        var u = { el: el, chars: null, fx: null, each: 0, state: 'shown', inView: false, token: 0, release: null,
          withPrev: el.hasAttribute('data-seq-with') };
        if (el.hasAttribute('data-chars')) {
          u.chars = splitChars(el);
          u.each = Math.min(0.07, 1.4 / Math.max(1, u.chars.length));
        } else {
          u.fx = fxFrom(el);
        }
        u.g = groupFor(el);
        u.g.items.push(u);
        el.__unit = u;
        units.push(u);
      });
      /* 佇列順序：依 data-seq 數值；沒標的單位沿用前一個單位的序號（接在它後面），同值保持版面順序。
         data-seq-with 的同播單位沿用主單位序號，因此仍緊接在主單位之後。 */
      groups.forEach(function (g) {
        var cur = -Infinity;
        g.items.forEach(function (u, i) {
          var v = parseFloat(u.el.getAttribute('data-seq'));
          if (!u.withPrev && !isNaN(v)) cur = v;
          u.seqKey = cur;
          u.domIdx = i;
        });
        g.items.sort(function (a, b) { return a.seqKey - b.seqKey || a.domIdx - b.domIdx; });
      });

      var hideUnit = function (u) {
        u.token++;
        u.state = 'hidden';
        if (u.chars) { gsap.killTweensOf(u.chars); gsap.set(u.chars, { opacity: 0 }); }
        else { gsap.killTweensOf(u.el); gsap.set(u.el, { opacity: 0, x: u.fx.x, y: u.fx.y }); }
        var r = u.release; u.release = null;
        if (r) r();
      };
      var showUnit = function (u) {
        u.token++;
        u.state = 'shown';
        if (u.chars) { gsap.killTweensOf(u.chars); gsap.set(u.chars, { opacity: 1 }); }
        else { gsap.killTweensOf(u.el); gsap.set(u.el, { opacity: 1, x: 0, y: 0 }); }
      };
      var playUnit = function (u, done) {
        var tk = ++u.token;
        var finished = false;
        u.state = 'playing';
        var fin = function () {
          if (finished) return;
          finished = true;
          u.release = null;
          if (u.token === tk) u.state = 'shown';
          done();
        };
        u.release = fin;
        var dur;
        if (u.chars) {
          dur = 0.5 + u.each * (u.chars.length - 1);
          gsap.to(u.chars, { opacity: 1, duration: 0.5, ease: 'none', stagger: { each: u.each }, overwrite: true, onComplete: fin });
        } else {
          dur = 0.85;
          gsap.to(u.el, { opacity: 1, x: 0, y: 0, duration: dur, ease: 'power3.out', overwrite: true, onComplete: fin });
        }
        /* 保險：動畫被中斷或分頁在背景暫停時，逾時後直接顯示並接續下一段 */
        window.setTimeout(function () {
          if (finished) return;
          if (u.token === tk) showUnit(u);
          fin();
        }, (dur + 1) * 1000);
      };
      var pump = function (g) {
        if (g.busy || g.hold) return;
        for (var i = 0; i < g.items.length; i++) {
          var u = g.items[i];
          if (u.state !== 'hidden' || !u.inView) continue;
          var batch = [u];
          for (var j = i + 1; j < g.items.length && g.items[j].withPrev; j++) {
            if (g.items[j].state === 'hidden' && g.items[j].inView) batch.push(g.items[j]);
          }
          g.busy = true;
          var left = batch.length;
          var done = function () {
            left--;
            if (left === 0) { g.busy = false; pump(g); }
          };
          batch.forEach(function (b) { playUnit(b, done); });
          return;
        }
      };

      /* 進入判定：頂端越過視窗 92% 線；重設判定：整塊完全離開視窗（上下皆同） */
      /* 同一批回報先更新全部單位的進入狀態，再對受影響的群組各排一次：
         逐筆排會讓同批中先回報的單位搶先播放，打亂 data-seq 順序、也會讓同播單位錯過主單位 */
      var ioEnter = new IntersectionObserver(function (entries) {
        var touched = [];
        entries.forEach(function (en) {
          var u = en.target.__unit;
          if (!u) return;
          var was = u.inView;
          u.inView = en.isIntersecting;
          if (u.inView && !was && touched.indexOf(u.g) === -1) touched.push(u.g);
        });
        touched.forEach(pump);
      }, { rootMargin: '0px 0px -8% 0px', threshold: 0 });
      var ioOut = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          var u = en.target.__unit;
          if (!u || en.isIntersecting || u.state === 'hidden') return;
          u.inView = false;
          hideUnit(u);
        });
      }, { threshold: 0 });

      units.forEach(hideUnit);

      var findGroup = function (root) {
        for (var i = 0; i < groups.length; i++) { if (groups[i].root === root) return groups[i]; }
        return null;
      };
      window.__hssSeq = {
        group: findGroup,
        /* 關卡切換：捲動定位期間暫停該關的動畫，定位完成後才依序播放 */
        hold: function (root, on) {
          var g = findGroup(root);
          if (!g) return;
          g.hold = !!on;
          if (!on) pump(g);
        },
        /* 內容搬進彈窗後重新依序播放（彈窗內不靠頁面捲動觸發） */
        replay: function (root) {
          var g = findGroup(root);
          if (!g) return;
          g.items.forEach(function (u) {
            hideUnit(u);
            var r = u.el.getBoundingClientRect();
            u.inView = r.bottom > 0 && r.top < window.innerHeight * 0.92;
          });
          g.busy = false;
          pump(g);
        }
      };

      /* 進場動畫等網頁字型就緒再開始（最多等 800ms），避免字型替換與位移動畫疊加造成版面跳動 */
      var entranceStarted = false;
      var startEntrance = function () {
        if (entranceStarted) return;
        entranceStarted = true;
        try {
          if (heroTl) heroTl.play();
          units.forEach(function (u) { ioEnter.observe(u.el); ioOut.observe(u.el); });
          window.ScrollTrigger.refresh();
        } catch (err) {
          revealAll();
        }
      };
      if (doc.fonts && doc.fonts.ready) {
        doc.fonts.ready.then(startEntrance, startEntrance);
        window.setTimeout(startEntrance, 800);
      } else {
        startEntrance();
      }

      /* 照片：由灰階潛影沖成原色 */
      $all('[data-develop]').forEach(function (fig) {
        var img = $('img', fig);
        if (!img) return;
        gsap.fromTo(img,
          { filter: 'grayscale(1) contrast(0.85) brightness(1.18)', clipPath: 'inset(0 100% 0 0)' },
          {
            filter: 'grayscale(0) contrast(1) brightness(1)', clipPath: 'inset(0 0% 0 0)', duration: 1.6, ease: 'power2.out',
            scrollTrigger: { trigger: fig, start: 'top 88%', once: true },
            onComplete: function () { img.style.filter = ''; img.style.clipPath = ''; }
          });
      });

      /* 內頁 10：影片縮圖卡依序由下浮入（只用 opacity 與 transform，不影響版面） */
      var vcards = $all('.page-supply .vthumb');
      if (vcards.length) {
        gsap.set(vcards, { opacity: 0, y: 36, scale: 0.96 });
        window.ScrollTrigger.batch(vcards, {
          start: 'top 92%', once: true,
          onEnter: function (batch) {
            gsap.to(batch, { opacity: 1, y: 0, scale: 1, duration: 0.9, ease: 'power3.out', stagger: 0.09, overwrite: true, clearProps: 'transform' });
          }
        });
      }

      /* 內頁 11：年代大字隨捲動小幅橫移 */
      $all('[data-drift]').forEach(function (el) {
        gsap.fromTo(el, { x: -40 }, { x: 40, ease: 'none',
          scrollTrigger: { trigger: el.closest('.decade'), start: 'top bottom', end: 'bottom top', scrub: 0.6 } });
      });

      /* 大事記：時間軸隨捲動描繪 */
      var rail = $('[data-rail]');
      if (rail) {
        gsap.fromTo(rail, { scaleY: 0 }, {
          scaleY: 1, ease: 'none',
          scrollTrigger: { trigger: '.timeline-wrap', start: 'top 70%', end: 'bottom 70%', scrub: 0.4 }
        });
      }
    } catch (err) {
      /* 動畫初始化失敗：內容全部直接顯示 */
      animate = false;
      revealAll();
      window.__hssSeq = { hold: function () {}, replay: function () {}, group: function () { return null; } };
    }
  }

  /* ---------- 內頁 11、12：固定跳轉列的捲動位置標示 ---------- */
  var spy = $('[data-spy]');
  if (spy) {
    var spyLinks = $all('a', spy);
    var spyPairs = spyLinks.map(function (a) {
      return { a: a, t: doc.getElementById(a.getAttribute('href').slice(1)) };
    }).filter(function (x) { return x.t; });
    var spyTick = false;
    var spyUpdate = function () {
      spyTick = false;
      var line = spy.getBoundingClientRect().bottom + 190; /* 含錨點 scroll-margin，跳轉後目標區塊即判定為目前位置 */
      var cur = null;
      spyPairs.forEach(function (x) { if (x.t.getBoundingClientRect().top <= line) cur = x; });
      spyPairs.forEach(function (x) {
        if (x === cur) x.a.setAttribute('aria-current', 'true'); else x.a.removeAttribute('aria-current');
      });
      if (cur) {
        var ul = cur.a.parentNode.parentNode;
        var want = cur.a.offsetLeft - (ul.clientWidth - cur.a.offsetWidth) / 2;
        if (ul.scrollWidth > ul.clientWidth) ul.scrollLeft = want;
      }
    };
    window.addEventListener('scroll', function () {
      if (!spyTick) { spyTick = true; window.requestAnimationFrame(spyUpdate); }
    }, { passive: true });
    window.addEventListener('resize', spyUpdate);
    spyUpdate();
  }

  /* ---------- 內頁 3–9：關卡頁籤與選項 ---------- */
  var game = $('[data-game]');
  if (game) {
    var tabs = $all('[data-tab]', game);
    var stagesWrap = $('.stages', game);
    var stages = $all('[data-stage]', game);
    var seenCount = $('[data-seen-count]', game);
    /* 只收 1～6 並去重（初始資料與每次合併都用同一套） */
    function mergeSeen(list, raw) {
      (raw || '').split(',').forEach(function (k) { if (/^[1-6]$/.test(k) && list.indexOf(k) === -1) list.push(k); });
      return list;
    }
    var seen = mergeSeen([], store.get('hss-seen'));
    /* 補給站按鈕與其外框一起隱藏／顯示（不依賴 :has，舊瀏覽器也不留空白） */
    function setGate(on) {
      $all('[data-gate-supply]', game).forEach(function (a) {
        a.hidden = !on;
        var box = a.closest('.stage-actions');
        if (box) box.hidden = !on;
      });
    }
    var current = 0;

    function markSeen(n) {
      /* 先併入儲存中的最新進度（多分頁同時開啟時不互相覆蓋），只收 1～6 */
      mergeSeen(seen, store.get('hss-seen'));
      if (seen.indexOf(String(n)) === -1) { seen.push(String(n)); }
      store.set('hss-seen', seen.join(','));
      tabs.forEach(function (t) { t.classList.toggle('is-seen', seen.indexOf(t.getAttribute('data-tab')) !== -1); });
      if (seenCount) seenCount.textContent = String(Math.min(6, seen.length));
      /* 探索滿 6 關才顯示「前往超能力補給站」，顯示後維持 */
      var allSeen = seen.length >= 6;
      setGate(allSeen);
    }

    /* 另一分頁更新了進度時，這一頁也同步（顯示解鎖狀態） */
    window.addEventListener('storage', function (ev) {
      if (ev.key !== 'hss-seen') return;
      mergeSeen(seen, ev.newValue);
      tabs.forEach(function (t) { t.classList.toggle('is-seen', seen.indexOf(t.getAttribute('data-tab')) !== -1); });
      if (seenCount) seenCount.textContent = String(Math.min(6, seen.length));
      setGate(seen.length >= 6);
    });

    function activate(n, opts) {
      opts = opts || {};
      closeStageDialog();
      n = Math.max(1, Math.min(stages.length, n));
      tabs.forEach(function (t) {
        var on = Number(t.getAttribute('data-tab')) === n;
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
      });
      stages.forEach(function (s) { s.classList.toggle('is-active', Number(s.getAttribute('data-stage')) === n); });
      stagesWrap.classList.add('is-ready');
      var panel = stages[n - 1];
      current = n;
      markSeen(n);
      /* 11/28 校稿 p14：切換關卡後捲到該關頂端（關卡列完整露出在導覽列下方），定位完成後才播放該關區塊動畫。
         先重算捲動觸發再捲動：重算會還原捲動位置，放在捲動之後會把平滑捲動打斷，停在原本的底部位置。 */
      if (animate && window.ScrollTrigger) window.ScrollTrigger.refresh();
      var seq = window.__hssSeq;
      var myScroll = ++scrollToken; /* 只有最新一次切關的捲動回呼能解除暫停 */
      /* 其他關卡已隱藏，不應殘留暫停（快速 A→B→A 時，B 的舊回呼已失效，這裡統一解除） */
      if (seq) stages.forEach(function (s) { if (s !== panel) seq.hold(s, false); });
      if (opts.scroll) {
        if (seq) seq.hold(panel, true);
        var headH = header && !header.classList.contains('is-hidden') ? header.offsetHeight : 0;
        var target = Math.max(0, Math.round(game.getBoundingClientRect().top + window.scrollY - headH));
        window.scrollTo({ top: target, behavior: reduce ? 'auto' : 'smooth' });
        afterScroll(target, function () { if (myScroll === scrollToken && seq) seq.hold(panel, false); });
      } else if (seq) {
        seq.hold(panel, false);
      }
    }
    var scrollToken = 0;

    /* 等捲動定位完成：到達目標、連續數格畫面不再移動（已到頁底等無法再捲）或逾時，三者其一即視為完成 */
    function afterScroll(target, cb) {
      var t0 = Date.now(), last = -1, still = 0, called = false;
      var finish = function () { if (!called) { called = true; cb(); } };
      var tick = function () {
        var y = window.scrollY;
        if (Math.abs(y - target) < 2 || Date.now() - t0 > 2000) { finish(); return; }
        if (y === last) { still++; if (still > 10) { finish(); return; } } else { still = 0; last = y; }
        window.requestAnimationFrame(tick);
      };
      window.requestAnimationFrame(tick);
      window.setTimeout(finish, 2600); /* 背景分頁 rAF 暫停時的保險 */
    }

    function fromHash() {
      var m = /^#stage-(\d)$/.exec(window.location.hash);
      return m ? Number(m[1]) : 0;
    }

    function go(n, focusTab) {
      if (window.location.hash !== '#stage-' + n) history.pushState(null, '', '#stage-' + n);
      activate(n, { scroll: true });
      if (focusTab) tabs[n - 1].focus({ preventScroll: true });
    }

    tabs.forEach(function (t, i) {
      t.addEventListener('click', function (ev) { ev.preventDefault(); go(i + 1, false); });
      t.addEventListener('keydown', function (ev) {
        var k = ev.key, to = null;
        if (k === 'ArrowRight') to = i + 1 < tabs.length ? i + 2 : 1;
        else if (k === 'ArrowLeft') to = i > 0 ? i : tabs.length;
        else if (k === 'Home') to = 1;
        else if (k === 'End') to = tabs.length;
        if (to) { ev.preventDefault(); go(to, true); }
      });
    });

    $all('[data-goto]', game).forEach(function (a) {
      a.addEventListener('click', function (ev) {
        ev.preventDefault();
        var d = a.closest('details');
        if (d) d.open = false;
        go(Number(a.getAttribute('data-goto')), true);
      });
    });

    /* 7-2 地圖、8-2 拼圖：選項回應以原生 dialog 彈窗顯示。
       內容不複製：開窗時把該 .resp 搬進 dialog（原位留佔位節點），關窗搬回；無 JS／列印時內容永遠在原位 */
    var openDlg = null;
    function closeStageDialog() {
      var d = openDlg;
      if (!d) return;
      if (d.open) d.close();
      if (d.__restore) d.__restore(); /* 同步還原：close 事件是非同步的，列印／切關不能等它 */
    }
    window.addEventListener('beforeprint', closeStageDialog);
    function showInDialog(btn, resp) {
      if (typeof HTMLDialogElement === 'undefined') { resp.hidden = false; return; }
      var dlg = document.createElement('dialog');
      dlg.className = 'stage-dialog';
      var tid = 'sd-t-' + resp.id;
      dlg.setAttribute('aria-labelledby', tid);
      dlg.innerHTML = '<div class="sd-head"><h3 class="sd-title" id="' + tid + '"></h3>' +
        '<button type="button" class="sd-close">關閉</button></div><div class="sd-body"></div>';
      $('.sd-title', dlg).textContent = $('.opt-text', btn).textContent;
      var holder = document.createComment('resp-holder');
      resp.parentNode.insertBefore(holder, resp);
      $('.sd-body', dlg).appendChild(resp);
      resp.hidden = false;
      document.body.appendChild(dlg);
      $('.sd-close', dlg).addEventListener('click', function () { dlg.close(); });
      var restored = false;
      var restore = function () {
        if (restored) return;
        restored = true;
        holder.parentNode.insertBefore(resp, holder);
        holder.parentNode.removeChild(holder);
        resp.hidden = true;
        btn.setAttribute('aria-pressed', 'false');
        if (dlg.parentNode) dlg.parentNode.removeChild(dlg);
        if (openDlg === dlg) openDlg = null;
        if (document.contains(btn) && btn.offsetParent !== null) btn.focus();
      };
      dlg.__restore = restore;
      dlg.addEventListener('close', restore);
      openDlg = dlg;
      dlg.showModal();
    }

    stages.forEach(function (stage) {
      var opts = $all('[data-opt]', stage);
      var resps = $all('[data-resp]', stage);
      var hint = $('[data-hint]', stage);
      var uiKind = stage.getAttribute('data-ui') || '';
      var canDlg = typeof HTMLDialogElement !== 'undefined' && typeof HTMLDialogElement.prototype.showModal === 'function';
      var respBox = $('.resp-box', stage);
      opts.forEach(function (btn) {
        btn.addEventListener('click', function () {
          var k = btn.getAttribute('data-opt');
          /* 12/1 校方手機版：≤720px 時 關卡1、5 回應在選項正下方展開、關卡6 改彈窗；電腦版維持原做法 */
          var mob = window.matchMedia('(max-width: 720px)').matches;
          var dlgMode = canDlg && (/^map$/.test(uiKind) || (!mob && uiKind === 'puzzle') || (mob && uiKind === 'compass'));  /* 12/4 客戶：關卡3 直式／橫式都比照網頁版倒影對話框（取代 12/1 手機彈窗）；關卡6 手機維持彈窗 */
          var inlineMob = mob && /^(door|puzzle)$/.test(uiKind);
          if (inlineMob) {
            var tgt = resps.filter(function (r) { return r.getAttribute('data-resp') === k; })[0];
            if (tgt) { if (tgt.parentNode !== btn.parentNode) btn.parentNode.appendChild(tgt); tgt.setAttribute('role', 'status'); }
          } else if (respBox && /^(door|puzzle|compass)$/.test(uiKind)) {
            resps.forEach(function (r) { if (r.parentNode !== respBox && !r.closest('dialog')) respBox.appendChild(r); });
          }
          if (dlgMode) {
            var rr = resps.filter(function (r) { return r.getAttribute('data-resp') === k; })[0];
            if (rr) { opts.forEach(function (b) { b.setAttribute('aria-pressed', String(b === btn)); }); showInDialog(btn, rr); }
            return;
          }
          opts.forEach(function (b) { b.setAttribute('aria-pressed', String(b === btn)); });
          resps.forEach(function (r) {
            var on = r.getAttribute('data-resp') === k;
            r.hidden = !on;
            if (on && animate) {
              window.gsap.fromTo(r, { opacity: 0, y: 12, filter: 'grayscale(1)' }, { opacity: 1, y: 0, filter: 'grayscale(0)', duration: 0.5, ease: 'power2.out',
                onComplete: function () { r.style.filter = ''; } });
            }
          });
          if (hint) hint.hidden = true;
          if (/^(card|bubble)$/.test(stage.getAttribute('data-ui') || '')) { /* 回應在選項下方展開，另把文字送進原本的朗讀區 */
            var live = $('.resp-box', stage), cur = resps.filter(function (r) { return r.getAttribute('data-resp') === k; })[0];
            if (live && cur) live.textContent = cur.textContent;
          }
        });
      });
    });

    window.addEventListener('popstate', function () {
      var hadDialog = !!openDlg;
      activate(fromHash() || 1, { scroll: false });
      var lost = !document.activeElement || document.activeElement === document.body;
      if (hadDialog || lost) {
        var focusTab = function () { var tb = tabs.filter(function (t) { return t.getAttribute('aria-selected') === 'true'; })[0]; if (tb) tb.focus({ preventScroll: true }); };
        focusTab(); window.setTimeout(focusTab, 0); window.setTimeout(focusTab, 120); /* 原生關窗的焦點歸還是延後執行，補打幾次確保落在新頁籤 */
      }
    });
    var initial = fromHash();
    activate(initial || 1, { scroll: false });
    if (initial) {
      window.requestAnimationFrame(function () {
        window.scrollTo({ top: game.getBoundingClientRect().top + window.scrollY, behavior: 'auto' });
      });
    }
  }

  /* ---------- 影音：點擊後才載入播放器 ---------- */
  /* 11/28 校稿 p20／p21：雲端硬碟播放器在小格內無法置中，改在置中的大視窗播放；關窗即移除播放器 */
  function playInDialog(btn, src) {
    var vd = doc.createElement('dialog');
    vd.className = 'stage-dialog video-dialog';
    vd.setAttribute('aria-label', btn.getAttribute('data-title') || '影片');
    vd.innerHTML = '<div class="sd-head"><h3 class="sd-title"></h3><button type="button" class="sd-close">關閉</button></div>' +
      '<div class="sd-body"><div class="v-frame"></div></div>';
    $('.sd-title', vd).textContent = btn.getAttribute('data-title') || '';
    var f = doc.createElement('iframe');
    f.src = src;
    f.title = btn.getAttribute('data-title') || '影片';
    f.setAttribute('allow', 'autoplay; encrypted-media; picture-in-picture; fullscreen');
    f.setAttribute('allowfullscreen', '');
    f.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
    $('.v-frame', vd).appendChild(f);
    doc.body.appendChild(vd);
    $('.sd-close', vd).addEventListener('click', function () { vd.close(); });
    vd.addEventListener('click', function (ev) { if (ev.target === vd) vd.close(); });
    /* 開窗時鎖住背景捲動，關窗時還原原本的捲動位置 */
    var keepY = window.scrollY;
    var prevOverflow = root.style.overflow;
    root.style.overflow = 'hidden';
    vd.addEventListener('close', function () {
      if (vd.parentNode) vd.parentNode.removeChild(vd);
      root.style.overflow = prevOverflow;
      try { window.scrollTo({ top: keepY, left: 0, behavior: 'instant' }); } catch (err) { window.scrollTo(0, keepY); } /* 舊瀏覽器不認得 instant 時退回一般寫法 */
      if (doc.contains(btn)) btn.focus({ preventScroll: true });
    });
    vd.showModal();
  }
  $all('[data-embed]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var src = btn.getAttribute('data-embed');
      if (!/^https:\/\/(www\.youtube\.com\/embed|drive\.google\.com)\//.test(src)) return;
      if (src.indexOf('www.youtube.com/embed/') !== -1) src += (src.indexOf('?') === -1 ? '?' : '&') + 'autoplay=1&rel=0';
      if (btn.hasAttribute('data-modal') && typeof HTMLDialogElement === 'function' && typeof HTMLDialogElement.prototype.showModal === 'function') {
        playInDialog(btn, src);
        return;
      }
      var box = doc.createElement('div');
      box.className = 'v-frame';
      var f = doc.createElement('iframe');
      f.src = src;
      f.title = btn.getAttribute('data-title') || '影片';
      f.setAttribute('allow', 'autoplay; encrypted-media; picture-in-picture; fullscreen');
      f.setAttribute('allowfullscreen', '');
      f.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
      box.appendChild(f);
      btn.replaceWith(box);
      f.focus();
    });
  });

  /* ---------- 照片燈箱 ---------- */
  var dlg = $('[data-lightbox-dialog]');
  if (dlg && typeof dlg.showModal === 'function') {
    var lbImg = $('[data-lb-img]', dlg);
    var lbCap = $('[data-lb-cap]', dlg);
    var group = [], idx = 0, opener = null;

    function show(i) {
      idx = (i + group.length) % group.length;
      var a = group[idx];
      var img = $('img', a);
      lbImg.src = a.getAttribute('href');
      lbImg.alt = img ? img.alt : '';
      lbCap.textContent = a.getAttribute('data-caption') || '';
      $('[data-lb-prev]', dlg).hidden = group.length < 2;
      $('[data-lb-next]', dlg).hidden = group.length < 2;
    }
    var lbGroups = {}; /* 載入時固定各群組照片順序：之後區塊被搬進彈窗也不會打亂前後張 */
    $all('[data-lightbox]').forEach(function (a) {
      var nm = a.getAttribute('data-lightbox');
      (lbGroups[nm] = lbGroups[nm] || []).push(a);
    });
    $all('[data-lightbox]').forEach(function (a) {
      a.addEventListener('click', function (ev) {
        ev.preventDefault();
        var name = a.getAttribute('data-lightbox');
        group = lbGroups[name];
        opener = a;
        show(group.indexOf(a));
        dlg.showModal();
      });
    });
    $('[data-lb-close]', dlg).addEventListener('click', function () { dlg.close(); });
    $('[data-lb-prev]', dlg).addEventListener('click', function () { show(idx - 1); });
    $('[data-lb-next]', dlg).addEventListener('click', function () { show(idx + 1); });
    dlg.addEventListener('click', function (ev) { if (ev.target === dlg) dlg.close(); });
    dlg.addEventListener('keydown', function (ev) {
      if (ev.key === 'ArrowLeft' && group.length > 1) show(idx - 1);
      if (ev.key === 'ArrowRight' && group.length > 1) show(idx + 1);
    });
    dlg.addEventListener('close', function () {
      lbImg.removeAttribute('src');
      if (opener && !window.__hssBulkClose) opener.focus(); /* 整批關閉時焦點由角色彈窗還原統一處理 */
    });
  }

  /* ---------- 內頁2 四扇門：點門以彈窗顯示角色卡 ----------
     11/30 校稿 p8：視窗只放超能力名稱大字、角色圖與特徵表（內容取自頁面上的 <template>，不搬動下方介紹區）；
     「更多介紹」關閉視窗並平滑捲到下方該角色的介紹區塊。無 JS 或不支援 dialog 時，門維持錨點連結直接跳到介紹。 */
  var pdoors = $all('[data-power-door]');
  if (pdoors.length && typeof HTMLDialogElement === 'function' && typeof HTMLDialogElement.prototype.showModal === 'function') {
    pdoors.forEach(function (a) {
      a.addEventListener('click', function (ev) {
        var key = a.getAttribute('data-power-door');
        var sec = doc.getElementById(key);
        var tpl = doc.getElementById('pc-' + key);
        if (!sec || !tpl || !tpl.content) return; /* 缺內容時照錨點跳轉 */
        /* 12/4 客戶：直式手機也保留角色彈窗（名稱＋圖＋屬性），按「更多介紹」再跳到下方說明（取代 11/30 手機直接跳轉） */
        ev.preventDefault();
        var prev = $('dialog.power-dialog');
        if (prev && prev.parentNode) prev.parentNode.removeChild(prev);
        var dlg2 = doc.createElement('dialog');
        dlg2.className = 'stage-dialog power-dialog';
        var tid = 'pd-t-' + key;
        dlg2.setAttribute('aria-labelledby', tid);
        dlg2.innerHTML = '<div class="sd-head"><h3 class="sd-title pc-name" id="' + tid + '"></h3>' +
          '<div class="sd-acts"><button type="button" class="sd-more">更多介紹</button>' +
          '<button type="button" class="sd-close">關閉</button></div></div><div class="sd-body"></div>';
        $('.sd-title', dlg2).textContent = a.getAttribute('data-name') || a.getAttribute('data-title') || '';
        $('.sd-body', dlg2).appendChild(tpl.content.cloneNode(true));
        var more = false;
        $('.sd-more', dlg2).addEventListener('click', function () { more = true; dlg2.close(); });
        $('.sd-close', dlg2).addEventListener('click', function () { dlg2.close(); });
        dlg2.addEventListener('close', function () {
          if (dlg2.parentNode) dlg2.parentNode.removeChild(dlg2);
          if (!more) {
            if (a.offsetParent !== null) a.focus({ preventScroll: true });
            return;
          }
          /* 關窗的焦點歸還由瀏覽器先處理，下一輪再捲動，避免被拉回門的位置；捲完焦點交給該段標題（不改網址，不觸發 popstate） */
          window.setTimeout(function () {
            var h = $('h2', sec) || sec;
            if (!h.hasAttribute('tabindex')) h.setAttribute('tabindex', '-1');
            sec.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
            h.focus({ preventScroll: true });
          }, 0);
        });
        doc.body.appendChild(dlg2);
        dlg2.showModal();
      });
    });
    var closePowerLayers = function () {
      window.__hssBulkClose = true;
      var lb = doc.querySelector('[data-lightbox-dialog][open]'); if (lb) lb.close();
      var d = doc.querySelector('dialog.power-dialog[open]'); if (d) d.close();
      window.setTimeout(function () { window.__hssBulkClose = false; }, 100);
    };
    window.addEventListener('popstate', closePowerLayers);
    window.addEventListener('beforeprint', closePowerLayers);
  }

  /* ---------- 內頁3 字卡：兩張疊放，右下翻頁鈕（或點字卡）翻到第二張、可再翻回 ----------
     11/30 校稿 p11：翻頁動畫只作用在字卡內層（外層是進場動畫單位，兩者的 transform 不互相覆蓋）；
     看不到的那一面設 inert，鍵盤與朗讀只會到目前這一張；減少動態時改淡入（CSS）。無 JS 時兩張並排。 */
  $all('[data-flip]').forEach(function (st) {
    var faces = $all('.verse-card', st);
    var fbtn = $('[data-flip-btn]', st);
    var status = $('[data-flip-status]', st);
    if (faces.length !== 2 || !fbtn) return;
    var face = 1;
    var setFace = function (n, announce) {
      face = n;
      st.setAttribute('data-face', String(n));
      faces.forEach(function (f, i) {
        var off = i + 1 !== n;
        f.inert = off;
        if (off) f.setAttribute('aria-hidden', 'true'); else f.removeAttribute('aria-hidden');
      });
      fbtn.setAttribute('aria-label', n === 1 ? '翻到第二張字卡' : '翻回第一張字卡');
      if (status && announce) status.textContent = n === 1 ? '第一張字卡' : '第二張字卡';
    };
    st.classList.add('is-flip');
    fbtn.hidden = false;
    setFace(1, false);
    fbtn.addEventListener('click', function () { setFace(face === 1 ? 2 : 1, true); });
    /* 手機或滑鼠點字卡任一處也可翻頁；正在選取文字時不翻 */
    $('.verse-faces', st).addEventListener('click', function () {
      var sel = window.getSelection ? String(window.getSelection()) : '';
      if (sel) return;
      setFace(face === 1 ? 2 : 1, true);
    });
    window.addEventListener('beforeprint', function () { st.classList.remove('is-flip'); faces.forEach(function (f) { f.inert = false; f.removeAttribute('aria-hidden'); }); });
    window.addEventListener('afterprint', function () { st.classList.add('is-flip'); setFace(face, false); });
  });

  /* ---------- 首頁展場照片輪播 ----------
     12/8 客戶：電腦版一排四張（靠左對齊、一次移一張，到最後一組再按下一張回第一張）；手機一張置中。
     點照片開全站照片燈箱看大圖；燈箱開著時自動輪播停住，關閉後依原本暫停狀態恢復。 */
  var car = $('[data-carousel]');
  if (car) {
    var track = $('[data-track]', car);
    var slides = $all('[data-slide]', car);
    var count = $('[data-count]', car);
    var pauseBtn = $('[data-pause]', car);
    var lbDlg = $('[data-lightbox-dialog]');
    var mqOne = window.matchMedia('(max-width: 720px)');
    var pos = 0, timer = null, paused = reduce;

    function edge(s) { return s.offsetLeft - slides[0].offsetLeft; }
    function perView() {
      if (mqOne.matches || slides.length < 2) return 1;
      var step = edge(slides[1]);
      var view = track.clientWidth - (parseFloat(getComputedStyle(track).paddingLeft) || 0) * 2;
      return Math.max(1, Math.min(slides.length, Math.round((view + step - slides[0].offsetWidth) / step)));
    }
    function lastPos() { return Math.max(0, slides.length - perView()); }
    function showCount() {
      if (!count) return;
      var n = perView();
      count.textContent = (n > 1 ? (pos + 1) + '–' + Math.min(slides.length, pos + n) : (pos + 1)) + ' / ' + slides.length;
    }
    function goSlide(i, smooth) {
      var last = lastPos();
      pos = i > last ? 0 : (i < 0 ? last : i);
      var s = slides[pos];
      var left = mqOne.matches ? s.offsetLeft - (track.clientWidth - s.clientWidth) / 2 : edge(s);
      track.scrollTo({ left: left, behavior: smooth && !reduce ? 'smooth' : 'auto' });
      showCount();
    }
    /* 自動輪播條件集中判斷：使用者沒按暫停、燈箱沒開、滑鼠不在輪播上、鍵盤焦點不在輪播內（滑鼠點按鈕留下的焦點不算，避免按 PLAY 後移開仍不播） */
    function kbFocusInside() {
      try { return !!car.querySelector(':focus-visible'); } catch (err) { return car.contains(doc.activeElement); }
    }
    function canAuto() {
      return !paused && slides.length > perView() && !(lbDlg && lbDlg.open) && !car.matches(':hover') && !kbFocusInside();
    }
    function play() {
      clearInterval(timer);
      timer = null;
      if (!paused && slides.length > perView()) timer = setInterval(function () { if (canAuto()) goSlide(pos + 1, true); }, 5000);
    }
    $('[data-prev]', car).addEventListener('click', function () { goSlide(pos - 1, true); play(); });
    $('[data-next]', car).addEventListener('click', function () { goSlide(pos + 1, true); play(); });
    if (pauseBtn) {
      pauseBtn.textContent = paused ? 'PLAY' : 'PAUSE';
      pauseBtn.setAttribute('aria-label', paused ? '開始自動播放' : '暫停自動播放');
      pauseBtn.addEventListener('click', function () {
        paused = !paused;
        pauseBtn.textContent = paused ? 'PLAY' : 'PAUSE';
        pauseBtn.setAttribute('aria-label', paused ? '開始自動播放' : '暫停自動播放');
        play();
      });
    }
    var scrollT = null;
    track.addEventListener('scroll', function () {
      clearTimeout(scrollT);
      scrollT = setTimeout(function () {
        var best = 0, bd = Infinity;
        if (mqOne.matches) {
          var c = track.scrollLeft + track.clientWidth / 2;
          slides.forEach(function (s, i) { var d = Math.abs(s.offsetLeft + s.clientWidth / 2 - c); if (d < bd) { bd = d; best = i; } });
        } else {
          slides.forEach(function (s, i) { var d = Math.abs(edge(s) - track.scrollLeft); if (d < bd) { bd = d; best = i; } });
          best = Math.min(best, lastPos());
        }
        pos = best;
        showCount();
      }, 120);
    }, { passive: true });
    car.addEventListener('mouseenter', function () { clearInterval(timer); });
    car.addEventListener('mouseleave', play);
    car.addEventListener('focusin', function () { clearInterval(timer); });
    car.addEventListener('focusout', function (ev) { if (!car.contains(ev.relatedTarget)) play(); });
    $all('.slide-link', car).forEach(function (a) { a.addEventListener('click', function () { clearInterval(timer); timer = null; }); });
    if (lbDlg) lbDlg.addEventListener('close', function () { play(); });
    var rzT = null;
    window.addEventListener('resize', function () {
      clearTimeout(rzT);
      rzT = setTimeout(function () {
        var fi = -1; /* 鍵盤焦點在某張照片上時以那張定位，避免縮放後焦點留在看不到的照片 */
        slides.forEach(function (sl, i) { if (sl.contains(doc.activeElement)) fi = i; });
        goSlide(Math.min(fi >= 0 ? fi : pos, lastPos()), false);
        play();
      }, 150);
    });
    goSlide(0, false);
    play();
  }

  /* 全部功能綁定完成；boot.js 據此判斷是否保留 .js（未執行到這裡則內容全部展開） */
  root.classList.add('js-ready');
})();
