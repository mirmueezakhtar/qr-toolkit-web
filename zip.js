// A small zip writer without compression. PNG files are compressed already.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.Zip = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  var TABLE = new Uint32Array(256).map(function (_, n) {
    for (var k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
    return n;
  });
  function crc32(bytes) {
    var c = 0xffffffff;
    for (var i = 0; i < bytes.length; i++) c = TABLE[(c ^ bytes[i]) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  // files: [{name, data: Uint8Array}] -> Uint8Array
  function zip(files, date) {
    var d = date || new Date();
    var time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
    var day = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    var parts = [], list = [], offset = 0;
    function block(size, values) {   // values: [offset, bytes, number]
      var b = new DataView(new ArrayBuffer(size));
      values.forEach(function (v) { v[1] === 2 ? b.setUint16(v[0], v[2], true) : b.setUint32(v[0], v[2], true); });
      return new Uint8Array(b.buffer);
    }
    files.forEach(function (f) {
      var name = new TextEncoder().encode(f.name), crc = crc32(f.data), n = f.data.length;
      // 0x0800: the file name is UTF-8
      var common = function (at) { return [[at, 2, 20], [at + 2, 2, 0x0800], [at + 6, 2, time], [at + 8, 2, day], [at + 10, 4, crc], [at + 14, 4, n], [at + 18, 4, n], [at + 22, 2, name.length]]; };
      parts.push(block(30, [[0, 4, 0x04034b50]].concat(common(4))), name, f.data);
      list.push(block(46, [[0, 4, 0x02014b50], [4, 2, 20], [42, 4, offset]].concat(common(6))), name);
      offset += 30 + name.length + n;
    });
    var size = list.reduce(function (s, p) { return s + p.length; }, 0);
    var end = block(22, [[0, 4, 0x06054b50], [8, 2, files.length], [10, 2, files.length], [12, 4, size], [16, 4, offset]]);
    var all = parts.concat(list, [end]), out = new Uint8Array(offset + size + 22), at = 0;
    all.forEach(function (p) { out.set(p, at); at += p.length; });
    return out;
  }
  return { zip: zip, crc32: crc32 };
});
