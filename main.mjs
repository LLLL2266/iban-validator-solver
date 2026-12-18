import fs from 'node:fs';

const MUL = new Uint8Array(256);
const ADD = new Int8Array(256);

for (let i = 0; i < 256; i++) {
  MUL[i] = 0;
  ADD[i] = 0;
}

for (let i = 48; i <= 57; i++) {
  MUL[i] = 10;
  ADD[i] = i - 48;
}

for (let i = 65; i <= 90; i++) {
  MUL[i] = 100;
  ADD[i] = i - 55;
}

for (let i = 97; i <= 122; i++) {
  MUL[i] = 100;
  ADD[i] = i - 87;
}

function processBuffer(inputBuf) {
  let len = inputBuf.length;
  let start = 0;
  if (len >= 3 && inputBuf[0] === 0xEF && inputBuf[1] === 0xBB && inputBuf[2] === 0xBF) {
    start = 3;
  }

  let outCap = len > 8192 ? len : 8192;
  let outBuf = Buffer.allocUnsafe(outCap);
  let o = 0;

  let count = 0;
  let bad = 0;
  let rem = 0;
  let h0 = 0, h1 = 0, h2 = 0, h3 = 0;
  let hasFirst = 0;
  let hasSecond = 0;
  let firstIsLetter = 0;
  let secondIsLetter = 0;

  for (let i = start; i < len; i++) {
    let b = inputBuf[i];

    if (b === 10) {
      let valid = 0;
      if (!bad && count >= 15 && count <= 34) {
        let finalRem = rem;
        if (count & 1) {
          finalRem = finalRem % 97;
        }
        let headVal = (((h0 * 100 + h1) * 10) + h2) * 10 + h3;
        if (((finalRem * 27) + headVal) % 97 === 1) {
          valid = 1;
        }
      }

      if (o + 13 > outBuf.length) {
        let newCap = outBuf.length * 2;
        while (o + 13 > newCap) newCap *= 2;
        let newBuf = Buffer.allocUnsafe(newCap);
        outBuf.copy(newBuf, 0, 0, o);
        outBuf = newBuf;
      }

      if (hasFirst && hasSecond && firstIsLetter && secondIsLetter) {
        outBuf[o++] = firstIsLetter;
        outBuf[o++] = secondIsLetter;
      } else {
        outBuf[o++] = 88;
        outBuf[o++] = 88;
      }
      outBuf[o++] = 32;

      if (valid) {
        outBuf[o++] = 86;
        outBuf[o++] = 65;
        outBuf[o++] = 76;
        outBuf[o++] = 73;
        outBuf[o++] = 68;
      } else {
        outBuf[o++] = 73;
        outBuf[o++] = 78;
        outBuf[o++] = 86;
        outBuf[o++] = 65;
        outBuf[o++] = 76;
        outBuf[o++] = 73;
        outBuf[o++] = 68;
      }
      outBuf[o++] = 10;

      count = 0;
      bad = 0;
      rem = 0;
      hasFirst = 0;
      hasSecond = 0;
      firstIsLetter = 0;
      secondIsLetter = 0;
      h0 = h1 = h2 = h3 = 0;
    } else if (b === 13 || b === 32) {
      // CR or Space ignored
    } else {
      let m = MUL[b];
      if (m && count >= 4) {
        rem = rem * m + ADD[b];
        if (count & 1) {
          rem %= 97;
        }
      } else if (count === 0) {
        let isLet = (b >= 65 && b <= 90) || (b >= 97 && b <= 122);
        if (isLet) {
          hasFirst = 1;
          firstIsLetter = b >= 97 ? b - 32 : b;
          h0 = firstIsLetter - 55;
        } else {
          bad = 1;
        }
      } else if (count === 1) {
        let isLet = (b >= 65 && b <= 90) || (b >= 97 && b <= 122);
        if (isLet) {
          hasSecond = 1;
          secondIsLetter = b >= 97 ? b - 32 : b;
          h1 = secondIsLetter - 55;
        } else {
          bad = 1;
        }
      } else if (count === 2) {
        let isDig = b >= 48 && b <= 57;
        if (isDig) {
          h2 = b - 48;
        } else {
          bad = 1;
        }
      } else if (count === 3) {
        let isDig = b >= 48 && b <= 57;
        if (isDig) {
          h3 = b - 48;
        } else {
          bad = 1;
        }
      } else {
        bad = 1;
      }
      count++;
    }
  }

  if (len > start && inputBuf[len - 1] !== 10) {
    let valid = 0;
    if (!bad && count >= 15 && count <= 34) {
      let finalRem = rem;
      if (count & 1) {
        finalRem = finalRem % 97;
      }
      let headVal = (((h0 * 100 + h1) * 10) + h2) * 10 + h3;
      if (((finalRem * 27) + headVal) % 97 === 1) {
        valid = 1;
      }
    }

    if (o + 13 > outBuf.length) {
      let newCap = outBuf.length * 2;
      while (o + 13 > newCap) newCap *= 2;
      let newBuf = Buffer.allocUnsafe(newCap);
      outBuf.copy(newBuf, 0, 0, o);
      outBuf = newBuf;
    }

    if (hasFirst && hasSecond && firstIsLetter && secondIsLetter) {
      outBuf[o++] = firstIsLetter;
      outBuf[o++] = secondIsLetter;
    } else {
      outBuf[o++] = 88;
      outBuf[o++] = 88;
    }
    outBuf[o++] = 32;

    if (valid) {
      outBuf[o++] = 86;
      outBuf[o++] = 65;
      outBuf[o++] = 76;
      outBuf[o++] = 73;
      outBuf[o++] = 68;
    } else {
      outBuf[o++] = 73;
      outBuf[o++] = 78;
      outBuf[o++] = 86;
      outBuf[o++] = 65;
      outBuf[o++] = 76;
      outBuf[o++] = 73;
      outBuf[o++] = 68;
    }
    outBuf[o++] = 10;
  }

  return outBuf.subarray(0, o);
}

const inputDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

let entries = [];
try {
  entries = fs.readdirSync(inputDir, { withFileTypes: true });
} catch (e) {}

let validFiles = [];
for (let i = 0; i < entries.length; i++) {
  let entry = entries[i];
  if (entry.name.endsWith('.in')) {
    try {
      let st = fs.statSync(inputDir + '/' + entry.name);
      if (st.isFile()) {
        validFiles.push(entry.name);
      }
    } catch (e) {}
  }
}

if (validFiles.length > 0) {
  try {
    fs.mkdirSync(outputDir, { recursive: true });
  } catch (e) {}

  for (let i = 0; i < validFiles.length; i++) {
    let name = validFiles[i];
    let inPath = inputDir + '/' + name;
    let outPath = outputDir + '/' + name.slice(0, -3) + '.out';
    let inputBuf = fs.readFileSync(inPath);
    let outputBuf = processBuffer(inputBuf);
    fs.writeFileSync(outPath, outputBuf);
  }
} else {
  let inputBuf = fs.readFileSync(0);
  let outputBuf = processBuffer(inputBuf);
  fs.writeFileSync(1, outputBuf);
}
