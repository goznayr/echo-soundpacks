const encoder = new TextEncoder();
const decoder = new TextDecoder();

function put(block: Uint8Array, offset: number, length: number, text: string) {
  const encoded = encoder.encode(text);
  if (encoded.length > length) throw new Error(`tar: "${text}" does not fit`);
  block.set(encoded, offset);
}

function readString(block: Uint8Array, offset: number, length: number): string {
  const slice = block.subarray(offset, offset + length);
  const z = slice.indexOf(0);
  return decoder.decode(z < 0 ? slice : slice.subarray(0, z));
}

function readOctal(block: Uint8Array, offset: number, length: number): number {
  const text = readString(block, offset, length).trim();
  return /^[0-7]*$/.test(text) ? parseInt(text || "0", 8) : NaN;
}

function checksum(block: Uint8Array): number {
  let n = 0;
  for (let i = 0; i < 512; i++) n += i >= 148 && i < 156 ? 32 : block[i];
  return n;
}

function header(path: string, size: number, mtime: number): Uint8Array {
  const block = new Uint8Array(512);
  put(block, 0, 100, path);
  put(block, 100, 8, "0000644");
  put(block, 108, 8, "0000000");
  put(block, 116, 8, "0000000");
  put(block, 124, 12, size.toString(8).padStart(11, "0"));
  put(block, 136, 12, mtime.toString(8).padStart(11, "0"));
  block[156] = 48;
  put(block, 257, 6, "ustar");
  put(block, 263, 2, "00");
  put(block, 148, 8, checksum(block).toString(8).padStart(6, "0") + "\0 ");
  return block;
}

export type TarFile = { path: string; bytes: Uint8Array };

export function writeUstar(files: TarFile[], mtime = Math.floor(Date.now() / 1000)): Uint8Array {
  const parts: Uint8Array[] = [];
  for (const file of files) {
    parts.push(header(file.path, file.bytes.length, mtime));
    parts.push(file.bytes);
    const pad = (512 - (file.bytes.length % 512)) % 512;
    if (pad) parts.push(new Uint8Array(pad));
  }
  parts.push(new Uint8Array(1024));
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

export type TarEntry = { path: string; bytes: Uint8Array };

export function readUstar(buffer: Uint8Array): TarEntry[] {
  const entries: TarEntry[] = [];
  let offset = 0;
  while (offset + 512 <= buffer.length) {
    const block = buffer.subarray(offset, offset + 512);
    if (block.every((b) => b === 0)) break;
    const size = readOctal(block, 124, 12);
    const type = block[156] ? String.fromCharCode(block[156]) : "0";
    if (readOctal(block, 148, 8) !== checksum(block) || !Number.isSafeInteger(size)) {
      throw new Error("not a tar file, or a damaged one");
    }
    const data = offset + 512;
    if (data + size > buffer.length) throw new Error("the file is cut short");
    if (type === "0" || type === "\0" || type === "7") {
      const prefix = readString(block, 257, 6) === "ustar" ? readString(block, 345, 155) : "";
      const name = readString(block, 0, 100);
      const path = (prefix ? `${prefix}/` : "") + name;
      entries.push({ path: path.replace(/^(\.?\/)+/, ""), bytes: buffer.subarray(data, data + size) });
    }
    offset = data + Math.ceil(size / 512) * 512;
  }
  return entries;
}
