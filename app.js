(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  qrcode.stringToBytes = qrcode.stringToBytesFuncs["UTF-8"];

  var logoImg = null;
  var lastText = "";
  var lastQr = null;

  // ---------- make ----------
  function currentFields() {
    var type = $("type").value;
    var f = {};
    document.querySelectorAll('#fields [data-for="' + type + '"] [name]').forEach(function (el) {
      f[el.name] = el.type === "checkbox" ? el.checked : el.value;
    });
    return { type: type, fields: f };
  }

  function showFieldsFor(type) {
    document.querySelectorAll("#fields [data-for]").forEach(function (d) { d.hidden = d.dataset.for !== type; });
  }

  // relative luminance difference, good enough to warn about unreadable colour pairs
  function lum(hex) {
    var c = [1, 3, 5].map(function (i) {
      var v = parseInt(hex.substr(i, 2), 16) / 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }

  function render() {
    var cur = currentFields();
    var text;
    try { text = Payload.build(cur.type, cur.fields); } catch (e) { text = ""; }
    // "tel:" or a WiFi without a name is no use
    var main = { wifi: cur.fields.ssid, vcard: (cur.fields.first || "") + (cur.fields.last || ""), email: cur.fields.to, sms: cur.fields.phone, phone: cur.fields.phone };
    if (cur.type in main && !String(main[cur.type] || "").trim()) text = "";
    lastText = text;
    var canvas = $("canvas"), ctx = canvas.getContext("2d");
    var size = Number($("size").value);
    $("size-out").textContent = size + " px";
    canvas.width = canvas.height = size;
    var fg = $("fg").value, bg = $("bg").value;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, size, size);
    if (!text) {
      lastQr = null;
      $("info").textContent = "Fill in the fields to make a code.";
      return;
    }
    // a logo covers modules, so force the highest error correction
    var ec = logoImg ? "H" : $("ec").value;
    var qr = qrcode(0, ec);
    try {
      qr.addData(text);
      qr.make();
    } catch (e) {
      lastQr = null;
      $("info").textContent = "Too much data for a QR code. Shorten the text.";
      return;
    }
    lastQr = qr;
    var n = qr.getModuleCount(), quiet = 4;
    var cell = size / (n + quiet * 2);
    ctx.fillStyle = fg;
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) {
      if (qr.isDark(r, c)) ctx.fillRect(Math.floor((c + quiet) * cell), Math.floor((r + quiet) * cell), Math.ceil(cell), Math.ceil(cell));
    }
    if (logoImg) {
      var box = size * 0.22, x = (size - box) / 2;
      ctx.fillStyle = bg;
      ctx.fillRect(x - cell, x - cell, box + 2 * cell, box + 2 * cell);
      drawLogo(ctx, x, box);
    }
    $("info").textContent = "Version " + ((n - 17) / 4) + " (" + n + "x" + n + "), error correction " + ec + ", " + new TextEncoder().encode(text).length + " bytes";
    var l1 = lum(fg), l2 = lum(bg);
    $("contrast-warn").hidden = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05) >= 3 && l1 < l2;
  }

  // Draws a code on a canvas of about this size, with the same number of pixels for every module
  function drawPlain(canvas, qr, size, fg, bg) {
    var n = qr.getModuleCount() + 8, cell = Math.max(1, Math.round(size / n)), ctx = canvas.getContext("2d");
    canvas.width = canvas.height = n * cell;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, canvas.width, canvas.width);
    ctx.fillStyle = fg;
    for (var r = 0; r < n - 8; r++) for (var c = 0; c < n - 8; c++) if (qr.isDark(r, c)) ctx.fillRect((c + 4) * cell, (r + 4) * cell, cell, cell);
  }

  function svgString() {
    var qr = lastQr, n = qr.getModuleCount(), q = 4, total = n + q * 2;
    var path = "";
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) {
      if (qr.isDark(r, c)) path += "M" + (c + q) + " " + (r + q) + "h1v1h-1z";
    }
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + total + " " + total + '" shape-rendering="crispEdges">' +
      '<rect width="100%" height="100%" fill="' + $("bg").value + '"/><path d="' + path + '" fill="' + $("fg").value + '"/>' + logoSvg(total) + "</svg>";
  }

  function logoSvg(total) {
    if (!logoImg) return "";
    var c = document.createElement("canvas"), box = total * 0.22, x = (total - box) / 2;
    c.width = c.height = 256;
    drawLogo(c.getContext("2d"), 0, 256);
    return '<rect x="' + (x - 1) + '" y="' + (x - 1) + '" width="' + (box + 2) + '" height="' + (box + 2) + '" fill="' + $("bg").value + '"/>' +
      '<image x="' + x + '" y="' + x + '" width="' + box + '" height="' + box + '" href="' + c.toDataURL("image/png") + '"/>';
  }
  // into a square, without changing the shape of the logo
  function drawLogo(ctx, at, box) {
    var s = Math.min(box / logoImg.width, box / logoImg.height), w = logoImg.width * s, h = logoImg.height * s;
    ctx.drawImage(logoImg, at + (box - w) / 2, at + (box - h) / 2, w, h);
  }

  function download(name, href) {
    var a = document.createElement("a");
    a.href = href; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
  }

  $("type").addEventListener("change", function () { showFieldsFor(this.value); render(); });
  $("fields").addEventListener("input", render);
  ["fg", "bg", "ec", "size"].forEach(function (id) { $(id).addEventListener("input", render); });
  $("logo").addEventListener("change", function (e) {
    var file = e.target.files[0];
    if (!file) return;
    var img = new Image();
    img.onerror = function () { alert("This file is not an image the browser can read."); };
    img.onload = function () { logoImg = img; $("logo-clear").hidden = false; render(); };
    img.src = URL.createObjectURL(file);
  });
  $("logo-clear").addEventListener("click", function () { logoImg = null; $("logo").value = ""; this.hidden = true; render(); });
  $("png").addEventListener("click", function () { if (lastQr) download("qr-code.png", $("canvas").toDataURL("image/png")); });
  $("svg").addEventListener("click", function () {
    if (!lastQr) return;
    var url = URL.createObjectURL(new Blob([svgString()], { type: "image/svg+xml" }));
    download("qr-code.svg", url);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  });
  $("copy").addEventListener("click", function () {
    if (lastText && navigator.clipboard) navigator.clipboard.writeText(lastText);
  });

  // ---------- many ----------
  var batch = [];
  function makeBatch() {
    batch = [];
    var failed = [], sheet = $("sheet"), ec = $("ec").value;
    sheet.replaceChildren();
    Payload.parseBatch($("batch-text").value).forEach(function (item) {
      var qr = qrcode(0, ec);
      try { qr.addData(item.content); qr.make(); } catch (e) { return failed.push(item.name || item.content.slice(0, 30)); }
      var fig = document.createElement("figure"), cap = document.createElement("figcaption");
      item.canvas = document.createElement("canvas");
      drawPlain(item.canvas, qr, 512, $("fg").value, $("bg").value);
      cap.textContent = item.name || item.content;
      fig.append(item.canvas, cap);
      sheet.append(fig);
      batch.push(item);
    });
    $("batch-info").textContent = batch.length + " code" + (batch.length === 1 ? "" : "s") + (failed.length ? ". Too long for a code: " + failed.join(", ") : "");
    $("batch-zip").disabled = $("batch-print").disabled = !batch.length;
  }
  var wait;
  $("batch-text").addEventListener("input", function () { clearTimeout(wait); wait = setTimeout(makeBatch, 300); });
  $("batch-file").addEventListener("change", function (e) {
    var file = e.target.files[0];
    if (file) file.text().then(function (t) { $("batch-text").value = t.replace(/^\uFEFF/, ""); makeBatch(); });
    e.target.value = "";
  });
  $("batch-zip").addEventListener("click", async function () {
    this.disabled = true;
    var files = [];
    for (var i = 0; i < batch.length; i++) {
      var blob = await new Promise(function (ok) { batch[i].canvas.toBlob(ok, "image/png"); });
      files.push({ name: batch[i].file + ".png", data: new Uint8Array(await blob.arrayBuffer()) });
    }
    var url = URL.createObjectURL(new Blob([Zip.zip(files)], { type: "application/zip" }));
    download("qr-codes.zip", url);
    setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
    this.disabled = false;
  });
  $("batch-print").addEventListener("click", function () { print(); });

  // ---------- scan ----------
  var stream = null, detector = null, scanning = false;
  var work = document.createElement("canvas");

  function decodeFrom(source, w, h) {
    work.width = w; work.height = h;
    var ctx = work.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(source, 0, 0, w, h);
    var img = ctx.getImageData(0, 0, w, h);
    var res = jsQR(img.data, w, h, { inversionAttempts: "attemptBoth" });
    return res ? res.data : null;
  }

  function showResult(text) {
    var p = Payload.parse(text);
    var box = $("result");
    box.hidden = false;
    box.innerHTML = "";
    var h = document.createElement("h3");
    h.textContent = { url: "Link", wifi: "WiFi network", vcard: "Contact", email: "Email", sms: "SMS", phone: "Phone number", text: "Text" }[p.type];
    box.appendChild(h);
    var dl = document.createElement("dl");
    Object.keys(p.fields).forEach(function (k) {
      if (!p.fields[k] || k === "warning" || k === "text") return;
      var dt = document.createElement("dt"); dt.textContent = k;
      var dd = document.createElement("dd"); dd.textContent = String(p.fields[k]);
      dl.appendChild(dt); dl.appendChild(dd);
    });
    if (dl.children.length) box.appendChild(dl);
    if (p.fields.warning) {
      var w = document.createElement("p"); w.className = "warn"; w.textContent = p.fields.warning;
      box.appendChild(w);
    }
    var pre = document.createElement("pre"); pre.textContent = text;
    box.appendChild(pre);
    var row = document.createElement("div"); row.className = "row";
    var copy = document.createElement("button"); copy.textContent = "Copy";
    copy.onclick = function () { navigator.clipboard && navigator.clipboard.writeText(text); };
    row.appendChild(copy);
    if (p.type === "url") {
      var open = document.createElement("a"); open.className = "button secondary"; open.textContent = "Open link";
      open.href = text; open.target = "_blank"; open.rel = "noopener noreferrer";
      row.appendChild(open);
    }
    box.appendChild(row);
  }

  async function tick() {
    if (!scanning) return;
    var v = $("video");
    if (v.readyState >= 2) {
      var text = null;
      try {
        if (detector) {
          var codes = await detector.detect(v);
          text = codes.length ? codes[0].rawValue : null;
        } else {
          var scale = Math.min(1, 640 / v.videoWidth);
          text = decodeFrom(v, Math.round(v.videoWidth * scale), Math.round(v.videoHeight * scale));
        }
      } catch (e) { /* frame not ready */ }
      if (text) {
        stopCamera();
        $("scan-status").textContent = "Found a code.";
        if (navigator.vibrate) navigator.vibrate(80);
        showResult(text);
        return;
      }
    }
    requestAnimationFrame(tick);
  }

  async function startCamera() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      $("scan-status").textContent = "This browser cannot use the camera here. Try scanning an image instead.";
      return;
    }
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
    } catch (e) {
      $("scan-status").textContent = "Camera not available: " + (e.name === "NotAllowedError" ? "permission denied." : e.message);
      return;
    }
    if ("BarcodeDetector" in window) {
      try { detector = new BarcodeDetector({ formats: ["qr_code"] }); } catch (e) { detector = null; }
    }
    var v = $("video");
    v.srcObject = stream; v.hidden = false;
    await v.play();
    $("cam-start").hidden = true; $("cam-stop").hidden = false;
    $("scan-status").textContent = "Scanning" + (detector ? " (built-in detector)" : "") + "...";
    scanning = true;
    tick();
  }

  function stopCamera() {
    scanning = false;
    if (stream) stream.getTracks().forEach(function (t) { t.stop(); });
    stream = null;
    $("video").hidden = true;
    $("cam-start").hidden = false; $("cam-stop").hidden = true;
  }

  $("cam-start").addEventListener("click", startCamera);
  $("cam-stop").addEventListener("click", function () { stopCamera(); $("scan-status").textContent = "Stopped."; });
  $("scan-file").addEventListener("change", function (e) {
    var file = e.target.files[0];
    if (!file) return;
    var img = new Image();
    img.onload = function () {
      var scale = Math.min(1, 1600 / Math.max(img.width, img.height));
      var text = decodeFrom(img, Math.round(img.width * scale), Math.round(img.height * scale));
      if (text) { $("scan-status").textContent = "Found a code in " + file.name + "."; showResult(text); }
      else { $("result").hidden = true; $("scan-status").textContent = "No QR code found in that image. Try a sharper or closer picture."; }
      URL.revokeObjectURL(img.src);
    };
    img.onerror = function () { $("scan-status").textContent = "This file is not an image the browser can read."; };
    img.src = URL.createObjectURL(file);
    e.target.value = "";
  });

  // ---------- tabs ----------
  document.querySelectorAll(".tab").forEach(function (t) {
    t.addEventListener("click", function () {
      document.querySelectorAll(".tab").forEach(function (x) { x.classList.toggle("active", x === t); });
      $("make").hidden = t.dataset.tab !== "make";
      $("many").hidden = t.dataset.tab !== "many";
      $("scan").hidden = t.dataset.tab !== "scan";
      if (t.dataset.tab === "many") makeBatch();   // colors can have changed
      if (t.dataset.tab !== "scan") stopCamera();
    });
  });

  showFieldsFor($("type").value);
  render();
  if ("serviceWorker" in navigator && location.protocol !== "file:") navigator.serviceWorker.register("sw.js");
})();
