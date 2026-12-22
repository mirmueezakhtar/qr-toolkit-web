// Building and reading the text that goes inside a QR code.
// Formats follow what phone camera apps understand (ZXing conventions).
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.Payload = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // WiFi fields escape \ ; , : and " with a backslash
  function wifiEsc(s) { return String(s || "").replace(/([\\;,:"])/g, "\\$1"); }
  // vCard 3.0 escapes \ , ; and newlines
  function vEsc(s) { return String(s || "").replace(/([\\,;])/g, "\\$1").replace(/\r?\n/g, "\\n"); }

  function build(type, f) {
    switch (type) {
      case "url": {
        var u = (f.url || "").trim();
        if (u && !/^[a-z][a-z0-9+.-]*:/i.test(u)) u = "https://" + u;
        return u;
      }
      case "text":
        return f.text || "";
      case "wifi": {
        var auth = f.auth || "WPA";
        var s = "WIFI:T:" + (auth === "nopass" ? "nopass" : auth) + ";S:" + wifiEsc(f.ssid) + ";";
        if (auth !== "nopass") s += "P:" + wifiEsc(f.password) + ";";
        if (f.hidden) s += "H:true;";
        return s + ";";
      }
      case "vcard": {
        var lines = ["BEGIN:VCARD", "VERSION:3.0",
          "N:" + vEsc(f.last) + ";" + vEsc(f.first) + ";;;",
          "FN:" + vEsc([f.first, f.last].filter(Boolean).join(" "))];
        if (f.org) lines.push("ORG:" + vEsc(f.org));
        if (f.title) lines.push("TITLE:" + vEsc(f.title));
        if (f.phone) lines.push("TEL;TYPE=CELL:" + vEsc(f.phone));
        if (f.email) lines.push("EMAIL:" + vEsc(f.email));
        if (f.website) lines.push("URL:" + vEsc(f.website));
        if (f.address) lines.push("ADR:;;" + vEsc(f.address) + ";;;;");
        lines.push("END:VCARD");
        return lines.join("\n");
      }
      case "email": {
        var q = [];
        if (f.subject) q.push("subject=" + encodeURIComponent(f.subject));
        if (f.body) q.push("body=" + encodeURIComponent(f.body));
        return "mailto:" + (f.to || "") + (q.length ? "?" + q.join("&") : "");
      }
      case "sms":
        return "SMSTO:" + (f.phone || "").replace(/\s+/g, "") + ":" + (f.message || "");
      case "phone":
        return "tel:" + (f.phone || "").replace(/\s+/g, "");
      default:
        throw new Error("unknown type " + type);
    }
  }

  function splitEscaped(s, sep) {
    var out = [], cur = "";
    for (var i = 0; i < s.length; i++) {
      if (s[i] === "\\" && i + 1 < s.length) { cur += s[++i]; continue; }
      if (s[i] === sep) { out.push(cur); cur = ""; continue; }
      cur += s[i];
    }
    out.push(cur);
    return out;
  }

  // "100% sure" is not valid percent encoding and would throw
  function decode(s) {
    try { return decodeURIComponent(s); } catch (e) { return s; }
  }

  // Lines for many codes: "content" or "name,content". The first comma counts, and only when the
  // part before it does not look like a link. Tabs come from Excel. Names become file names.
  function parseBatch(text, limit) {
    var used = {}, items = [];
    String(text || "").split(/\r?\n/).forEach(function (line) {
      line = line.trim();
      if (!line || items.length >= (limit || 500)) return;
      var tab = line.indexOf("\t"), i = tab >= 0 ? tab : line.indexOf(",");
      var name = "", content = line;
      if (i > 0 && (tab >= 0 || !/^[a-z][a-z0-9+.-]*:/i.test(line.slice(0, i)))) {
        name = line.slice(0, i).trim().replace(/^"|"$/g, "");
        content = line.slice(i + 1).trim().replace(/^"([\s\S]*)"$/, "$1").replace(/""/g, '"');
      }
      if (!content) return;
      // names of domains get https:// like in the form
      if (/^[\w-]+(\.[\w-]+)*\.[a-z]{2,}(\/\S*)?$/i.test(content)) content = "https://" + content;
      var file = (name || String(items.length + 1).padStart(3, "0")).replace(/[\\/:*?"<>|\x00-\x1f]/g, "-").replace(/^\.+/, "").slice(0, 80) || "code";
      var unique = file;
      for (var n = 2; used[unique.toLowerCase()]; n++) unique = file + "-" + n;
      used[unique.toLowerCase()] = true;
      items.push({ name: name, content: content, file: unique });
    });
    return items;
  }

  // Turn scanned text into {type, fields, text} so the UI can show something useful.
  function parse(text) {
    var t = String(text || "");
    if (/^WIFI:/i.test(t)) {
      var f = {};
      splitEscaped(t.slice(5), ";").forEach(function (part) {
        var i = part.indexOf(":");
        if (i > 0) f[part.slice(0, i).toUpperCase()] = part.slice(i + 1);
      });
      return { type: "wifi", text: t, fields: { ssid: f.S || "", password: f.P || "", auth: f.T || "nopass", hidden: f.H === "true" } };
    }
    if (/^BEGIN:VCARD/i.test(t)) {
      var v = {};
      t.split(/\r?\n/).forEach(function (line) {
        var i = line.indexOf(":");
        if (i < 0) return;
        var key = line.slice(0, i).split(";")[0].toUpperCase();
        var val = line.slice(i + 1).replace(/\\n/g, "\n").replace(/\\([\\,;])/g, "$1");
        if (!v[key]) v[key] = val;
      });
      return { type: "vcard", text: t, fields: { name: v.FN || "", phone: v.TEL || "", email: v.EMAIL || "", org: v.ORG || "", website: v.URL || "" } };
    }
    if (/^mailto:/i.test(t)) {
      var rest = t.slice(7), qi = rest.indexOf("?"), params = {};
      if (qi >= 0) rest.slice(qi + 1).split("&").forEach(function (kv) {
        var p = kv.split("=");
        params[p[0].toLowerCase()] = decode(p.slice(1).join("="));
      });
      return { type: "email", text: t, fields: { to: decode(qi >= 0 ? rest.slice(0, qi) : rest), subject: params.subject || "", body: params.body || "" } };
    }
    if (/^(SMSTO|SMS):/i.test(t)) {
      var parts = t.replace(/^sms(to)?:/i, "").split(":");
      return { type: "sms", text: t, fields: { phone: parts[0], message: parts.slice(1).join(":") } };
    }
    if (/^tel:/i.test(t)) return { type: "phone", text: t, fields: { phone: t.slice(4) } };
    if (/^https?:\/\//i.test(t)) return { type: "url", text: t, fields: { url: t, warning: urlWarning(t) } };
    return { type: "text", text: t, fields: { text: t } };
  }

  // A few cheap checks, since QR codes are a common way to hide phishing links.
  function urlWarning(u) {
    var host;
    try { host = new URL(u).hostname; } catch (e) { return "This link is not a valid URL."; }
    if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) return "The link points to a raw IP address instead of a domain.";
    if (/@/.test(u.split("/")[2] || "")) return "The part before the @ is not the address. The link opens " + host + ".";
    if (host.indexOf("xn--") >= 0) return "The domain uses look-alike (punycode) characters.";
    if (/^(bit\.ly|tinyurl\.com|t\.co|goo\.gl|is\.gd|cutt\.ly|rb\.gy)$/i.test(host)) return "This is a short link. The real destination is hidden.";
    if (/^http:/i.test(u)) return "The link is not encrypted (http).";
    return "";
  }

  return { build: build, parse: parse, parseBatch: parseBatch, urlWarning: urlWarning };
});
