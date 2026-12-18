import * as fs from 'fs';
import * as path from 'path';

function processLines(content: string): string {
  let startIdx = 0;
  if (content.charCodeAt(0) === 0xFEFF) {
    startIdx = 1;
  }
  
  if (startIdx >= content.length) {
    return '';
  }

  let endIdx = content.length;
  if (content.endsWith('\r\n')) {
    endIdx -= 2;
  } else if (content.endsWith('\n') || content.endsWith('\r')) {
    endIdx -= 1;
  }

  const isLetter = (c: number) => (c >= 65 && c <= 90) || (c >= 97 && c <= 122);
  const isDigit = (c: number) => c >= 48 && c <= 57;

  let results: string[] = [];
  let lineStart = startIdx;

  while (lineStart <= endIdx) {
    let lineEnd = lineStart;
    while (lineEnd < endIdx) {
      const code = content.charCodeAt(lineEnd);
      if (code === 10 || code === 13) {
        break;
      }
      lineEnd++;
    }

    let stripped = '';
    let hasInvalidChars = false;
    for (let j = lineStart; j < lineEnd; j++) {
      const code = content.charCodeAt(j);
      if (code === 32) {
        continue;
      }
      if (code > 127) {
        hasInvalidChars = true;
      }
      stripped += content[j];
    }

    let prefix = 'XX';
    if (stripped.length >= 2) {
      const c0 = stripped.charCodeAt(0);
      const c1 = stripped.charCodeAt(1);
      if (isLetter(c0) && isLetter(c1)) {
        prefix = String.fromCharCode(c0 & ~32, c1 & ~32);
      }
    }

    if (hasInvalidChars || stripped.length < 15 || stripped.length > 34) {
      results.push(prefix + ' INVALID');
    } else {
      const c0 = stripped.charCodeAt(0);
      const c1 = stripped.charCodeAt(1);
      const c2 = stripped.charCodeAt(2);
      const c3 = stripped.charCodeAt(3);

      if (!isLetter(c0) || !isLetter(c1) || !isDigit(c2) || !isDigit(c3)) {
        results.push(prefix + ' INVALID');
      } else {
        let validBody = true;
        for (let j = 4; j < stripped.length; j++) {
          const c = stripped.charCodeAt(j);
          if (!isLetter(c) && !isDigit(c)) {
            validBody = false;
            break;
          }
        }

        if (!validBody) {
          results.push(prefix + ' INVALID');
        } else {
          const rearranged = stripped.slice(4) + stripped.slice(0, 4);
          let numericStr = '';
          for (let j = 0; j < rearranged.length; j++) {
            const c = rearranged.charCodeAt(j);
            if (c >= 65 && c <= 90) {
              numericStr += (c - 55).toString();
            } else if (c >= 97 && c <= 122) {
              numericStr += (c - 87).toString();
            } else {
              numericStr += rearranged[j];
            }
          }

          try {
            const bigVal = BigInt(numericStr);
            if (bigVal % 97n === 1n) {
              results.push(prefix + ' VALID');
            } else {
              results.push(prefix + ' INVALID');
            }
          } catch {
            results.push(prefix + ' INVALID');
          }
        }
      }
    }

    lineStart = lineEnd + 1;
    if (lineStart <= endIdx && content.charCodeAt(lineStart - 1) === 13 && content.charCodeAt(lineStart) === 10) {
      lineStart++;
    }
  }

  return results.join('\n') + (results.length > 0 ? '\n' : '');
}

function main() {
  const inputDir = (process.env.MAKEFUN_INPUT_DIR && process.env.MAKEFUN_INPUT_DIR.trim() !== '') ? process.env.MAKEFUN_INPUT_DIR : '/input';
  const outputDir = (process.env.MAKEFUN_OUTPUT_DIR && process.env.MAKEFUN_OUTPUT_DIR.trim() !== '') ? process.env.MAKEFUN_OUTPUT_DIR : '/output';

  let useFileMode = false;
  let filesToProcess: { inPath: string; outPath: string }[] = [];

  try {
    const stats = fs.statSync(inputDir);
    if (stats.isDirectory()) {
      const entries = fs.readdirSync(inputDir);
      for (const entry of entries) {
        if (entry.endsWith('.in') && !entry.endsWith(' .in')) {
          const inPath = path.join(inputDir, entry);
          try {
            const lstats = fs.lstatSync(inPath);
            if (lstats.isSymbolicLink() || lstats.isFile()) {
              const resolvedStats = fs.statSync(inPath);
              if (resolvedStats.isFile()) {
                const baseName = entry.slice(0, -3);
                const outName = baseName + '.out';
                const outPath = path.join(outputDir, outName);
                filesToProcess.push({ inPath, outPath });
              }
            }
          } catch {
            // Broken link or inaccessible
          }
        }
      }
      if (filesToProcess.length > 0) {
        useFileMode = true;
      }
    }
  } catch {
    // Directory doesn't exist or not accessible
  }

  if (useFileMode) {
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }
    for (const file of filesToProcess) {
      const content = fs.readFileSync(file.inPath, 'utf8');
      const outputContent = processLines(content);
      fs.writeFileSync(file.outPath, outputContent, 'utf8');
    }
  } else {
    const content = fs.readFileSync(0, 'utf8');
    const outputContent = processLines(content);
    process.stdout.write(outputContent);
  }
}

main();
