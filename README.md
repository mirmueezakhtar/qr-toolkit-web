# QR Toolkit

**Live:** https://mirmueezakhtar.github.io/qr-toolkit-web/

Make and scan QR codes in the browser. Links, plain text, WiFi logins, contact cards, email, SMS and phone numbers. It works offline and nothing you type or scan is uploaded.

Many "free QR generator" sites put the link behind their own redirect (so the code stops working when they want), add tracking, or ask for an account to download an SVG. This is a plain one.

## Make

- Types: link, text, WiFi (WPA/WEP/open, hidden networks), vCard 3.0 contact, email with subject and body, SMS, phone call
- Colors for dark and light modules, with a warning when the contrast is too low to scan
- Error correction L, M, Q or H
- Size from 160 to 1024 px
- Logo in the middle (error correction switches to H automatically so the code still reads)
- Download PNG or SVG (vector, good for print), or copy the encoded text
- Shows the QR version and byte count

The code contains your data directly. There is no redirect link in between, so it works forever.

## Many at once

For tables in a restaurant, labels or a class list. One code per line, with a name in front:

```
Table 1, https://example.com/menu?table=1
Table 2, https://example.com/menu?table=2
```

Two columns copied from Excel and CSV files work too. Then download all codes as PNG files in a ZIP, or print them with their names, four in a row. Up to 500 codes at a time. A text that has a comma itself needs a name in front, otherwise the part before the comma becomes the name.

## Scan

- Live camera scanning. Uses the browser's built-in `BarcodeDetector` when it exists (Chrome on Android, Edge) and falls back to jsQR everywhere else
- Scan from an image or screenshot
- Reads the content and shows it in a useful way: WiFi name and password, contact fields, email parts, SMS number and text
- For links it shows a warning when something looks off: raw IP address, a false address before an `@`, punycode look-alike domain, URL shorteners, plain http

## Use it

Open the live link, or run it yourself:

```bash
git clone https://github.com/mirmueezakhtar/qr-toolkit-web
cd qr-toolkit-web
python -m http.server 8000
```

The camera only works on `https://` or `localhost`, that is a browser rule.

On a phone you can "Add to Home Screen" and it then opens like an app and works without internet.

## Payload formats

These are the formats phone cameras understand:

| Type | Example |
|---|---|
| WiFi | `WIFI:T:WPA;S:Home Net;P:secret;;` (`\` escapes `; , : "`) |
| Contact | vCard 3.0 with `N`, `FN`, `TEL`, `EMAIL`, `ORG`, `TITLE`, `URL`, `ADR` |
| Email | `mailto:a@b.com?subject=Hi&body=...` |
| SMS | `SMSTO:03001234567:message` |
| Phone | `tel:+923001234567` |

Text is encoded as UTF-8, so Urdu and other scripts work.

## Project layout

```
index.html, style.css, app.js   UI
zip.js                          writes the ZIP file, about 50 lines (tested)
payload.js                      builds and parses the formats above (no DOM, tested in Node)
vendor/qrcode.js                QR encoder (qrcode-generator, MIT)
vendor/jsQR.js                  QR decoder (jsQR, Apache-2.0)
sw.js, manifest.json            offline cache and install
tests/                          node --test
```

## Tests

```bash
node --test
```

Besides the payload builders and parsers, one test encodes a WiFi code with Urdu text, draws it into a pixel buffer and decodes it again with jsQR to check the two libraries agree.

## Limitations

- The link warnings are simple checks, not a full phishing detector
- Very dense codes from photos at an angle may need a few tries

## License

MIT for my code. The vendored libraries keep their own licenses, see [vendor/LICENSES.md](vendor/LICENSES.md).
