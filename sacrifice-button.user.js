// ==UserScript==
// @name         方舟 生贄合成ボタンを右下へ
// @namespace    local.arkhomu.button
// @version      1.1
// @description  生贄合成で順番に押すボタンを、いつも同じ右下に表示する（見た目の位置だけ。自動で押さない・通信しない）
// @updateURL    https://raw.githubusercontent.com/karehazenzen-coder/tomoshibi/arkhomu-button/sacrifice-button.user.js
// @downloadURL  https://raw.githubusercontent.com/karehazenzen-coder/tomoshibi/arkhomu-button/sacrifice-button.user.js
// @match        https://arkhomu.com/*
// @run-at       document-end
// @inject-into  content
// @grant        none
// @noframes
// ==/UserScript==
(function () {
  'use strict';
  // ===== 好みで変えてよい数字 =====
  var RIGHT = 12;    // 右端からの距離
  var BOTTOM = 20;   // 下端からの距離
  var WIDTH = 180;   // ボタンの横幅
  var HEIGHT = 64;   // ボタンの高さ
  // ================================
  var KEY = 'btnmover-sacrifice';
  var on = true;
  try { on = localStorage.getItem(KEY) !== 'off'; } catch (e) {}
  var cur = null, saved = '', loosened = [], dx = 0, dy = 0, pill = null, timer = 0, zoneOn = false;

  function shown(el) { return !!el && el.isConnected && el.getClientRects().length > 0; }
  function usable(el) { return shown(el) && !el.disabled; }
  function all(sel) { return Array.prototype.filter.call(document.querySelectorAll(sel), shown); }

  // 部品の名前が変わっていた時の予備：画面の文字で探す
  function txt(el) { return (el.textContent || '').replace(/\s+/g, ''); }
  function byText() {
    var dl = all('[role="dialog"],[role="alertdialog"]');
    if (dl.length) {
      var d = dl[dl.length - 1], t = txt(d), want = /生贄合成の確認/.test(t) ? '生贄合成する' : /生贄合成が完了しました/.test(t) ? 'OK' : '';
      if (!want) return { active: false };
      var hit = Array.prototype.filter.call(d.querySelectorAll('button'), function (b) { return usable(b) && txt(b) === want; })[0];
      return { active: true, el: hit || null };
    }
    var bs = all('button'), pats = [/^Lv\d+以上をまとめて選ぶ$/, /^次へ：確認$/, /^生贄合成する$/], any = false;
    for (var i = 0; i < pats.length; i++) for (var j = 0; j < bs.length; j++) if (pats[i].test(txt(bs[j]))) { any = true; if (!bs[j].disabled) return { active: true, el: bs[j] }; }
    return { active: any, el: null };
  }

  // いま押すべきボタンを1つ決める。active=true の間は右下の空振りを止める
  function pick() {
    var dialogs = all('.fx-dialog');
    if (dialogs.length) {
      var box = all('.fx-dialog .fx-sac__confirm')[0];
      if (!box) return byText();
      var ok = box.querySelector('.fx-sac__confirm-actions .fx-button--primary'); // 最後の確認
      if (!ok && box.querySelector('.fx-sac__result-gen')) ok = box.querySelector('.fx-button--primary'); // 完了のOK
      if (!ok) return { active: false };                        // 失敗の知らせは動かさない
      return { active: true, el: usable(ok) ? ok : null };
    }
    var root = all('.fx-sac')[0];
    if (!root) return byText();
    var steps = root.querySelectorAll('.fx-sac__steps button');
    var step = -1;
    for (var i = 0; i < steps.length; i++) if (steps[i].getAttribute('aria-pressed') === 'true') step = i;
    if (step < 1) return { active: false };                     // 「世代を上げる個体」を選ぶ画面では何もしない
    var names = step === 1 ? ['.fx-sac__batch-button', '.fx-sac__next'] : ['.fx-sac__execute'];
    for (var n = 0; n < names.length; n++) {
      var b = root.querySelector(names[n]);
      if (usable(b)) return { active: true, el: b };
    }
    return { active: true, el: null };
  }

  function spot() {
    var w = Math.min(WIDTH, innerWidth - RIGHT * 2);
    return { x: innerWidth - RIGHT - w, y: innerHeight - BOTTOM - HEIGHT, w: w, h: HEIGHT };
  }
  function set(el, k, v) { el.style.setProperty(k, v, 'important'); }

  function release() {
    if (cur) cur.style.cssText = saved;
    loosened.forEach(function (a) { a[0].style.cssText = a[1]; });
    cur = null; loosened = []; dx = dy = 0;
  }

  function place() {
    var s = spot();
    set(cur, 'left', (s.x + dx) + 'px'); set(cur, 'top', (s.y + dy) + 'px');
    set(cur, 'width', s.w + 'px'); set(cur, 'height', s.h + 'px');
    var r = cur.getBoundingClientRect(), ex = s.x - r.left, ey = s.y - r.top;
    if (Math.abs(ex) > 0.5 || Math.abs(ey) > 0.5) {
      dx += ex; dy += ey;
      set(cur, 'left', (s.x + dx) + 'px'); set(cur, 'top', (s.y + dy) + 'px');
    }
  }
  function onTop() {
    var s = spot(), e = document.elementFromPoint(s.x + s.w / 2, s.y + s.h / 2);
    return !!e && (e === cur || cur.contains(e));
  }
  function take(el) {
    release();
    cur = el; saved = el.style.cssText;
    set(el, 'position', 'fixed'); set(el, 'right', 'auto'); set(el, 'bottom', 'auto');
    set(el, 'margin', '0'); set(el, 'box-sizing', 'border-box'); set(el, 'z-index', '2147483000');
    set(el, 'min-width', '0'); set(el, 'max-width', 'none'); set(el, 'min-height', '0'); set(el, 'max-height', 'none');
    set(el, 'transition', 'none'); set(el, 'animation', 'none'); set(el, 'touch-action', 'manipulation');
    set(el, 'box-shadow', '0 0 0 2px #ffd76a, 0 6px 18px rgba(0,0,0,.6)');
    place();
    // 親の枠で切られたり、ほかの部品の下に隠れたりする時だけ、親の設定をゆるめる
    for (var p = el.parentElement; p && p !== document.body && !onTop(); p = p.parentElement) {
      var c = getComputedStyle(p), old = p.style.cssText, ch = false;
      var scrolls = p.scrollHeight > p.clientHeight + 1 && /auto|scroll/.test(c.overflowY);
      if (!scrolls && (c.overflowX !== 'visible' || c.overflowY !== 'visible')) { set(p, 'overflow', 'visible'); ch = true; }
      if (!scrolls && /paint|content|strict/.test(c.contain)) { set(p, 'contain', 'none'); ch = true; }
      if (c.position === 'static') { set(p, 'position', 'relative'); ch = true; }
      if (!p.classList.contains('fx-dialog')) { set(p, 'z-index', '2147483000'); ch = true; }
      if (ch) loosened.push([p, old]);
      place();
    }
  }

  function makePill() {
    pill = document.createElement('button');
    pill.type = 'button';
    pill.style.cssText = 'position:fixed;z-index:2147483600;height:30px;padding:0 12px;border-radius:15px;border:1px solid #8a7bb5;' +
      'background:#1c1730;color:#e8e0ff;font:12px sans-serif;touch-action:manipulation;margin:0';
    pill.addEventListener('click', function (e) {
      e.preventDefault(); e.stopPropagation();
      on = !on;
      try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch (x) {}
      tick();
    });
    document.body.appendChild(pill);
  }

  function tick() {
    var p = pick();
    zoneOn = on && p.active;
    var el = zoneOn ? p.el : null;
    if (el !== cur || (cur && !cur.isConnected)) { if (el) take(el); else release(); }
    else if (cur) place();
    if (p.active) {
      if (!pill || !pill.isConnected) makePill();
      var s = spot(), txt = on ? '右下ボタン：ON' : '右下ボタン：OFF';
      if (pill.textContent !== txt) pill.textContent = txt;
      pill.style.display = 'block'; pill.style.right = RIGHT + 'px';
      pill.style.top = (s.y - 46) + 'px';
    } else if (pill) pill.style.display = 'none';
  }

  // 連打の空振りが、後ろの一覧や背景に当たらないように止める（スクロールはできる）
  function guard(e) {
    if (!zoneOn || !e.isTrusted) return;
    if (cur && (e.target === cur || cur.contains(e.target))) return;
    if (pill && pill.contains(e.target)) return;
    var t = (e.changedTouches && e.changedTouches[0]) || e, s = spot(), m = 8;
    if (t.clientX < s.x - m || t.clientX > innerWidth || t.clientY < s.y - m || t.clientY > innerHeight) return;
    if (e.type === 'click') e.preventDefault();
    e.stopPropagation();
  }
  ['click', 'dblclick', 'pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend'].forEach(function (n) {
    window.addEventListener(n, guard, { capture: true, passive: false });
  });

  function soon() { if (!timer) timer = requestAnimationFrame(function () { timer = 0; tick(); }); }
  new MutationObserver(soon).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'disabled', 'aria-pressed', 'style', 'hidden'] });
  addEventListener('scroll', soon, { capture: true, passive: true });
  addEventListener('resize', soon);
  setInterval(function () { if (cur || zoneOn) soon(); }, 250);
  tick();

  // 読み込めたことを知らせる（3秒で消える）
  var note = document.createElement('div');
  note.textContent = '右下ボタン：読み込みました';
  note.style.cssText = 'position:fixed;left:50%;top:90px;transform:translateX(-50%);z-index:2147483600;background:#ffd76a;color:#241a05;' +
    'padding:10px 16px;border-radius:10px;font:bold 15px sans-serif;pointer-events:none;white-space:nowrap';
  document.body.appendChild(note);
  setTimeout(function () { note.remove(); }, 3000);
})();
