const test = require("node:test");
const assert = require("node:assert");
const P = require("../payload.js");
const qrcode = require("../vendor/qrcode.js");
const jsQR = require("../vendor/jsQR.js");

test("url gets https when no scheme", () => {
  assert.strictEqual(P.build("url", { url: "example.com/a" }), "https://example.com/a");
  assert.strictEqual(P.build("url", { url: "ftp://x" }), "ftp://x");
});

test("wifi escapes special characters and round trips", () => {
  const s = P.build("wifi", { ssid: 'Home;Net', password: 'p:a"ss\\', auth: "WPA" });
  assert.strictEqual(s, 'WIFI:T:WPA;S:Home\\;Net;P:p\\:a\\"ss\\\\;;');
  const back = P.parse(s);
  assert.deepStrictEqual(back.fields, { ssid: "Home;Net", password: 'p:a"ss\\', auth: "WPA", hidden: false });
});

test("open wifi has no password", () => {
  assert.strictEqual(P.build("wifi", { ssid: "Cafe", auth: "nopass" }), "WIFI:T:nopass;S:Cafe;;");
});

test("vcard round trip", () => {
  const s = P.build("vcard", { first: "Mir", last: "Mueez", phone: "+92 300 1234567", email: "a@b.pk", org: "PAF-IAST, CS" });
  assert.match(s, /^BEGIN:VCARD\nVERSION:3.0\nN:Mueez;Mir;;;/);
  const back = P.parse(s);
  assert.strictEqual(back.type, "vcard");
  assert.strictEqual(back.fields.org, "PAF-IAST, CS");
  assert.strictEqual(back.fields.name, "Mir Mueez");
});

test("email encodes subject and body", () => {
  const s = P.build("email", { to: "x@y.com", subject: "Hi there", body: "a&b" });
  assert.strictEqual(s, "mailto:x@y.com?subject=Hi%20there&body=a%26b");
  assert.deepStrictEqual(P.parse(s).fields, { to: "x@y.com", subject: "Hi there", body: "a&b" });
});

test("sms and phone", () => {
  assert.strictEqual(P.build("sms", { phone: "0300 1234567", message: "time: 5pm" }), "SMSTO:03001234567:time: 5pm");
  assert.deepStrictEqual(P.parse("SMSTO:03001234567:time: 5pm").fields, { phone: "03001234567", message: "time: 5pm" });
  assert.strictEqual(P.parse("tel:+923001234567").type, "phone");
});

test("url warnings", () => {
  assert.match(P.urlWarning("http://192.168.1.1/login"), /IP address/);
  assert.match(P.urlWarning("https://xn--pple-43d.com"), /look-alike/);
  assert.match(P.urlWarning("https://bit.ly/abc"), /short link/);
  assert.strictEqual(P.urlWarning("https://github.com"), "");
});

test("plain text stays text", () => {
  assert.strictEqual(P.parse("hello").type, "text");
});

test("encoder and decoder agree (utf-8)", () => {
  qrcode.stringToBytes = qrcode.stringToBytesFuncs["UTF-8"];
  const text = P.build("wifi", { ssid: "گھر WiFi", password: "secret123", auth: "WPA" });
  const qr = qrcode(0, "M");
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount(), scale = 4, margin = 4, size = (n + margin * 2) * scale;
  const data = new Uint8ClampedArray(size * size * 4).fill(255);
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    if (!qr.isDark(r, c)) continue;
    for (let y = 0; y < scale; y++) for (let x = 0; x < scale; x++) {
      const i = (((r + margin) * scale + y) * size + (c + margin) * scale + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = 0;
    }
  }
  const out = jsQR(data, size, size);
  assert.ok(out, "decoder found the code");
  assert.strictEqual(out.data, text);
});

test("a percent sign in a mail link is no reason to stop", () => {
  const p = P.parse("mailto:a@b.com?subject=100% sure&body=a%20b=c+d");
  assert.deepStrictEqual(p.fields, { to: "a@b.com", subject: "100% sure", body: "a b=c+d" });
});

test("link with a name in front of the real address", () => {
  assert.match(P.urlWarning("https://bank.com@evil.example/x"), /opens evil\.example/);
  assert.strictEqual(P.urlWarning("https://example.com/@user"), "");
});

test("many codes: names, links with commas, Excel columns", () => {
  const items = P.parseBatch('Table 1, https://x.com/a?b=1,2\nhttps://x.com/c,d\n\nTable 1,example.org/menu\r\n"A/B"\t"say ""hi"""\nplain text\n', 10);
  assert.deepStrictEqual(items.map((i) => [i.file, i.content]), [
    ["Table 1", "https://x.com/a?b=1,2"], ["002", "https://x.com/c,d"], ["Table 1-2", "https://example.org/menu"], ["A-B", 'say "hi"'], ["005", "plain text"]]);
  assert.strictEqual(P.parseBatch("a\nb\nc", 2).length, 2);
  assert.strictEqual(P.parseBatch("../../x,y")[0].file.includes("/"), false);
});

test("zip", () => {
  const { zip, crc32 } = require("../zip.js");
  assert.strictEqual(crc32(new TextEncoder().encode("123456789")), 0xcbf43926);
  const z = zip([{ name: "a.txt", data: new Uint8Array([1, 2, 3]) }, { name: "نام.png", data: new Uint8Array(0) }], new Date(2026, 11, 23));
  assert.deepStrictEqual([...z.slice(0, 4)], [0x50, 0x4b, 3, 4]);
  assert.strictEqual(z.length, 30 + 5 + 3 + 30 + 10 + 46 + 5 + 46 + 10 + 22);
});
