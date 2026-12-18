import fs from 'node:fs';
import path from 'node:path';

function validateAndFormatLine(lineBytes) {
  let len = lineBytes.length;
  let stripped = [];
  let hasInvalidChar = false;
  let leadingChars = [];

  for (let i = 0; i < len; i++) {
    let b = lineBytes[i];
    if (b === 0x20) continue;
    if (b >= 0x80) {
      hasInvalidChar = true;
    }
    let isUpper = (b >= 0x41 && b <= 0x5A);
    let isLower = (b >= 0x61 && b <= 0x7A);

    if (leadingChars.length < 2) {
      if (isUpper) {
        leadingChars.push(b);
      } else if (isLower) {
        leadingChars.push(b - 0x20);
      } else {
        leadingChars.push(b);
      }
    }

    if (isLower) {
      b = b - 0x20;
    }
    if (!((b >= 0x41 && b <= 0x5A) || (b >= 0x30 && b <= 0x39))) {
      hasInvalidChar = true;
    }
    stripped.push(b);
  }

  let prefix = "XX";
  if (leadingChars.length >= 2 &&
      leadingChars[0] >= 0x41 && leadingChars[0] <= 0x5A &&
      leadingChars[1] >= 0x41 && leadingChars[1] <= 0x5A) {
    prefix = String.fromCharCode(leadingChars[0]) + String.fromCharCode(leadingChars[1]);
  }

  let sLen = stripped.length;
  if (hasInvalidChar || sLen < 15 || sLen > 34) {
    return prefix + " INVALID\n";
  }

  let c0 = stripped[0];
  let c1 = stripped[1];
  let c2 = stripped[2];
  let c3 = stripped[3];

  if (!(c0 >= 0x41 && c0 <= 0x5A && c1 >= 0x41 && c1 <= 0x5A && c2 >= 0x30 && c2 <= 0x39 && c3 >= 0x30 && c3 <= 0x39)) {
    return prefix + " INVALID\n";
  }

  for (let i = 4; i < sLen; i++) {
    let cb = stripped[i];
    if (!((cb >= 0x41 && cb <= 0x5A) || (cb >= 0x30 && cb <= 0x39))) {
      return prefix + " INVALID\n";
    }
  }

  // Mod-97 checksum with rearranged first 4 characters
  let rearranged = [];
  for (let i = 4; i < sLen; i++) rearranged.push(stripped[i]);
  for (let i = 0; i < 4; i++) rearranged.push(stripped[i]);

  let rem = 0;
  for (let i = 0; i < rearranged.length; i++) {
    let b = rearranged[i];
    if (b >= 0x41 && b <= 0x5A) {
      let val = b - 0x41 + 10;
      let d1 = Math.floor(val / 10);
      let d2 = val % 10;
      rem = (rem * 10 + d1) % 97;
      rem = (rem * 10 + d2) % 97;
    } else {
      let d = b - 0x30;
      rem = (rem * 10 + d) % 97;
    }
  }

  if (rem === 1) {
    return prefix + " VALID\n";
  } else {
    return prefix + " INVALID\n";
  }
}

function processBuffer(buf) {
  let outChunks = [];
  let start = 0;
  let len = buf.length;

  if (len >= 3 && buf[0] === 0xEF && buf[1] === 0xBB && buf[2] === 0xBF) {
    start = 3;
  }

  let lineStart = start;
  let hasLines = false;

  for (let i = start; i < len; i++) {
    if (buf[i] === 0x0A) {
      hasLines = true;
      let lineEnd = i;
      if (lineEnd > lineStart && buf[lineEnd - 1] === 0x0D) {
        lineEnd--;
      }
      let lineBytes = buf.subarray(lineStart, lineEnd);
      outChunks.push(validateAndFormatLine(lineBytes));
      lineStart = i + 1;
    }
  }

  if (lineStart < len || (len > 0 && buf[len - 1] === 0x0A)) {
    if (lineStart <= len) {
      if (lineStart < len) {
        hasLines = true;
        let lineEnd = len;
        if (lineEnd > lineStart && buf[lineEnd - 1] === 0x0D) {
          lineEnd--;
        }
        let lineBytes = buf.subarray(lineStart, lineEnd);
        outChunks.push(validateAndFormatLine(lineBytes));
      }
    }
  } else if (!hasLines && len === start) {
    return "";
  }

  if (!hasLines && len > start) {
    let lineEnd = len;
    if (lineEnd > start && buf[lineEnd - 1] === 0x0D) {
      lineEnd--;
    }
    let lineBytes = buf.subarray(start, lineEnd);
    outChunks.push(validateAndFormatLine(lineBytes));
  }

  return outChunks.join('');
}

function main() {
  let inputDir = process.env.MAKEFUN_INPUT_DIR;
  if (!inputDir || inputDir === '') {
    inputDir = '/input';
  }
  let outputDir = process.env.MAKEFUN_OUTPUT_DIR;
  if (!outputDir || outputDir === '') {
    outputDir = '/output';
  }

  let useFileMode = false;
  let entries = [];
  try {
    let stat = fs.statSync(inputDir);
    if (stat.isDirectory()) {
      let rawEntries = fs.readdirSync(inputDir, { withFileTypes: true });
      for (let ent of rawEntries) {
        let name = ent.name;
        if (name.endsWith('.in')) {
          let fullPath = path.join(inputDir, name);
          try {
            let targetStat = fs.statSync(fullPath);
            if (targetStat.isFile()) {
              entries.push({ name, fullPath });
            }
          } catch (e) {}
        }
      }
      if (entries.length > 0) {
        useFileMode = true;
      }
    }
  } catch (e) {}

  if (useFileMode) {
    try {
      fs.mkdirSync(outputDir, { recursive: true });
    } catch (e) {}

    for (let entry of entries) {
      let outName = entry.name.slice(0, -3) + '.out';
      let outPath = path.join(outputDir, outName);
      let buf;
      try {
        buf = fs.readFileSync(entry.fullPath);
      } catch (e) {
        continue;
      }
      let result = processBuffer(buf);
      fs.writeFileSync(outPath, result);
    }
  } else {
    try {
      let buf = fs.readFileSync(0);
      let result = processBuffer(buf);
      process.stdout.write(result);
    } catch (e) {}
  }
}

main();
