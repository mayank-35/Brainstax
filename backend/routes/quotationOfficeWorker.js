// Only parse uploaded Office files in a short-lived worker.
const { parentPort, workerData } = require("node:worker_threads");
const bytes = Buffer.from(workerData.bytes);
const ext = workerData.ext;
const word = ext.startsWith("doc");

async function checkPackage() {
  if (!bytes.subarray(0, 4).equals(Buffer.from("504b0304", "hex"))) throw Error();
  const zip = await require("yauzl").fromBufferPromise(bytes, { lazyEntries: true });
  const entries = new Set();
  let total = 0;
  for await (const entry of zip.eachEntry()) {
    const name = entry.fileName;
    if (entries.size >= 1500 || entries.has(name) || entry.isEncrypted() ||
        /vbaProject\.bin$|\/macrosheets\//i.test(name)) throw Error();
    entries.add(name);
    total += entry.uncompressedSize;
    if (total > 24 * 1024 * 1024) throw Error();
    // Check actual decompressed lengths before handing off to a document parser.
    const stream = await zip.openReadStreamPromise(entry);
    let remaining = entry.uncompressedSize;
    for await (const chunk of stream) {
      remaining -= chunk.length;
      if (remaining < 0) throw Error();
    }
    if (remaining !== 0) throw Error();
  }
  if (!entries.has("[Content_Types].xml") ||
      !entries.has(word ? "word/document.xml" : "xl/workbook.xml")) throw Error();
}

async function extract() {
  if (ext.endsWith("x")) {
    await checkPackage();
  } else {
    if (!bytes.subarray(0, 8).equals(Buffer.from("d0cf11e0a1b11ae1", "hex"))) throw Error();
    const names = require("cfb").read(bytes, { type: "buffer" }).FullPaths;
    const main = word ? /\/WordDocument$/i : /\/(Workbook|Book)$/i;
    if (!names.some(n => main.test(n)) || names.some(n => /\/VBA\//i.test(n))) throw Error();
  }
  if (word) {
    const WordExtractor = require("word-extractor");
    const doc = await new WordExtractor().extract(bytes);
    return doc.getBody();
  }
  const XLSX = require("@e965/xlsx");
  const book = XLSX.read(bytes, {
    type: "buffer", sheetRows: 50, cellFormula: false, cellHTML: false,
  });
  if (!book.SheetNames.length) throw Error();
  return book.SheetNames.slice(0, 3).map(name => {
    const sheet = book.Sheets[name];
    const rows = [];
    for (let r = 0; r < 50; r++) {
      const cells = [];
      for (let c = 0; c < 16; c++) {
        const cell = sheet[XLSX.utils.encode_cell({ r, c })];
        cells.push(cell ? XLSX.utils.format_cell(cell).slice(0, 200) : "");
      }
      if (cells.some(Boolean)) rows.push(cells.join("\t").trimEnd());
    }
    return [name, ...rows].join("\n");
  }).join("\n\n");
}

extract().then(value => parentPort.postMessage(value.slice(0, 12000)))
  .catch(() => parentPort.postMessage(null));
