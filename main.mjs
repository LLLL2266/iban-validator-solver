import fs from 'node:fs';
import path from 'node:path';

const VALID_STR = Buffer.from(' VALID\n');
const INVALID_STR = Buffer.from(' INVALID\n');

const LOOKUP = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  LOOKUP[i] = 0x80000000;
}

for (let c = 48; c <= 57; c++) {
  LOOKUP[c] = (1 << 24) | ((c - 48) << 16) | 10;
}
for (let c = 65; c <= 90; c++) {
  LOOKUP[c] = (2 << 24) | ((c - 55) << 16) | 100;
}
for (let c = 97; c <= 122; c++) {
  LOOKUP[c] = (2 << 24) | ((c - 87) << 16) | 100;
}

function processBuffer(buf) {
  let offset = 0;
  const len = buf.length;

  if (len >= 3 && buf[0] === 0xEF && buf[1] === 0xBB && buf[2] === 0xBF) {
    offset = 3;
  }

  let outCapacity = 65536;
  let outBuf = Buffer.allocUnsafe(outCapacity);
  let outLen = 0;

  function ensureOut(additional) {
    if (outLen + additional > outCapacity) {
      outCapacity = Math.max(outCapacity * 2, outLen + additional + 65536);
      const newBuf = Buffer.allocUnsafe(outCapacity);
      outBuf.copy(newBuf, 0, 0, outLen);
      outBuf = newBuf;
    }
  }

  let strippedLen = 0;
  let bad = 0;
  let c0 = 0, c1 = 0;
  let hasC0 = false, hasC1 = false;
  let headVal = 0;
  let bodyRem = 0;
  let bodyPos = 0;
  let crPending = false;

  function emitCandidate() {
    let prefixCode1 = 88;
    let prefixCode2 = 88;

    if (hasC0 && hasC1) {
      prefixCode1 = c0;
      prefixCode2 = c1;
    }

    let isValid = 0;
    if (bad === 0 && strippedLen >= 15 && strippedLen <= 34) {
      if ((bodyRem * 27 + headVal) % 97 === 1) {
        isValid = 1;
      }
    }

    ensureOut(13);
    outBuf[outLen++] = prefixCode1;
    outBuf[outLen++] = prefixCode2;
    if (isValid) {
      VALID_STR.copy(outBuf, outLen);
      outLen += 7;
    } else {
      INVALID_STR.copy(outBuf, outLen);
      outLen += 9;
    }

    strippedLen = 0;
    bad = 0;
    hasC0 = false;
    hasC1 = false;
    headVal = 0;
    bodyRem = 0;
    bodyPos = 0;
  }

  let i = offset;
  while (i < len) {
    const b = buf[i++];

    if (crPending) {
      if (b === 10) {
        crPending = false;
        emitCandidate();
        continue;
      } else {
        strippedLen++;
        bad = 1;
        if (strippedLen === 1) { c0 = 13; hasC0 = true; }
        else if (strippedLen === 2) { c1 = 13; hasC1 = true; }
        crPending = false;
      }
    }

    if (b === 10) {
      emitCandidate();
      continue;
    }

    if (b === 13) {
      crPending = true;
      continue;
    }

    if (b === 32) {
      continue;
    }

    const info = LOOKUP[b];
    const type = info >>> 24;
    const val = (info >>> 16) & 0xFF;

    strippedLen++;

    if (strippedLen === 1) {
      if (type === 2) {
        c0 = b & ~32;
        hasC0 = true;
        headVal = val;
      } else {
        bad = 1;
      }
    } else if (strippedLen === 2) {
      if (type === 2) {
        c1 = b & ~32;
        hasC1 = true;
        headVal = headVal * 100 + val;
      } else {
        bad = 1;
      }
    } else if (strippedLen === 3 || strippedLen === 4) {
      if (type === 1) {
        headVal = headVal * 10 + val;
      } else {
        bad = 1;
      }
    } else {
      if (type === 1) {
        bodyRem = bodyRem * 10 + val;
      } else if (type === 2) {
        bodyRem = bodyRem * 100 + val;
      } else {
        bad = 1;
      }
      bodyPos++;
      if ((bodyPos & 1) === 0) {
        bodyRem %= 97;
      }
    }
  }

  if (crPending) {
    strippedLen++;
    bad = 1;
    if (strippedLen === 1) { c0 = 13; hasC0 = true; }
    else if (strippedLen === 2) { c1 = 13; hasC1 = true; }
  }

  const endedWithNewline = (len > 0 && buf[len - 1] === 10);
  const hadBOMOnly = (offset === 3 && len === 3);

  if (!endedWithNewline && len > offset && !hadBOMOnly) {
    emitCandidate();
  }

  return outBuf.subarray(0, outLen);
}

function run() {
  const inputDirEnv = process.env.MAKEFUN_INPUT_DIR;
  const outputDirEnv = process.env.MAKEFUN_OUTPUT_DIR;

  const inputDir = (inputDirEnv && inputDirEnv !== '') ? inputDirEnv : '/input';
  const outputDir = (outputDirEnv && outputDirEnv !== '') ? outputDirEnv : '/output';

  let useStdin = false;
  let entries = [];

  try {
    const stat = fs.statSync(inputDir);
    if (!stat.isDirectory()) {
      useStdin = true;
    } else {
      const rawEntries = fs.readdirSync(inputDir, { withFileTypes: true });
      for (const entry of rawEntries) {
        const name = entry.name;
        if (name.endsWith('.in')) {
          const fullPath = path.join(inputDir, name);
          try {
            const entryStat = fs.statSync(fullPath);
            if (entryStat.isFile()) {
              entries.push({ name, fullPath });
            }
          } catch {}
        }
      }
      if (entries.length === 0) {
        useStdin = true;
      }
    }
  } catch {
    useStdin = true;
  }

  if (useStdin) {
    try {
      const inputBuf = fs.readFileSync(0);
      const outputBuf = processBuffer(inputBuf);
      fs.writeSync(1, outputBuf);
    } catch {}
    return;
  }

  try {
    fs.mkdirSync(outputDir, { recursive: true });
  } catch {}

  for (const entry of entries) {
    try {
      const inputBuf = fs.readFileSync(entry.fullPath);
      const outputBuf = processBuffer(inputBuf);
      const outName = entry.name.slice(0, -3) + '.out';
      const outPath = path.join(outputDir, outName);
      fs.writeFileSync(outPath, outputBuf);
    } catch {}
  }
}

run();
