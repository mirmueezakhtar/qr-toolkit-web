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
        params[p[0].toLowerCase()] = decodeURIComponent((p[1] || "").replace(/\+/g, " "));
      });
      return { type: "email", text: t, fields: { to: qi >= 0 ? rest.slice(0, qi) : rest, subject: params.subject || "", body: params.body || "" } };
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
    if (host.indexOf("xn--") >= 0) return "The domain uses look-alike (punycode) characters.";
    if (/^(bit\.ly|tinyurl\.com|t\.co|goo\.gl|is\.gd|cutt\.ly|rb\.gy)$/i.test(host)) return "This is a short link. The real destination is hidden.";
    if (/^http:/i.test(u)) return "The link is not encrypted (http).";
    return "";
  }

  return { build: build, parse: parse, urlWarning: urlWarning };
});
