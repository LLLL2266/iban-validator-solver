import fs from 'node:fs';
import path from 'node:path';

function validateIban(line) {
  let stripped = '';
  for (let i = 0; i < line.length; i++) {
    const c = line.charCodeAt(i);
    if (c !== 32) {
      stripped += line[i];
    }
  }

  let prefix = 'XX';
  if (stripped.length >= 2) {
    const c0 = stripped.charCodeAt(0);
    const c1 = stripped.charCodeAt(1);
    const isLetter0 = (c0 >= 65 && c0 <= 90) || (c0 >= 97 && c0 <= 122);
    const isLetter1 = (c1 >= 65 && c1 <= 90) || (c1 >= 97 && c1 <= 122);
    if (isLetter0 && isLetter1) {
      prefix = String.fromCharCode(
        c0 >= 97 ? c0 - 32 : c0,
        c1 >= 97 ? c1 - 32 : c1
      );
    }
  }

  const len = stripped.length;
  if (len < 15 || len > 34) {
    return prefix + ' INVALID';
  }

  const c0 = stripped.charCodeAt(0);
  const c1 = stripped.charCodeAt(1);
  const isLetter0 = (c0 >= 65 && c0 <= 90) || (c0 >= 97 && c0 <= 122);
  const isLetter1 = (c1 >= 65 && c1 <= 90) || (c1 >= 97 && c1 <= 122);
  if (!isLetter0 || !isLetter1) {
    return prefix + ' INVALID';
  }

  const c2 = stripped.charCodeAt(2);
  const c3 = stripped.charCodeAt(3);
  if (c2 < 48 || c2 > 57 || c3 < 48 || c3 > 57) {
    return prefix + ' INVALID';
  }

  for (let i = 0; i < len; i++) {
    const code = stripped.charCodeAt(i);
    if (code > 127) return prefix + ' INVALID';
    const isUp = code >= 65 && code <= 90;
    const isLo = code >= 97 && code <= 122;
    const isDi = code >= 48 && code <= 57;
    if (!isUp && !isLo && !isDi) {
      return prefix + ' INVALID';
    }
  }

  const rearranged = stripped.slice(4) + stripped.slice(0, 4);
  let numParts = '';
  for (let i = 0; i < rearranged.length; i++) {
    const code = rearranged.charCodeAt(i);
    if (code >= 65 && code <= 90) {
      numParts += (code - 55);
    } else if (code >= 97 && code <= 122) {
      numParts += (code - 87);
    } else {
      numParts += rearranged[i];
    }
  }

  try {
    if (BigInt(numParts) % 97n === 1n) {
      return prefix + ' VALID';
    }
  } catch (e) {}

  return prefix + ' INVALID';
}

function processContent(inputBuf) {
  let text = inputBuf.toString('utf8');

  if (text.charCodeAt(0) === 0xFEFF) {
    text = text.slice(1);
  }

  if (text.length === 0) {
    return '';
  }

  const lines = [];
  let currentLine = '';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '\n') {
      if (currentLine.endsWith('\r')) {
        currentLine = currentLine.slice(0, -1);
      }
      lines.push(validateIban(currentLine));
      currentLine = '';
    } else {
      currentLine += ch;
    }
  }
  if (currentLine.length > 0) {
    if (currentLine === '\r') {
      currentLine = '';
    }
    lines.push(validateIban(currentLine));
  }

  return lines.join('\n') + (lines.length > 0 ? '\n' : '');
}

function main() {
  const inputDir = process.env.MAKEFUN_INPUT_DIR || '/input';
  const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

  let useFileMode = false;
  let qualifyingFiles = [];

  try {
    const stat = fs.lstatSync(inputDir);
    if (stat.isDirectory()) {
      const entries = fs.readdirSync(inputDir, { withFileTypes: true });
      for (const entry of entries) {
        const name = entry.name;
        if (name.endsWith('.in') && !name.endsWith(' .in')) {
          const fullPath = path.join(inputDir, name);
          try {
            const targetStat = fs.statSync(fullPath);
            if (targetStat.isFile()) {
              qualifyingFiles.push(name);
            }
          } catch (e) {}
        }
      }
      if (qualifyingFiles.length > 0) {
        useFileMode = true;
      }
    }
  } catch (e) {}

  if (useFileMode) {
    fs.mkdirSync(outputDir, { recursive: true });
    // Pre-read and prepare all task metadata before performing any writes
    const tasks = qualifyingFiles.map(name => {
      const inPath = path.join(inputDir, name);
      const outName = name.slice(0, -3) + '.out';
      const outPath = path.join(outputDir, outName);
      const content = fs.readFileSync(inPath);
      return { outPath, content };
    });

    for (const task of tasks) {
      const outputText = processContent(task.content);
      fs.writeFileSync(task.outPath, outputText, 'utf8');
    }
  } else {
    let totalLen = 0;
    const chunks = [];
    process.stdin.on('data', chunk => {
      chunks.push(chunk);
      totalLen += chunk.length;
    });
    process.stdin.on('end', () => {
      const inputBuf = Buffer.concat(chunks, totalLen);
      const outputText = processContent(inputBuf);
      process.stdout.write(outputText);
    });
  }
}

main();
