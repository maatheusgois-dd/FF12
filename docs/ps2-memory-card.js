// SPDX-License-Identifier: GPL-3.0-or-later
// PS2 filesystem/ECC logic adapted from PCSX2/myMCpp and public PS2 format documentation.
"use strict";

// Browser-side reader/writer for standard PS2 memory card images. The file
// system layout follows the public PS2 memory-card format research used by
// myMC and PCSX2/myMCpp. Only changed data pages are rewritten on export.
(function (global) {
  const PAGE_SIZE = 512;
  const CLUSTER_SIZE = 1024;
  const ECC_SPARE_SIZE = 16;
  const MAGIC = "Sony PS2 Memory Card Format ";
  const END_OF_CHAIN = 0xffffffff;
  const CHAIN_MASK = 0x7fffffff;
  const FLAG_FILE = 0x0010;
  const FLAG_DIRECTORY = 0x0020;
  const FLAG_EXISTS = 0x8000;

  function read16(bytes, offset) {
    return bytes[offset] | (bytes[offset + 1] << 8);
  }

  function read32(bytes, offset) {
    return (bytes[offset] | (bytes[offset + 1] << 8) |
      (bytes[offset + 2] << 16) | (bytes[offset + 3] << 24)) >>> 0;
  }

  function write32(bytes, offset, value) {
    bytes[offset] = value & 0xff;
    bytes[offset + 1] = (value >>> 8) & 0xff;
    bytes[offset + 2] = (value >>> 16) & 0xff;
    bytes[offset + 3] = (value >>> 24) & 0xff;
  }

  function hasMagic(bytes) {
    if (!bytes || bytes.length < MAGIC.length) return false;
    for (let i = 0; i < MAGIC.length; i += 1) {
      if (bytes[i] !== MAGIC.charCodeAt(i)) return false;
    }
    return true;
  }

  function parity(value) {
    value ^= value >>> 1;
    value ^= value >>> 2;
    value ^= value >>> 4;
    return value & 1;
  }

  const parityTable = Uint8Array.from({ length: 256 }, (_, value) => parity(value));
  const columnParityMasks = Uint8Array.from({ length: 256 }, (_, value) => {
    const masks = [0x55, 0x33, 0x0f, 0x00, 0xaa, 0xcc, 0xf0];
    let mask = 0;
    for (let i = 0; i < masks.length; i += 1) {
      mask |= parityTable[value & masks[i]] << i;
    }
    return mask;
  });

  function calculateEcc(chunk) {
    let column = 0x77;
    let line0 = 0x7f;
    let line1 = 0x7f;
    for (let i = 0; i < 128; i += 1) {
      const value = chunk[i];
      column ^= columnParityMasks[value];
      if (parityTable[value]) {
        line0 ^= ~i;
        line1 ^= i;
      }
    }
    return [column, line0 & 0x7f, line1 & 0xff];
  }

  function popCount(value) {
    let count = 0;
    while (value) {
      value &= value - 1;
      count += 1;
    }
    return count;
  }

  function decodeEccChunk(data, ecc) {
    const calculated = calculateEcc(data);
    if (calculated[0] === ecc[0] && calculated[1] === ecc[1] && calculated[2] === ecc[2]) return;

    const columnDiff = (calculated[0] ^ ecc[0]) & 0x77;
    const line0Diff = (calculated[1] ^ ecc[1]) & 0x7f;
    const line1Diff = (calculated[2] ^ ecc[2]) & 0x7f;
    const lineComplement = line0Diff ^ line1Diff;
    const columnComplement = (columnDiff >>> 4) ^ (columnDiff & 0x07);

    if (lineComplement === 0x7f && columnComplement === 0x07 && line1Diff < data.length) {
      data[line1Diff] ^= 1 << (columnDiff >>> 4);
      return;
    }

    const parityErrorCount = popCount(lineComplement) + popCount(columnComplement);
    if ((columnDiff === 0 && line0Diff === 0 && line1Diff === 0) || parityErrorCount === 1) return;
    throw new Error("This memory card has an uncorrectable ECC error. No data was changed.");
  }

  function encodeEccPage(data, spare) {
    for (let chunk = 0; chunk < 4; chunk += 1) {
      const pageChunk = data.subarray(chunk * 128, (chunk + 1) * 128);
      const ecc = calculateEcc(pageChunk);
      spare[chunk * 3] = ecc[0];
      spare[chunk * 3 + 1] = ecc[1];
      spare[chunk * 3 + 2] = ecc[2];
    }
  }

  function decodeName(bytes) {
    let end = bytes.indexOf(0);
    if (end < 0) end = bytes.length;
    const nameBytes = bytes.subarray(0, end);
    try {
      return new TextDecoder("shift_jis").decode(nameBytes);
    } catch (_error) {
      return new TextDecoder().decode(nameBytes);
    }
  }

  function parseDirectoryEntry(bytes, offset) {
    const nameBytes = bytes.subarray(offset + 64, offset + 512);
    return {
      raw: bytes.slice(offset, offset + 512),
      mode: read16(bytes, offset),
      length: read32(bytes, offset + 4),
      cluster: read32(bytes, offset + 16),
      name: decodeName(nameBytes)
    };
  }

  function crc32(bytes, start, end) {
    let crc = 0xffffffff;
    for (let i = start; i < end; i += 1) {
      crc ^= bytes[i];
      for (let bit = 0; bit < 8; bit += 1) {
        crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
      }
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function isFfxiiData(bytes) {
    if (bytes.length < 0x2ca0 || read32(bytes, 4) !== 1) return false;
    const stored = read32(bytes, 0);
    return stored === read32(bytes, bytes.length - 8) &&
      stored === crc32(bytes, 8, bytes.length - 8);
  }

  function makePsuEntry(target, offset, source, mode, length, name) {
    if (source && source.raw) {
      target.set(source.raw, offset);
      target[offset] = mode & 0xff;
      target[offset + 1] = (mode >>> 8) & 0xff;
      target[offset + 4] = length & 0xff;
      target[offset + 5] = (length >>> 8) & 0xff;
      target[offset + 6] = (length >>> 16) & 0xff;
      target[offset + 7] = (length >>> 24) & 0xff;
    } else {
      target[offset] = mode & 0xff;
      target[offset + 1] = (mode >>> 8) & 0xff;
      target[offset + 4] = length & 0xff;
      target[offset + 5] = (length >>> 8) & 0xff;
      target[offset + 6] = (length >>> 16) & 0xff;
      target[offset + 7] = (length >>> 24) & 0xff;
    }
    const encodedName = new TextEncoder().encode(name);
    target.set(encodedName.subarray(0, 448), offset + 64);
  }

  function MemoryCard(rawBytes) {
    this.rawBytes = rawBytes.slice();
    this.pageSize = PAGE_SIZE;
    this.pagesPerCluster = 0;
    this.clustersPerCard = 0;
    this.allocOffset = 0;
    this.allocEnd = 0;
    this.rootCluster = 0;
    this.withEcc = false;
    this.pageCount = 0;
    this.rawPageSize = PAGE_SIZE;
    this.data = null;
    this.baseData = null;
    this.fat = null;
    this.records = [];
    this.modified = false;
    this._parse();
  }

  MemoryCard.prototype._cluster = function (cluster) {
    const offset = cluster * CLUSTER_SIZE;
    if (!Number.isInteger(cluster) || cluster < 0 || offset + CLUSTER_SIZE > this.data.length) {
      throw new Error("Memory card FAT points outside the image.");
    }
    return this.data.subarray(offset, offset + CLUSTER_SIZE);
  };

  MemoryCard.prototype._parse = function () {
    const raw = this.rawBytes;
    if (!hasMagic(raw)) throw new Error("The file is not a PS2 memory card image.");
    const pageSize = read16(raw, 0x28);
    this.pagesPerCluster = read16(raw, 0x2a);
    this.clustersPerCard = read32(raw, 0x30);
    this.allocOffset = read32(raw, 0x34);
    this.allocEnd = read32(raw, 0x38);
    this.rootCluster = read32(raw, 0x3c);
    if (pageSize !== PAGE_SIZE || this.pagesPerCluster !== 2 || !this.clustersPerCard ||
        !this.allocOffset || !this.allocEnd || this.allocEnd > this.clustersPerCard ||
        this.rootCluster >= this.allocEnd) {
      throw new Error("Unsupported or invalid PS2 card geometry. This editor supports standard 512-byte page cards.");
    }

    this.pageCount = this.clustersPerCard * this.pagesPerCluster;
    const rawPageSize = raw.length / this.pageCount;
    if (!Number.isInteger(rawPageSize) || (rawPageSize !== PAGE_SIZE && rawPageSize !== PAGE_SIZE + ECC_SPARE_SIZE)) {
      throw new Error("Unsupported memory card image size. Open a standard raw .ps2, .mcd, or .mc2 card image.");
    }
    this.rawPageSize = rawPageSize;
    this.withEcc = rawPageSize > PAGE_SIZE;
    this.data = new Uint8Array(this.pageCount * PAGE_SIZE);

    for (let page = 0; page < this.pageCount; page += 1) {
      const sourceOffset = page * this.rawPageSize;
      const target = this.data.subarray(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
      target.set(raw.subarray(sourceOffset, sourceOffset + PAGE_SIZE));
      if (this.withEcc) {
        const spare = raw.subarray(sourceOffset + PAGE_SIZE, sourceOffset + this.rawPageSize);
        for (let chunk = 0; chunk < 4; chunk += 1) {
          decodeEccChunk(target.subarray(chunk * 128, (chunk + 1) * 128),
            spare.subarray(chunk * 3, chunk * 3 + 3));
        }
      }
    }

    this.fat = new Uint32Array(this.allocEnd);
    this.fat.fill(CHAIN_MASK);
    const entriesPerCluster = CLUSTER_SIZE / 4;
    let fatEntry = 0;
    for (let i = 0; i < 32 && fatEntry < this.fat.length; i += 1) {
      const ifc = read32(this.data, 0x50 + i * 4);
      if (ifc === 0 || ifc === END_OF_CHAIN) continue;
      const indirect = this._cluster(ifc);
      for (let j = 0; j < entriesPerCluster && fatEntry < this.fat.length; j += 1) {
        const fatCluster = read32(indirect, j * 4);
        if (fatCluster === 0 || fatCluster === END_OF_CHAIN) continue;
        const table = this._cluster(fatCluster);
        for (let k = 0; k < entriesPerCluster && fatEntry < this.fat.length; k += 1) {
          this.fat[fatEntry] = read32(table, k * 4);
          fatEntry += 1;
        }
      }
    }
    if (fatEntry < Math.min(this.allocEnd, 256)) {
      throw new Error("The memory card FAT is incomplete or damaged.");
    }
    this.baseData = this.data.slice();
    const root = this.readDirectory(this.rootCluster);
    if (root.length < 2 || root[0].name !== "." || root[1].name !== ".." ||
        !(root[0].mode & FLAG_DIRECTORY) || !(root[1].mode & FLAG_DIRECTORY)) {
      throw new Error("The memory card root directory is invalid or damaged.");
    }
  };

  MemoryCard.prototype._chain = function (start) {
    if (start === END_OF_CHAIN || start === CHAIN_MASK) return [];
    if (!Number.isInteger(start) || start < 0 || start >= this.fat.length) {
      throw new Error("A memory card file points to an invalid FAT cluster.");
    }
    const result = [];
    const seen = new Set();
    let current = start;
    while (result.length <= this.allocEnd) {
      if (current >= this.fat.length || seen.has(current)) {
        throw new Error("A memory card FAT chain is damaged or loops back on itself.");
      }
      seen.add(current);
      result.push(current);
      const next = this.fat[current] & CHAIN_MASK;
      if (next === CHAIN_MASK) return result;
      current = next;
    }
    throw new Error("A memory card FAT chain exceeds the supported size.");
  };

  MemoryCard.prototype.readDirectory = function (startCluster) {
    const entries = [];
    const chain = this._chain(startCluster);
    for (const relativeCluster of chain) {
      const cluster = this._cluster(relativeCluster + this.allocOffset);
      for (let offset = 0; offset < CLUSTER_SIZE; offset += 512) {
        const entry = parseDirectoryEntry(cluster, offset);
        if ((entry.mode & FLAG_EXISTS) && entry.name) entries.push(entry);
      }
    }
    return entries;
  };

  MemoryCard.prototype.readFile = function (entry) {
    if (!(entry.mode & FLAG_FILE)) throw new Error("A directory cannot be read as a save file.");
    if (entry.length > this.allocEnd * CLUSTER_SIZE) throw new Error("The file length exceeds this card's capacity.");
    if (entry.length === 0) return new Uint8Array(0);
    const chain = this._chain(entry.cluster);
    const needed = Math.ceil(entry.length / CLUSTER_SIZE);
    if (chain.length < needed) throw new Error("A save file's FAT chain ends before the stored file length.");
    const result = new Uint8Array(entry.length);
    let cursor = 0;
    for (let i = 0; i < needed; i += 1) {
      const cluster = this._cluster(chain[i] + this.allocOffset);
      const amount = Math.min(CLUSTER_SIZE, entry.length - cursor);
      result.set(cluster.subarray(0, amount), cursor);
      cursor += amount;
    }
    return result;
  };

  MemoryCard.prototype.findFfxiiSaves = function () {
    const saves = [];
    const visited = new Set();
    const queue = this.readDirectory(this.rootCluster)
      .filter((entry) => (entry.mode & FLAG_DIRECTORY) && entry.name !== "." && entry.name !== "..");
    while (queue.length && visited.size < 2048) {
      const directory = queue.shift();
      if (visited.has(directory.cluster)) continue;
      visited.add(directory.cluster);
      let children;
      try {
        children = this.readDirectory(directory.cluster);
      } catch (_error) {
        continue;
      }
      const gameFile = children.find((entry) => (entry.mode & FLAG_FILE) && entry.name.startsWith("BASLUS-20963"));
      if (gameFile) {
        let gameData;
        try {
          gameData = this.readFile(gameFile);
        } catch (_error) {
          gameData = null;
        }
        if (gameData && gameData.length >= 0x2ca0) {
          saves.push({
            folderName: directory.name,
            folderPath: "/" + directory.name,
            directory: directory,
            entries: children.filter((entry) => (entry.mode & FLAG_FILE)),
            gameEntry: gameFile,
            gameData: gameData,
            validChecksum: isFfxiiData(gameData)
          });
        }
      }
      for (const child of children) {
        if ((child.mode & FLAG_DIRECTORY) && child.name !== "." && child.name !== ".." && !visited.has(child.cluster)) {
          queue.push(child);
        }
      }
    }
    return saves;
  };

  MemoryCard.prototype.createPsuArchive = function (record) {
    const files = record.entries;
    const rootLength = files.length + 2;
    let totalSize = 3 * 512;
    for (const entry of files) totalSize += 512 + Math.ceil(entry.length / CLUSTER_SIZE) * CLUSTER_SIZE;
    const bytes = new Uint8Array(totalSize);
    makePsuEntry(bytes, 0, record.directory, FLAG_DIRECTORY | FLAG_EXISTS | 0x0007, rootLength, record.gameEntry.name);
    makePsuEntry(bytes, 512, null, FLAG_DIRECTORY | FLAG_EXISTS | 0x0007, 0, ".");
    makePsuEntry(bytes, 1024, null, FLAG_DIRECTORY | FLAG_EXISTS | 0x0007, 0, "..");
    const archiveFiles = [];
    let cursor = 1536;
    for (const entry of files) {
      makePsuEntry(bytes, cursor, entry, entry.mode, entry.length, entry.name);
      const dataOffset = cursor + 512;
      const data = this.readFile(entry);
      bytes.set(data, dataOffset);
      archiveFiles.push({ name: entry.name, size: entry.length, entryOffset: cursor, dataOffset: dataOffset, sourceEntry: entry });
      cursor = dataOffset + Math.ceil(entry.length / CLUSTER_SIZE) * CLUSTER_SIZE;
    }
    return { bytes: bytes, archive: { root: { name: record.gameEntry.name, length: rootLength }, files: archiveFiles } };
  };

  MemoryCard.prototype.writeFile = function (entry, bytes) {
    if (bytes.length !== entry.length) throw new Error("Direct card editing cannot change a save file's size.");
    const chain = this._chain(entry.cluster);
    const needed = Math.ceil(bytes.length / CLUSTER_SIZE);
    if (chain.length < needed) throw new Error("There is not enough valid space in this file's FAT chain.");
    let cursor = 0;
    for (let i = 0; i < needed; i += 1) {
      const diskOffset = (chain[i] + this.allocOffset) * CLUSTER_SIZE;
      const amount = Math.min(CLUSTER_SIZE, bytes.length - cursor);
      this.data.set(bytes.subarray(cursor, cursor + amount), diskOffset);
      cursor += amount;
    }
    this.modified = true;
  };

  MemoryCard.prototype.exportImage = function () {
    const output = this.rawBytes.slice();
    for (let page = 0; page < this.pageCount; page += 1) {
      const logicalOffset = page * PAGE_SIZE;
      const before = this.baseData.subarray(logicalOffset, logicalOffset + PAGE_SIZE);
      const after = this.data.subarray(logicalOffset, logicalOffset + PAGE_SIZE);
      let changed = false;
      for (let i = 0; i < PAGE_SIZE; i += 1) {
        if (before[i] !== after[i]) {
          changed = true;
          break;
        }
      }
      if (!changed) continue;
      const rawOffset = page * this.rawPageSize;
      output.set(after, rawOffset);
      if (this.withEcc) {
        const spare = output.subarray(rawOffset + PAGE_SIZE, rawOffset + this.rawPageSize);
        encodeEccPage(after, spare);
      }
    }
    return output;
  };

  MemoryCard.prototype.acceptExport = function (bytes) {
    this.rawBytes = bytes.slice();
    this.baseData = this.data.slice();
    this.modified = false;
  };

  MemoryCard.prototype.getInfo = function () {
    let freeClusters = 0;
    for (let i = 0; i < this.allocEnd; i += 1) {
      if (this.fat[i] === CHAIN_MASK || this.fat[i] === 0) freeClusters += 1;
    }
    return {
      imageSize: this.rawBytes.length,
      capacityBytes: this.pageCount * PAGE_SIZE,
      freeClusters: freeClusters,
      freeBytes: freeClusters * CLUSTER_SIZE,
      withEcc: this.withEcc,
      pageSize: PAGE_SIZE,
      clusters: this.clustersPerCard
    };
  };

  global.PS2MemoryCard = {
    isMemoryCard: hasMagic,
    parse: function (bytes) { return new MemoryCard(bytes); },
    crc32: crc32,
    isFfxiiData: isFfxiiData
  };
})(window);
