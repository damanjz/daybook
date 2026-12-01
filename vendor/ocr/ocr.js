/* Offline OCR for file:// pages. Classic script, no workers, no fetch.
   Wraps tesseract.js-core 5.1.1 (Apache-2.0) + eng LSTM traineddata, lazy-loaded on first recognize(). */
(function () {
  'use strict';
  var base = (function () {
    var s = document.currentScript && document.currentScript.src;
    return s ? s.replace(/[^\/]*$/, '') : 'vendor/ocr/';
  })();

  var SIMD_PROBE = new Uint8Array([0,97,115,109,1,0,0,0,1,5,1,96,0,1,123,3,2,1,0,10,10,1,8,0,65,0,253,15,253,98,11]);
  function hasSimd() { try { return WebAssembly.validate(SIMD_PROBE); } catch (e) { return false; } }

  function loadScript(src) {
    return new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = src; s.async = true;
      s.onload = function () { res(); };
      s.onerror = function () { rej(new Error('OCR: failed to load ' + src)); };
      document.head.appendChild(s);
    });
  }
  function tick() { return new Promise(function (r) { setTimeout(r, 0); }); }

  var curProgress = null;
  var initP = null, api = null, mod = null;

  function init() {
    if (initP) return initP;
    initP = (async function () {
      if (typeof window.TesseractCore === 'undefined') {
        await loadScript(base + (hasSimd() ? 'tesseract-core-simd-lstm.wasm.js' : 'tesseract-core-lstm.wasm.js'));
      }
      if (typeof window.__OCR_ENG === 'undefined') await loadScript(base + 'eng.traineddata.js');
      if (typeof window.TesseractCore !== 'function') throw new Error('OCR: core did not load');
      mod = await window.TesseractCore({
        TesseractProgress: function (p) { if (curProgress) curProgress(Math.max(0, Math.min(1, (p - 30) / 70))); }
      });
      var bin = atob(window.__OCR_ENG), n = bin.length, data = new Uint8Array(n);
      for (var i = 0; i < n; i++) data[i] = bin.charCodeAt(i);
      window.__OCR_ENG = null; // free the big string
      mod.FS.writeFile('./eng.traineddata', data);
      api = new mod.TessBaseAPI();
      if (api.Init(null, 'eng', 1, undefined) === -1) throw new Error('OCR: Init failed');
      return true;
    })();
    initP.catch(function () { initP = null; });
    return initP;
  }

  // Decode any browser-supported image to PNG bytes (upscale small images; flatten transparency to white).
  async function toPng(blob) {
    var bmp = await createImageBitmap(blob);
    var scale = bmp.width < 1000 ? Math.min(3, 1600 / bmp.width) : 1;
    var w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    var x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, w, h);
    x.imageSmoothingQuality = 'high';
    x.drawImage(bmp, 0, 0, w, h);
    if (bmp.close) bmp.close();
    var out = await new Promise(function (r) { c.toBlob(r, 'image/png'); });
    return new Uint8Array(await out.arrayBuffer());
  }

  function parseTsv(tsv) {
    var lines = [], cur = null, key = null;
    tsv.split('\n').forEach(function (row) {
      var f = row.split('\t');
      if (f.length < 12 || f[0] !== '5') return; // word rows only
      var conf = parseFloat(f[10]), txt = f.slice(11).join('\t').trim();
      if (!txt) return;
      var k = f[2] + '.' + f[3] + '.' + f[4];
      if (k !== key) { cur = { text: '', sum: 0, n: 0 }; lines.push(cur); key = k; }
      cur.text += (cur.text ? ' ' : '') + txt;
      if (conf >= 0) { cur.sum += conf; cur.n++; }
    });
    return lines.map(function (l) { return { text: l.text, confidence: l.n ? Math.round(l.sum / l.n * 10) / 10 : null }; });
  }

  var queue = Promise.resolve();

  async function run(blob, onProgress) {
    var report = function (p) { try { onProgress && onProgress(p); } catch (e) {} };
    report(0);
    await init();
    report(0.05);
    var png = await toPng(blob);
    await tick();
    curProgress = function (p) { report(0.1 + p * 0.85); };
    try {
      mod.FS.writeFile('/input', png);
      if (api.SetImageFile(1, 0) === 1) throw new Error('OCR: could not read image');
      api.Recognize(null);
      var text = api.GetUTF8Text();
      var lines = parseTsv(api.GetTSVText());
      report(1);
      return { text: text.replace(/\s+$/, ''), lines: lines };
    } finally {
      curProgress = null;
      try { mod.FS.unlink('/input'); } catch (e) {}
    }
  }

  window.OCR = {
    available: typeof WebAssembly === 'object' && typeof createImageBitmap === 'function',
    recognize: function (blob, onProgress) {
      var p = queue.then(function () { return run(blob, onProgress); });
      queue = p.catch(function () {});
      return p;
    }
  };
})();
