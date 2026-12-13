"use strict";

const ENTRY_SIZE = 512;
const CLUSTER_SIZE = 1024;
const MIN_ARCHIVE_SIZE = ENTRY_SIZE * 3;
const CRC_TRAILER_SIZE = 8;
const GAME_PREFIX = "BASLUS-20963";

const GLOBAL_FIELDS = [
  { id: "gil", label: "Gil", offset: 0x08, width: 4, min: 0, max: 99999999, unit: "gil" },
  { id: "steps", label: "Steps taken", offset: 0x0c, width: 4, min: 0, max: 99999999, unit: "steps" },
  { id: "hours", label: "Horas", offset: 0x18, width: 2, min: 0, max: 65535, unit: "h" },
  { id: "minutes", label: "Minutes", offset: 0x1a, width: 1, min: 0, max: 59, unit: "min" },
  { id: "seconds", label: "Seconds", offset: 0x1b, width: 1, min: 0, max: 59, unit: "s" }
];

const CHARACTER_FIELDS = [
  { id: "level", label: "Level", width: 1, min: 1, max: 99 },
  { id: "experience", label: "Experience", width: 4, min: 0, max: 9999999 },
  { id: "lp", label: "LP", width: 3, min: 0, max: 99999 },
  { id: "currentHp", label: "Current HP", width: 2, min: 0, max: 9999 },
  { id: "maxHp", label: "Max HP", width: 2, min: 0, max: 9999 },
  { id: "bonusHp", label: "Bonus HP", width: 2, min: 0, max: 9999 },
  { id: "currentMp", label: "Current MP", width: 2, min: 0, max: 999 },
  { id: "maxMp", label: "Max MP", width: 2, min: 0, max: 999 },
  { id: "bonusMp", label: "Bonus MP", width: 2, min: 0, max: 999 },
  { id: "strength", label: "Strength", width: 1, min: 0, max: 255 },
  { id: "bonusStrength", label: "Bonus strength", width: 1, min: 0, max: 255 },
  { id: "magic", label: "Magick", width: 1, min: 0, max: 255 },
  { id: "bonusMagic", label: "Bonus magick", width: 1, min: 0, max: 255 },
  { id: "vitality", label: "Vitality", width: 1, min: 0, max: 255 },
  { id: "bonusVitality", label: "Bonus vitality", width: 1, min: 0, max: 255 },
  { id: "speed", label: "Speed", width: 1, min: 0, max: 255 },
  { id: "bonusSpeed", label: "Bonus speed", width: 1, min: 0, max: 255 },
  { id: "attack", label: "Attack", width: 1, min: 0, max: 255 },
  { id: "defense", label: "Defense", width: 1, min: 0, max: 255 },
  { id: "magicResist", label: "Magick resist", width: 1, min: 0, max: 255 },
  { id: "evade", label: "Evasion", width: 1, min: 0, max: 255 }
];

const CHARACTER_GROUPS = [
  { title: "Progression", ids: ["level", "experience", "lp"] },
  { title: "Vitality", ids: ["currentHp", "maxHp", "bonusHp", "currentMp", "maxMp", "bonusMp"] },
  { title: "Stats and combat", ids: ["strength", "bonusStrength", "magic", "bonusMagic", "vitality", "bonusVitality", "speed", "bonusSpeed", "attack", "defense", "magicResist", "evade"] }
];

// Offsets for the BASLUS-20963 PS2 save. Item IDs and quantities use separate tables.
const INVENTORY_CATEGORIES = [
  { id: "consumables", label: "Consumables", listOffset: 0xbacc, slots: 64, quantityOffset: 0x68a8, itemIdBase: 0x0000, maxItemId: 0x003f, totalOffset: 0xc9b8 },
  { id: "weapons", label: "Weapons", listOffset: 0xbb4c, slots: 200, quantityOffset: 0x692a, itemIdBase: 0x1001, maxItemId: 0x10ad, totalOffset: 0xc9bc },
  { id: "armor", label: "Armor and shields", listOffset: 0xbcdc, slots: 140, quantityOffset: 0x6ab8, itemIdBase: 0x10c8, maxItemId: 0x1153, totalOffset: 0xc9c0 },
  { id: "accessories", label: "Accessories", listOffset: 0xbdf4, slots: 48, quantityOffset: 0x6bd0, itemIdBase: 0x1154, maxItemId: 0x1183, totalOffset: 0xc9c4 },
  { id: "ammo", label: "Ammunition", listOffset: 0xbe54, slots: 32, quantityOffset: 0x6c30, itemIdBase: 0x1184, maxItemId: 0x11a3, totalOffset: 0xc9c8 },
  { id: "loot", label: "Loot", listOffset: 0xc5b6, slots: 215, quantityOffset: 0x6c70, itemIdBase: 0x2000, maxItemId: 0x2113, totalOffset: 0xc9e4 }
];

const TOP_ITEM_CODES = {
  consumables: ["1500"],
  weapons: ["3510", "1810", "1710", "2210", "2910", "6110", "4110"],
  armor: ["1711", "5311", "5211", "4111", "3E11", "D710", "DA10"],
  accessories: ["6411", "8111", "7311", "6711", "6D11"],
  ammo: [],
  loot: []
};

// BASLUS-20963 save offsets, in the same order as CHARACTER_FIELDS.
const CHARACTERS = [
  { id: "vaan", name: "Vaan", offsets: [0x23c9, 0x2394, 0x2398, 0x2250, 0x222c, 0x2210, 0x2254, 0x2230, 0x2214, 0x2232, 0x221a, 0x2233, 0x221e, 0x2234, 0x2222, 0x2235, 0x2226, 0x2236, 0x2237, 0x2238, 0x223d] },
  { id: "ashe", name: "Ashe", offsets: [0x258d, 0x2558, 0x255c, 0x2414, 0x23f0, 0x23d4, 0x2418, 0x23f4, 0x23d8, 0x23f6, 0x23de, 0x23f7, 0x23e2, 0x23f8, 0x23e6, 0x23f9, 0x23ea, 0x23fa, 0x23fb, 0x23fc, 0x2401] },
  { id: "fran", name: "Fran", offsets: [0x2751, 0x271c, 0x2720, 0x25d8, 0x25b4, 0x2598, 0x25dc, 0x25b8, 0x259c, 0x25ba, 0x25a2, 0x25bb, 0x25a6, 0x25bc, 0x25aa, 0x25bd, 0x25ae, 0x25be, 0x25bf, 0x25c0, 0x25c5] },
  { id: "balthier", name: "Balthier", offsets: [0x2915, 0x28e0, 0x28e4, 0x279c, 0x2778, 0x275c, 0x27a0, 0x277c, 0x2760, 0x277e, 0x2766, 0x277f, 0x276a, 0x2780, 0x276e, 0x2781, 0x2772, 0x2782, 0x2783, 0x2784, 0x2789] },
  { id: "basch", name: "Basch", offsets: [0x2ad9, 0x2aa4, 0x2aa8, 0x2960, 0x293c, 0x2920, 0x2964, 0x2940, 0x2924, 0x2942, 0x292a, 0x2943, 0x292e, 0x2944, 0x2932, 0x2945, 0x2936, 0x2946, 0x2947, 0x2948, 0x294d] },
  { id: "penelo", name: "Penelo", offsets: [0x2c9d, 0x2c68, 0x2c6c, 0x2b24, 0x2b00, 0x2ae4, 0x2b28, 0x2b04, 0x2ae8, 0x2b06, 0x2aee, 0x2b07, 0x2af2, 0x2b08, 0x2af6, 0x2b09, 0x2afa, 0x2b0a, 0x2b0b, 0x2b0c, 0x2b11] }
];

const state = { save: null, selectedCharacter: "vaan", card: null, cardSaves: [], cardDirectories: [], sourceFile: null };
const el = {
  fileInput: document.getElementById("file-input"),
  importPsuInput: document.getElementById("import-psu-input"),
  importPsuButton: document.getElementById("import-psu"),
  cardDownload: document.getElementById("download-card"),
  cardList: document.getElementById("memory-card-list"),
  cardListSummary: document.getElementById("memory-card-list-summary"),
  openFile: document.getElementById("open-file"),
  welcomeOpen: document.getElementById("welcome-open"),
  download: document.getElementById("download-save"),
  dropZone: document.getElementById("drop-zone"),
  notice: document.getElementById("notice"),
  noticeText: document.querySelector("#notice p"),
  welcome: document.getElementById("welcome"),
  editor: document.getElementById("editor"),
  saveSummary: document.getElementById("save-summary"),
  summaryFilename: document.getElementById("summary-filename"),
  summaryRegion: document.getElementById("summary-region"),
  summaryIntegrity: document.getElementById("summary-integrity"),
  fileLabel: document.getElementById("current-file-label"),
  panelTitle: document.getElementById("panel-title"),
  changeState: document.getElementById("change-state"),
  overviewFields: document.getElementById("overview-fields"),
  characterList: document.getElementById("character-list"),
  characterName: document.getElementById("character-name"),
  characterIndex: document.getElementById("character-index"),
  characterFields: document.getElementById("character-fields"),
  inventoryCategory: document.getElementById("inventory-category"),
  inventorySearch: document.getElementById("inventory-search"),
  inventoryCatalogSearch: document.getElementById("inventory-catalog-search"),
  inventorySummary: document.getElementById("inventory-summary"),
  inventoryAddForm: document.getElementById("inventory-add-form"),
  inventoryItemId: document.getElementById("inventory-item-id"),
  inventoryItemQuantity: document.getElementById("inventory-item-quantity"),
  inventoryAdd: document.getElementById("inventory-add"),
  inventoryPreview: document.getElementById("inventory-name-preview"),
  inventoryList: document.getElementById("inventory-list"),
  checksumBadge: document.getElementById("checksum-badge"),
  archiveDetails: document.getElementById("archive-details"),
  archiveFiles: document.getElementById("archive-files"),
  memoryCardPanel: document.getElementById("memory-card-panel"),
  cardSummary: document.getElementById("card-summary"),
  cardFreeSpace: document.getElementById("card-free-space"),
  cardSaveSelect: document.getElementById("card-save-select"),
  containerTitle: document.getElementById("container-title"),
  integrityDescription: document.getElementById("integrity-description"),
  integrityFootnote: document.getElementById("integrity-footnote")
};

function readUInt(bytes, offset, width) {
  if (offset < 0 || width < 1 || offset + width > bytes.length) {
    throw new Error("Field is outside the file bounds.");
  }
  let value = 0;
  for (let i = 0; i < width; i += 1) value += bytes[offset + i] * Math.pow(256, i);
  return value;
}

function writeUInt(bytes, offset, width, value) {
  if (offset < 0 || width < 1 || offset + width > bytes.length) {
    throw new Error("Field is outside the file bounds.");
  }
  let remaining = value;
  for (let i = 0; i < width; i += 1) {
    bytes[offset + i] = remaining & 0xff;
    remaining = Math.floor(remaining / 256);
  }
}

function readEntry(bytes, offset) {
  if (offset < 0 || offset + ENTRY_SIZE > bytes.length) {
    throw new Error("The PSU file ends inside a directory entry.");
  }
  const nameBytes = bytes.subarray(offset + 64, offset + ENTRY_SIZE);
  let end = nameBytes.indexOf(0);
  if (end < 0) end = nameBytes.length;
  return {
    offset: offset,
    raw: bytes.slice(offset, offset + ENTRY_SIZE),
    mode: readUInt(bytes, offset, 2),
    length: readUInt(bytes, offset + 4, 4),
    name: new TextDecoder("utf-8").decode(nameBytes.subarray(0, end))
  };
}

function parseEmsArchive(bytes) {
  if (bytes.length < MIN_ARCHIVE_SIZE) throw new Error("File is too small to be an EMS/PSU save.");
  const root = readEntry(bytes, 0);
  const dot = readEntry(bytes, ENTRY_SIZE);
  const dotdot = readEntry(bytes, ENTRY_SIZE * 2);
  const rootIsDir = (root.mode & 0x20) !== 0;
  const dotIsDir = (dot.mode & 0x20) !== 0;
  const dotdotIsDir = (dotdot.mode & 0x20) !== 0;
  if (!rootIsDir || !dotIsDir || !dotdotIsDir || dot.name !== "." || dotdot.name !== ".." ||
      root.length < 2 || root.length > 64 || !root.name) {
    throw new Error("The file is not an EMS/PSU directory from a PS2 memory card.");
  }

  const files = [];
  let cursor = MIN_ARCHIVE_SIZE;
  for (let i = 0; i < root.length - 2; i += 1) {
    const entry = readEntry(bytes, cursor);
    if ((entry.mode & 0x10) === 0 || !entry.name) {
      throw new Error("The save contains an entry this version cannot edit yet.");
    }
    cursor += ENTRY_SIZE;
    if (entry.length > bytes.length - cursor) throw new Error("A directory entry points past the end of the PSU file.");
    files.push({
      name: entry.name, size: entry.length, mode: entry.mode, raw: entry.raw, sourceEntry: entry,
      entryOffset: entry.offset, dataOffset: cursor
    });
    cursor += Math.ceil(entry.length / CLUSTER_SIZE) * CLUSTER_SIZE;
  }
  if (cursor > bytes.length || bytes.length - cursor >= CLUSTER_SIZE) {
    throw new Error("The PSU directory is incomplete or has an inconsistent size.");
  }
  return { root: root, dot: dot, dotdot: dotdot, files: files };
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

function inspectGameSave(bytes, entry) {
  const start = entry.dataOffset;
  const end = start + entry.size;
  if (entry.size < 0x2ca0 || end > bytes.length) throw new Error("The game data file is truncated.");
  if (readUInt(bytes, start + 4, 4) !== 1) {
    throw new Error("The BASLUS file structure does not match an original Final Fantasy XII save.");
  }
  const first = readUInt(bytes, start, 4);
  const last = readUInt(bytes, end - CRC_TRAILER_SIZE, 4);
  const calculated = crc32(bytes, start + 8, end - CRC_TRAILER_SIZE);
  return { valid: first === last && first === calculated, first: first, last: last, calculated: calculated };
}

function parseSave(bytes, file) {
  const archive = parseEmsArchive(bytes);
  const gameFile = archive.files.find(function (entry) {
    return entry.name === archive.root.name && entry.name.startsWith(GAME_PREFIX);
  }) || archive.files.find(function (entry) { return entry.name.startsWith(GAME_PREFIX); });
  if (!gameFile) {
    throw new Error("This PSU does not contain an original NTSC-U Final Fantasy XII save (BASLUS-20963).");
  }
  const checksum = inspectGameSave(bytes, gameFile);
  return {
    file: file,
    bytes: bytes,
    archive: archive,
    gameFile: gameFile,
    checksum: checksum,
    dirty: false,
    readOnly: !checksum.valid
  };
}

function showNotice(message, kind) {
  el.notice.dataset.kind = kind || "info";
  el.noticeText.textContent = message;
  el.notice.classList.remove("hidden");
}

function checksumText(save) {
  if (!save.checksum.valid) return "INVALID CHECKSUM · READ ONLY";
  return save.dirty || (state.card && state.card.modified) ? "UNSAVED CHANGES" : "CRC-32 VERIFIED";
}

function updateIntegrityLabels() {
  const save = state.save;
  const hasCard = Boolean(state.card);
  const hasChanges = Boolean((save && save.dirty) || (hasCard && state.card.modified));
  if (!save) {
    el.summaryIntegrity.textContent = hasCard ? "Memory card ready" : "No file loaded";
    el.summaryIntegrity.classList.toggle("is-valid", hasCard);
    el.summaryIntegrity.classList.remove("is-invalid");
    el.checksumBadge.textContent = hasCard ? (hasChanges ? "UNSAVED CARD CHANGES" : "CARD READY") : "";
    el.checksumBadge.classList.toggle("is-valid", hasCard && !hasChanges);
    el.checksumBadge.classList.remove("is-invalid");
    el.changeState.textContent = hasChanges ? "UNSAVED CHANGES" : "NO CHANGES";
    el.changeState.classList.toggle("is-dirty", hasChanges);
    el.download.disabled = !hasCard;
    el.download.textContent = hasCard ? (hasChanges ? "Download edited .PS2 card" : "Download .PS2 card copy") : "Download .PSU copy";
    return;
  }
  const valid = save.checksum.valid;
  el.summaryIntegrity.textContent = valid ? "Valid CRC-32" : "Invalid checksum · read only";
  el.summaryIntegrity.classList.toggle("is-valid", valid);
  el.summaryIntegrity.classList.toggle("is-invalid", !valid);
  el.checksumBadge.textContent = checksumText(save);
  el.checksumBadge.classList.toggle("is-valid", valid && !save.dirty);
  el.checksumBadge.classList.toggle("is-invalid", !valid);
  const saveHasChanges = save.dirty || (state.card && state.card.modified);
  el.changeState.textContent = saveHasChanges ? "UNSAVED CHANGES" : "NO CHANGES";
  el.changeState.classList.toggle("is-dirty", saveHasChanges);
  el.download.disabled = state.card ? false : !valid;
  if (state.card) {
    el.download.textContent = saveHasChanges ? "Download edited .PS2 card" : "Download .PS2 card copy";
  } else {
    el.download.textContent = saveHasChanges ? "Download edited .PSU" : "Download .PSU copy";
  }
}

function makeField(field, offset, value, disabled) {
  const wrapper = document.createElement("label");
  wrapper.className = "field";
  const label = document.createElement("span");
  label.textContent = field.label;
  const control = document.createElement("span");
  control.className = "field-control";
  const input = document.createElement("input");
  input.type = "number";
  input.inputMode = "numeric";
  input.min = String(field.min);
  input.max = String(field.max);
  input.step = "1";
  input.value = String(value);
  input.dataset.offset = String(offset);
  input.dataset.width = String(field.width);
  input.dataset.minimum = String(field.min);
  input.dataset.maximum = String(field.max);
  input.setAttribute("aria-label", field.label);
  input.disabled = Boolean(disabled);
  control.appendChild(input);
  if (field.unit) {
    const unit = document.createElement("span");
    unit.className = "field-unit";
    unit.textContent = field.unit;
    control.appendChild(unit);
  }
  wrapper.appendChild(label);
  wrapper.appendChild(control);
  return wrapper;
}

function renderOverview() {
  const save = state.save;
  const card = document.createElement("section");
  card.className = "field-card";
  const heading = document.createElement("div");
  heading.className = "field-card-header";
  heading.textContent = "Progress";
  const grid = document.createElement("div");
  grid.className = "field-grid-inner";
  for (const field of GLOBAL_FIELDS) {
    const offset = save.gameFile.dataOffset + field.offset;
    grid.appendChild(makeField(field, offset, readUInt(save.bytes, offset, field.width), save.readOnly));
  }
  card.appendChild(heading);
  card.appendChild(grid);
  el.overviewFields.replaceChildren(card);
}

function renderCharacterList() {
  const save = state.save;
  el.characterList.replaceChildren();
  for (const character of CHARACTERS) {
    const button = document.createElement("button");
    const levelField = CHARACTER_FIELDS[0];
    const levelOffset = save.gameFile.dataOffset + character.offsets[0];
    button.type = "button";
    button.className = "character-choice";
    button.classList.toggle("is-active", character.id === state.selectedCharacter);
    button.dataset.character = character.id;
    button.setAttribute("role", "tab");
    button.setAttribute("aria-selected", character.id === state.selectedCharacter ? "true" : "false");
    const name = document.createElement("span");
    name.textContent = character.name;
    const level = document.createElement("span");
    level.textContent = "LV " + readUInt(save.bytes, levelOffset, levelField.width);
    button.appendChild(name);
    button.appendChild(level);
    el.characterList.appendChild(button);
  }
}

function renderCharacter() {
  const save = state.save;
  const character = CHARACTERS.find(function (item) { return item.id === state.selectedCharacter; }) || CHARACTERS[0];
  const base = save.gameFile.dataOffset;
  el.characterName.textContent = character.name;
  el.characterIndex.textContent = "LEVEL AT 0x" + character.offsets[0].toString(16).toUpperCase();
  el.characterFields.replaceChildren();
  for (const group of CHARACTER_GROUPS) {
    const section = document.createElement("section");
    section.className = "character-group";
    const heading = document.createElement("h5");
    heading.className = "character-group-title";
    heading.textContent = group.title;
    const grid = document.createElement("div");
    grid.className = "character-fields-grid";
    for (const id of group.ids) {
      const index = CHARACTER_FIELDS.findIndex(function (field) { return field.id === id; });
      if (index < 0) continue;
      const field = CHARACTER_FIELDS[index];
      const width = character.id === "vaan" && (id === "bonusHp" || id === "bonusMp") ? 1 : field.width;
      const offset = base + character.offsets[index];
      grid.appendChild(makeField(
        { label: field.label, width: width, min: field.min, max: field.max },
        offset,
        readUInt(save.bytes, offset, width),
        save.readOnly
      ));
    }
    section.appendChild(heading);
    section.appendChild(grid);
    el.characterFields.appendChild(section);
  }
  renderCharacterList();
}

function formatBytes(size) {
  if (size < 1024) return size + " B";
  return (size / 1024).toFixed(size >= 10240 ? 0 : 1) + " KB";
}

function renderIntegrity() {
  const save = state.save;
  el.archiveDetails.replaceChildren();
  el.archiveFiles.replaceChildren();
  const cardSource = save.source && save.source.kind === "card";
  if (el.containerTitle) el.containerTitle.textContent = cardSource
    ? (state.card.withEcc ? "PS2 memory card · ECC" : "PS2 memory card")
    : "EMS / PSU";
  if (el.integrityDescription) el.integrityDescription.textContent = cardSource
    ? "This save is stored inside the opened memory card. Download writes the edited save into a complete card image, so myMCpp Import is not needed."
    : "This is an individual PSU save, not a full memory card image. In myMCpp, open a card image and import the downloaded PSU into it.";
  if (el.integrityFootnote) el.integrityFootnote.textContent = cardSource
    ? "The original card is never overwritten. Download the edited .ps2 copy, then select that copy in PCSX2. Other saves on the card are preserved."
    : "The original file on disk is never overwritten. Your browser downloads a new .psu copy.";
  const details = cardSource
    ? [
      ["Card image", save.file.name],
      ["Save folder", save.source.record.folderPath],
      ["Game data file", save.gameFile.name],
      ["Game data size", formatBytes(save.gameFile.size)],
      ["Logical capacity", formatBytes(state.card.getInfo().capacityBytes)],
      ["Card format", state.card.withEcc ? "512-byte pages · ECC spare" : "512-byte raw pages"],
      ["Available card space", formatBytes(state.card.getInfo().freeBytes)]
    ]
    : [
      ["Container", "EMS / PSU"],
      ["Save folder", save.archive.root.name],
      ["Data file", save.gameFile.name],
      ["Data file size", formatBytes(save.gameFile.size)],
      ["Selected file", save.file.name],
      ["File size", formatBytes(save.bytes.length)]
    ];
  for (const pair of details) {
    const item = document.createElement("div");
    const term = document.createElement("dt");
    const value = document.createElement("dd");
    term.textContent = pair[0];
    value.textContent = pair[1];
    item.appendChild(term);
    item.appendChild(value);
    el.archiveDetails.appendChild(item);
  }
  for (const file of save.archive.files) {
    const row = document.createElement("li");
    const name = document.createElement("span");
    name.className = "archive-file-name";
    name.textContent = file.name;
    if (file.name === save.gameFile.name) {
      const marker = document.createElement("span");
      marker.textContent = "game save";
      name.appendChild(marker);
    }
    const size = document.createElement("span");
    size.className = "archive-file-size";
    size.textContent = formatBytes(file.size);
    row.appendChild(name);
    row.appendChild(size);
    el.archiveFiles.appendChild(row);
  }
}

function renderMemoryCardPanel() {
  const card = state.card;
  if (!card) {
    el.memoryCardPanel.classList.add("hidden");
    el.cardSaveSelect.replaceChildren();
    return;
  }
  const info = card.getInfo();
  el.memoryCardPanel.classList.remove("hidden");
  el.cardSummary.textContent = formatBytes(info.capacityBytes) + " PS2 card · " + state.cardSaves.length + " FFXII save" +
    (state.cardSaves.length === 1 ? "" : "s");
  el.cardFreeSpace.textContent = formatBytes(info.freeBytes) + " available · " +
    (info.withEcc ? "ECC image" : "raw image") + " · edits stay local";
  const selectedPath = state.save && state.save.source && state.save.source.kind === "card"
    ? state.save.source.record.folderPath
    : "";
  el.cardSaveSelect.replaceChildren();
  el.cardSaveSelect.disabled = state.cardSaves.length === 0;
  el.cardSaveSelect.closest(".card-save-picker").classList.toggle("hidden", state.cardSaves.length === 0);
  state.cardSaves.forEach(function (record, index) {
    const option = document.createElement("option");
    option.value = String(index);
    option.textContent = record.folderName + " · " + record.gameEntry.name +
      (record.validChecksum ? " · CRC OK" : " · CRC invalid");
    option.selected = record.folderPath === selectedPath;
    el.cardSaveSelect.appendChild(option);
  });
  renderMemoryCardManager();
}

function renderMemoryCardManager() {
  if (!state.card || !el.cardList) return;
  state.cardDirectories = state.card.listSaveDirectories();
  el.cardList.replaceChildren();
  el.cardListSummary.textContent = state.cardDirectories.length + " item" +
    (state.cardDirectories.length === 1 ? "" : "s") + " in the card root";
  if (!state.cardDirectories.length) {
    const empty = document.createElement("p");
    empty.className = "card-list-empty";
    empty.textContent = "This memory card has no save folders. Import a PSU save to add one.";
    el.cardList.appendChild(empty);
    return;
  }
  const ffxiiByPath = new Map(state.cardSaves.map((save, index) => [save.folderPath, { save: save, index: index }]));
  for (const item of state.cardDirectories) {
    const row = document.createElement("article");
    row.className = "card-save-row";
    const details = document.createElement("div");
    details.className = "card-save-details";
    const name = document.createElement("strong");
    name.textContent = item.name;
    const meta = document.createElement("span");
    meta.textContent = item.isDirectory
      ? item.fileCount + " file" + (item.fileCount === 1 ? "" : "s") + " · " + formatBytes(item.usedBytes) +
        (item.nestedDirectories.length ? " · nested folders" : "")
      : "File · " + formatBytes(item.usedBytes);
    details.append(name, meta);
    const badge = document.createElement("span");
    badge.className = "card-save-badge";
    const ffxii = ffxiiByPath.get(item.path);
    if (ffxii) badge.textContent = ffxii.save.validChecksum ? "FFXII · CRC OK" : "FFXII · CRC invalid";
    else badge.textContent = item.isDirectory ? "PS2 save folder" : "PS2 file";
    details.appendChild(badge);
    const actions = document.createElement("div");
    actions.className = "card-save-actions";
    if (ffxii) {
      const edit = document.createElement("button");
      edit.type = "button";
      edit.className = "button button-secondary button-compact";
      edit.dataset.action = "edit";
      edit.dataset.index = String(ffxii.index);
      edit.textContent = "Edit FFXII";
      actions.appendChild(edit);
    }
    if (item.isDirectory && item.files.length && !item.nestedDirectories.length) {
      const exportButton = document.createElement("button");
      exportButton.type = "button";
      exportButton.className = "button button-secondary button-compact";
      exportButton.dataset.action = "export";
      exportButton.dataset.name = item.name;
      exportButton.textContent = "Export .PSU";
      actions.appendChild(exportButton);
    }
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "button button-danger button-compact";
    remove.dataset.action = "delete";
    remove.dataset.name = item.name;
    remove.textContent = "Delete";
    actions.appendChild(remove);
    row.append(details, actions);
    el.cardList.appendChild(row);
  }
}

function writeCurrentSaveToCard() {
  const save = state.save;
  if (!state.card || !save || !save.source || save.source.kind !== "card" || !save.dirty) return;
  const output = save.bytes.slice();
  const start = save.gameFile.dataOffset;
  const end = start + save.gameFile.size;
  const checksum = crc32(output, start + 8, end - CRC_TRAILER_SIZE);
  writeUInt(output, start, 4, checksum);
  writeUInt(output, end - CRC_TRAILER_SIZE, 4, checksum);
  if (readUInt(output, start, 4) !== crc32(output, start + 8, end - CRC_TRAILER_SIZE) ||
      readUInt(output, end - CRC_TRAILER_SIZE, 4) !== checksum) {
    throw new Error("The edited save checksum could not be verified. The memory card was not changed.");
  }
  const gameData = output.slice(start, end);
  state.card.writeFile(save.source.record.gameEntry, gameData);
  save.bytes = output;
  save.checksum = inspectGameSave(output, save.gameFile);
  save.dirty = false;
}

function loadCardSave(index, commitPrevious) {
  if (!state.card || !state.cardSaves[index]) return;
  if (commitPrevious !== false) writeCurrentSaveToCard();
  const record = state.cardSaves[index];
  const archive = state.card.createPsuArchive(record);
  const save = parseSave(archive.bytes, state.sourceFile);
  save.source = { kind: "card", record: record };
  state.save = save;
  state.selectedCharacter = "vaan";
  renderSave();
  el.cardSaveSelect.value = String(index);
  if (commitPrevious !== false) selectTab("overview");
}

function inventoryCategoryById(id) {
  return INVENTORY_CATEGORIES.find(function (category) { return category.id === id; }) || INVENTORY_CATEGORIES[0];
}

function formatInventoryCode(itemId) {
  const bytesReversed = ((itemId & 0xff) << 8) | (itemId >>> 8);
  return bytesReversed.toString(16).padStart(4, "0").toUpperCase();
}

function parseInventoryCode(code) {
  const bytes = Number.parseInt(code, 16);
  return ((bytes & 0xff) << 8) | (bytes >>> 8);
}

function inventoryItemName(category, itemId) {
  const catalog = window.FFXII_ITEM_NAMES || {};
  const names = catalog[category.id] || {};
  return names[formatInventoryCode(itemId)] || "Unknown item";
}

function renderInventoryCatalog() {
  const category = inventoryCategoryById(el.inventoryCategory.value);
  const catalog = window.FFXII_ITEM_NAMES || {};
  const names = catalog[category.id] || {};
  const query = el.inventoryCatalogSearch.value.trim();
  const queryName = query.toLocaleLowerCase();
  const queryCode = query.replace(/^0x/i, "").toUpperCase();
  const items = Object.entries(names)
    .map(function (entry) { return { code: entry[0], name: entry[1] }; })
    .filter(function (item) {
      return !query || item.name.toLocaleLowerCase().includes(queryName) || item.code.includes(queryCode);
    });
  const topCodes = new Set(TOP_ITEM_CODES[category.id] || []);
  const topItems = items.filter(function (item) { return topCodes.has(item.code); });
  const regularItems = items
    .filter(function (item) { return !topCodes.has(item.code); })
    .sort(function (a, b) { return a.name.localeCompare(b.name); });
  const previousCode = el.inventoryItemId.value;
  el.inventoryItemId.replaceChildren();

  const placeholder = document.createElement("option");
  placeholder.value = "";
  placeholder.textContent = query ? "Choose a matching item..." : "Choose an item...";
  el.inventoryItemId.appendChild(placeholder);

  function appendGroup(label, groupItems) {
    if (!groupItems.length) return;
    const group = document.createElement("optgroup");
    group.label = label;
    for (const item of groupItems) {
      const option = document.createElement("option");
      option.value = item.code;
      option.textContent = item.name + " · ID " + item.code;
      group.appendChild(option);
    }
    el.inventoryItemId.appendChild(group);
  }

  appendGroup("Top picks", topItems);
  appendGroup("Full catalog", regularItems);
  if (!items.length) {
    const empty = document.createElement("option");
    empty.value = "";
    empty.disabled = true;
    empty.textContent = "No catalog items match this search.";
    el.inventoryItemId.appendChild(empty);
  }
  if (items.some(function (item) { return item.code === previousCode; })) {
    el.inventoryItemId.value = previousCode;
  }
  updateInventoryPreview();
}

function updateInventoryPreview() {
  if (!el.inventoryPreview) return;
  const code = el.inventoryItemId.value;
  if (!/^[0-9a-fA-F]{4}$/.test(code)) {
    el.inventoryPreview.textContent = "Choose an item from the catalog; its PS2 ID appears beside the name.";
    return;
  }
  const category = inventoryCategoryById(el.inventoryCategory.value);
  const itemId = parseInventoryCode(code);
  if (inventoryQuantityAddress(state.save, category, itemId) === null) {
    el.inventoryPreview.textContent = "This ID is outside the selected category.";
    return;
  }
  el.inventoryPreview.textContent = inventoryItemName(category, itemId) + " · ID " + formatInventoryCode(itemId);
}

function inventoryQuantityAddress(save, category, itemId) {
  if (!Number.isInteger(itemId) || itemId < category.itemIdBase || itemId > category.maxItemId) return null;
  const offset = save.gameFile.dataOffset + category.quantityOffset + (itemId - category.itemIdBase) * 2;
  const gameEnd = save.gameFile.dataOffset + save.gameFile.size;
  return offset + 2 <= gameEnd ? offset : null;
}

function inventoryEntries(save, category) {
  const entries = [];
  const gameBase = save.gameFile.dataOffset;
  for (let slot = 0; slot < category.slots; slot += 1) {
    const idOffset = gameBase + category.listOffset + slot * 2;
    const itemId = readUInt(save.bytes, idOffset, 2);
    if (itemId === 0xffff) continue;
    entries.push({ slot: slot, itemId: itemId, quantityOffset: inventoryQuantityAddress(save, category, itemId) });
  }
  return entries;
}

function renderInventory() {
  const save = state.save;
  if (!save) return;
  const category = inventoryCategoryById(el.inventoryCategory.value);
  renderInventoryCatalog();
  const entries = inventoryEntries(save, category);
  const search = el.inventorySearch.value.trim();
  const searchCode = search.replace(/^0x/i, "").toUpperCase();
  const searchName = search.toLocaleLowerCase();
  const visibleEntries = entries.filter(function (entry) {
    const code = formatInventoryCode(entry.itemId);
    const name = inventoryItemName(category, entry.itemId).toLocaleLowerCase();
    return !search || code.includes(searchCode) || name.includes(searchName);
  });
  const totalOffset = save.gameFile.dataOffset + category.totalOffset;
  const storedTotal = readUInt(save.bytes, totalOffset, 4);
  const freeSlots = category.slots - entries.length;
  el.inventorySummary.textContent = entries.length + " item types in save · " + freeSlots + " free slots" +
    (storedTotal === entries.length ? "" : " · stored total: " + storedTotal);
  el.inventoryList.replaceChildren();
  el.inventoryCatalogSearch.disabled = save.readOnly;
  el.inventoryItemId.disabled = save.readOnly;
  el.inventoryItemQuantity.disabled = save.readOnly;
  el.inventoryAdd.disabled = save.readOnly;
  updateInventoryPreview();

  if (!visibleEntries.length) {
    const empty = document.createElement("p");
    empty.className = "inventory-empty";
    empty.textContent = entries.length ? "No items match this name or ID." : "No items in this category yet.";
    el.inventoryList.appendChild(empty);
    return;
  }

  for (const entry of visibleEntries) {
    const row = document.createElement("div");
    row.className = "inventory-row";
    const identity = document.createElement("div");
    identity.className = "inventory-row-identity";
    const slot = document.createElement("span");
    slot.className = "inventory-slot";
    slot.textContent = "SLOT " + String(entry.slot + 1).padStart(2, "0");
    const details = document.createElement("div");
    details.className = "inventory-item-details";
    const name = document.createElement("strong");
    name.className = "inventory-name";
    name.textContent = inventoryItemName(category, entry.itemId);
    const code = document.createElement("span");
    code.className = "inventory-code";
    code.textContent = "ID " + formatInventoryCode(entry.itemId);
    details.append(name, code);
    identity.append(slot, details);

    const quantity = document.createElement("div");
    quantity.className = "inventory-row-quantity";
    if (entry.quantityOffset === null) {
      quantity.textContent = "ID is outside this category's range";
      quantity.classList.add("inventory-invalid-code");
    } else {
      const field = makeField(
        { label: inventoryItemName(category, entry.itemId) + " · " + formatInventoryCode(entry.itemId), width: 1, min: 0, max: 99, unit: "items" },
        entry.quantityOffset,
        readUInt(save.bytes, entry.quantityOffset, 1),
        save.readOnly
      );
      field.querySelector("input").dataset.inventory = "true";
      quantity.appendChild(field);
    }
    row.append(identity, quantity);
    el.inventoryList.appendChild(row);
  }
}

function recountInventoryCategory(save, category) {
  const total = inventoryEntries(save, category).length;
  writeUInt(save.bytes, save.gameFile.dataOffset + category.totalOffset, 4, total);
  return total;
}

function addInventoryItem(event) {
  event.preventDefault();
  const save = state.save;
  if (!save || save.readOnly) return;
  const category = inventoryCategoryById(el.inventoryCategory.value);
  const code = el.inventoryItemId.value;
  const quantity = Number(el.inventoryItemQuantity.value);
  if (!/^[0-9a-fA-F]{4}$/.test(code)) {
    showNotice("Choose an item from the catalog before adding it.", "error");
    el.inventoryItemId.focus();
    return;
  }
  if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 99) {
    showNotice("Quantity must be a whole number between 1 and 99.", "error");
    el.inventoryItemQuantity.focus();
    return;
  }

  const itemId = parseInventoryCode(code);
  const quantityOffset = inventoryQuantityAddress(save, category, itemId);
  if (itemId === 0xffff || quantityOffset === null) {
    showNotice("This ID is outside the valid range for " + category.label + ".", "error");
    el.inventoryItemId.focus();
    return;
  }

  const entries = inventoryEntries(save, category);
  const existing = entries.find(function (entry) { return entry.itemId === itemId; });
  const emptySlot = existing ? null : entries.length < category.slots
    ? Array.from({ length: category.slots }, function (_, index) { return index; }).find(function (slotIndex) {
      return readUInt(save.bytes, save.gameFile.dataOffset + category.listOffset + slotIndex * 2, 2) === 0xffff;
    })
    : null;
  if (!existing && emptySlot === null) {
    showNotice("There are no free slots in " + category.label + ".", "error");
    return;
  }

  if (existing) {
    writeUInt(save.bytes, quantityOffset, 1, quantity);
  } else {
    const idOffset = save.gameFile.dataOffset + category.listOffset + emptySlot * 2;
    writeUInt(save.bytes, idOffset, 2, itemId);
    writeUInt(save.bytes, quantityOffset, 1, quantity);
    recountInventoryCategory(save, category);
  }
  save.dirty = true;
  el.inventoryItemId.value = "";
  el.inventorySearch.value = "";
  renderInventory();
  updateIntegrityLabels();
  showNotice(inventoryItemName(category, itemId) + " (ID " + code.toUpperCase() + ") " +
    (existing ? "updated" : "added") + " in " + category.label + ". Download a copy to save your changes.", "success");
}

function renderSave() {
  const save = state.save;
  el.welcome.classList.add("hidden");
  el.editor.classList.remove("hidden");
  el.saveSummary.classList.remove("hidden");
  el.summaryFilename.textContent = save.file.name;
  el.summaryRegion.textContent = save.archive.root.name;
  el.fileLabel.textContent = save.file.name;
  renderMemoryCardPanel();
  setAvailableTabs();
  renderOverview();
  renderCharacter();
  renderInventory();
  renderIntegrity();
  updateIntegrityLabels();
  if (!save.checksum.valid) {
    showNotice("The file was recognized, but its CRC-32 is invalid. Fields are read-only.", "error");
  } else if (save.source && save.source.kind === "card") {
    showNotice("Full PS2 memory card opened. Edits to this save are written into a downloaded card copy; the original card and its other saves remain unchanged.", "success");
  } else {
    showNotice("PS2 NTSC-U save loaded. " + save.archive.files.length + " files in the container; CRC-32 verified.", "success");
  }
}

function setAvailableTabs() {
  document.querySelectorAll(".tab-button").forEach(function (button) {
    const isCard = button.dataset.tab === "card";
    button.classList.toggle("hidden", isCard ? !state.card : !state.save);
  });
  const active = document.querySelector(".tab-button.is-active");
  if (state.card && !state.save) selectTab("card");
  else if (!active || active.classList.contains("hidden")) selectTab("overview");
}

function renderCardOnly() {
  if (!state.card) return;
  el.welcome.classList.add("hidden");
  el.editor.classList.remove("hidden");
  el.saveSummary.classList.remove("hidden");
  el.summaryFilename.textContent = state.sourceFile ? state.sourceFile.name : "PS2 memory card";
  el.summaryRegion.textContent = "PS2 memory card";
  el.fileLabel.textContent = state.sourceFile ? state.sourceFile.name : "PS2 memory card";
  el.memoryCardPanel.classList.remove("hidden");
  renderMemoryCardPanel();
  setAvailableTabs();
  updateIntegrityLabels();
  showNotice("PS2 memory card opened. Import PSU saves, export save folders, delete entries, or download a complete card copy.", "success");
}

function refreshCardIndexes(preferredPath) {
  if (!state.card) return;
  state.cardSaves = state.card.findFfxiiSaves();
  const directories = state.card.listSaveDirectories();
  state.cardSaves.forEach(function (save) {
    const directory = directories.find(function (item) { return item.path === save.folderPath; });
    save.nestedDirectories = directory ? directory.nestedDirectories : [];
  });
  state.cardDirectories = directories;
  if (state.save && state.save.source && state.save.source.kind === "card") {
    const updatedRecord = state.cardSaves.find(function (record) {
      return record.folderPath === state.save.source.record.folderPath && record.gameEntry.name === state.save.gameFile.name;
    });
    if (updatedRecord) state.save.source.record = updatedRecord;
  }
  renderMemoryCardPanel();
  if (preferredPath) {
    const index = state.cardSaves.findIndex(function (record) { return record.folderPath === preferredPath; });
    if (index >= 0) el.cardSaveSelect.value = String(index);
  }
  updateIntegrityLabels();
}

async function loadFile(file) {
  if (!file) return;
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (PS2MemoryCard.isMemoryCard(bytes)) {
      const card = PS2MemoryCard.parse(bytes);
      const records = card.findFfxiiSaves();
      state.card = card;
      state.cardSaves = records;
      state.sourceFile = file;
      state.save = null;
      refreshCardIndexes();
      if (records.length) loadCardSave(0, false);
      else renderCardOnly();
      return;
    }
    const save = parseSave(bytes, file);
    state.card = null;
    state.cardSaves = [];
    state.cardDirectories = [];
    state.sourceFile = file;
    state.save = save;
    state.selectedCharacter = "vaan";
    renderSave();
  } catch (error) {
    showNotice(error instanceof Error ? error.message : "Could not read this file.", "error");
  }
}

function handleFieldChange(input) {
  if (!state.save || state.save.readOnly) return;
  const previous = readUInt(state.save.bytes, Number(input.dataset.offset), Number(input.dataset.width));
  if (input.value.trim() === "") {
    input.value = String(previous);
    return;
  }
  const value = Number(input.value);
  const min = Number(input.dataset.minimum);
  const max = Number(input.dataset.maximum);
  const offset = Number(input.dataset.offset);
  const width = Number(input.dataset.width);
  const maximumForWidth = Math.pow(256, width) - 1;
  if (!Number.isSafeInteger(value) || value < min || value > max || value > maximumForWidth) {
    input.setCustomValidity("Enter a whole number between " + min + " and " + Math.min(max, maximumForWidth) + ".");
    input.reportValidity();
    input.value = String(previous);
    input.setCustomValidity("");
    return;
  }
  writeUInt(state.save.bytes, offset, width, value);
  state.save.dirty = true;
  updateIntegrityLabels();
  renderCharacterList();
  if (input.dataset.inventory === "true") renderInventory();
    showNotice("There are unsaved changes in this browser. Download a copy to update the checksum.", "info");
}

function outputFileName(fileName) {
  const basename = fileName.replace(/\.[^./\\]+$/, "");
  return (basename || "ffxii-save") + "-edited.psu";
}

function outputCardFileName(fileName) {
  const basename = fileName.replace(/\.[^./\\]+$/, "");
  return (basename || "ps2-memory-card") + "-edited.ps2";
}

function startDownload(bytes, fileName) {
  const blob = new Blob([bytes], { type: "application/octet-stream" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
}

function downloadSave() {
  if (state.card) {
    downloadMemoryCardCopy();
    return;
  }
  if (!state.save || state.save.readOnly) return;
  const output = state.save.bytes.slice();
  const start = state.save.gameFile.dataOffset;
  const end = start + state.save.gameFile.size;
  const checksum = crc32(output, start + 8, end - CRC_TRAILER_SIZE);
  writeUInt(output, start, 4, checksum);
  writeUInt(output, end - CRC_TRAILER_SIZE, 4, checksum);
  const confirmed = crc32(output, start + 8, end - CRC_TRAILER_SIZE);
  if (readUInt(output, start, 4) !== confirmed ||
      readUInt(output, end - CRC_TRAILER_SIZE, 4) !== confirmed) {
    showNotice("The checksum could not be verified. No file was downloaded.", "error");
    return;
  }
  state.save.bytes = output;
  state.save.checksum = inspectGameSave(output, state.save.gameFile);
  state.save.dirty = false;
  const fileName = outputFileName(state.save.file.name);
  startDownload(output, fileName);
  updateIntegrityLabels();
  showNotice("Download started: " + fileName + ". In myMCpp, import this PSU into a full memory card image; the PSU is an individual save, not a card image. Check your browser's Downloads folder. The original file is unchanged.", "success");
}

function downloadMemoryCardCopy() {
  if (!state.card) return;
  try {
    writeCurrentSaveToCard();
    const output = state.card.exportImage();
    const verifiedCard = PS2MemoryCard.parse(output);
    const expectedItems = state.card.listSaveDirectories().map(function (item) { return item.name; }).sort();
    const actualItems = verifiedCard.listSaveDirectories().map(function (item) { return item.name; }).sort();
    if (expectedItems.length !== actualItems.length || expectedItems.some(function (name, index) { return name !== actualItems[index]; })) {
      throw new Error("The exported card copy did not preserve the card directory. No file was downloaded.");
    }
    const verifiedSaves = verifiedCard.findFfxiiSaves();
    const expectedValidSaves = state.cardSaves.filter(function (record) { return record.validChecksum; });
    for (const record of expectedValidSaves) {
      const match = verifiedSaves.find(function (candidate) {
        return candidate.folderPath === record.folderPath && candidate.gameEntry.name === record.gameEntry.name;
      });
      if (!match || !match.validChecksum) throw new Error("The exported card copy failed an FFXII checksum check.");
    }
    const fileName = outputCardFileName(state.sourceFile ? state.sourceFile.name : "ps2-memory-card");
    startDownload(output, fileName);
    const selectedPath = state.save && state.save.source && state.save.source.kind === "card"
      ? state.save.source.record.folderPath : "";
    state.card = verifiedCard;
    state.cardSaves = verifiedSaves;
    state.card.acceptExport(output);
    refreshCardIndexes(selectedPath);
    if (selectedPath) {
      const index = state.cardSaves.findIndex(function (record) { return record.folderPath === selectedPath; });
      if (index >= 0) loadCardSave(index, false);
      else { state.save = null; renderCardOnly(); }
    } else {
      state.save = null;
      renderCardOnly();
    }
    showNotice("Download started: " + fileName + ". This is a complete PS2 memory card image. The original card file is unchanged.", "success");
  } catch (error) {
    showNotice(error instanceof Error ? error.message : "The memory card copy could not be validated. No file was downloaded.", "error");
  }
}

async function importPsuFile(file) {
  if (!state.card || !file) return;
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const archive = parseEmsArchive(bytes);
    writeCurrentSaveToCard();
    const imported = state.card.importPsu(archive, bytes);
    const activePath = state.save && state.save.source && state.save.source.kind === "card"
      ? state.save.source.record.folderPath : "";
    refreshCardIndexes(activePath);
    if (!state.save && imported && imported.ffxiiEntry) {
      const index = state.cardSaves.findIndex(function (record) { return record.folderPath === imported.path; });
      if (index >= 0) loadCardSave(index, true);
    } else if (!state.save) renderCardOnly();
    showNotice("Imported " + imported.name + " from " + file.name + ". Download a card copy to save the changes.", "success");
  } catch (error) {
    showNotice(error instanceof Error ? error.message : "The PSU save could not be imported.", "error");
  }
}

function exportPsuFolder(name) {
  if (!state.card) return;
  try {
    writeCurrentSaveToCard();
    const item = state.cardDirectories.find(function (entry) { return entry.name === name; });
    if (!item || !item.isDirectory) throw new Error("The selected save folder is no longer on this card.");
    const archive = state.card.createPsuArchive({
      folderName: item.name,
      directory: item.entry,
      entries: item.files,
      nestedDirectories: item.nestedDirectories
    }, item.name);
    const filename = item.name.replace(/[^a-zA-Z0-9_-]/g, "_") + ".psu";
    startDownload(archive.bytes, filename);
    showNotice("Download started: " + filename + ". This is an individual PSU save folder.", "success");
  } catch (error) {
    showNotice(error instanceof Error ? error.message : "The save folder could not be exported.", "error");
  }
}

function deleteCardFolder(name) {
  if (!state.card || !window.confirm("Delete “" + name + "” and its files from this card copy? The original file on disk stays unchanged.")) return;
  try {
    writeCurrentSaveToCard();
    const activePath = state.save && state.save.source && state.save.source.kind === "card"
      ? state.save.source.record.folderPath : "";
    state.card.deleteSaveDirectory(name);
    refreshCardIndexes(activePath === "/" + name ? "" : activePath);
    if (activePath === "/" + name) {
      state.save = null;
      if (state.cardSaves.length) loadCardSave(0, true);
      else renderCardOnly();
    }
    showNotice("Deleted “" + name + "” from the in-browser card copy. Download a card copy to save the change.", "success");
  } catch (error) {
    showNotice(error instanceof Error ? error.message : "The save could not be deleted.", "error");
  }
}

function selectTab(tabName) {
  const titles = { overview: "Overview", characters: "Characters", inventory: "Inventory", files: "Integrity", card: "Memory card" };
  document.querySelectorAll(".tab-button").forEach(function (button) {
    const active = button.dataset.tab === tabName;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-selected", active ? "true" : "false");
  });
  document.querySelectorAll(".tab-panel").forEach(function (panel) {
    panel.classList.toggle("hidden", panel.id !== "panel-" + tabName);
  });
  el.panelTitle.textContent = titles[tabName] || "Save";
}

el.openFile.addEventListener("click", function () { el.fileInput.click(); });
el.welcomeOpen.addEventListener("click", function () { el.fileInput.click(); });
el.fileInput.addEventListener("change", function (event) {
  loadFile(event.target.files && event.target.files[0]);
  event.target.value = "";
});
el.download.addEventListener("click", downloadSave);
el.importPsuButton.addEventListener("click", function () { el.importPsuInput.click(); });
el.importPsuInput.addEventListener("change", function (event) {
  importPsuFile(event.target.files && event.target.files[0]);
  event.target.value = "";
});
el.cardDownload.addEventListener("click", downloadMemoryCardCopy);
el.cardList.addEventListener("click", function (event) {
  const button = event.target.closest("button[data-action]");
  if (!button) return;
  if (button.dataset.action === "edit") loadCardSave(Number(button.dataset.index));
  if (button.dataset.action === "export") exportPsuFolder(button.dataset.name);
  if (button.dataset.action === "delete") deleteCardFolder(button.dataset.name);
});
el.cardSaveSelect.addEventListener("change", function (event) {
  const index = Number(event.target.value);
  if (Number.isInteger(index)) loadCardSave(index);
});
el.overviewFields.addEventListener("change", function (event) {
  if (event.target.matches("input[data-offset]")) handleFieldChange(event.target);
});
el.characterFields.addEventListener("change", function (event) {
  if (event.target.matches("input[data-offset]")) handleFieldChange(event.target);
});
el.inventoryCategory.addEventListener("change", renderInventory);
el.inventorySearch.addEventListener("input", renderInventory);
el.inventoryCatalogSearch.addEventListener("input", renderInventoryCatalog);
el.inventoryItemId.addEventListener("change", updateInventoryPreview);
el.inventoryAddForm.addEventListener("submit", addInventoryItem);
el.inventoryList.addEventListener("change", function (event) {
  if (event.target.matches("input[data-inventory='true']")) handleFieldChange(event.target);
});
el.characterList.addEventListener("click", function (event) {
  const button = event.target.closest("button[data-character]");
  if (!button || !state.save) return;
  state.selectedCharacter = button.dataset.character;
  renderCharacter();
});
document.querySelector(".tab-nav").addEventListener("click", function (event) {
  const button = event.target.closest("button[data-tab]");
  if (button) selectTab(button.dataset.tab);
});
el.dropZone.addEventListener("click", function () { el.fileInput.click(); });
el.dropZone.addEventListener("keydown", function (event) {
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    el.fileInput.click();
  }
});
el.dropZone.addEventListener("dragover", function (event) {
  event.preventDefault();
  el.dropZone.classList.add("is-dragging");
});
el.dropZone.addEventListener("dragleave", function () { el.dropZone.classList.remove("is-dragging"); });
el.dropZone.addEventListener("drop", function (event) {
  event.preventDefault();
  el.dropZone.classList.remove("is-dragging");
  loadFile(event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0]);
});

document.querySelectorAll(".tab-button").forEach(function (button) {
  button.addEventListener("keydown", function (event) {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    event.preventDefault();
    const buttons = Array.from(document.querySelectorAll(".tab-button"));
    const current = buttons.indexOf(button);
    const direction = event.key === "ArrowRight" ? 1 : -1;
    const next = buttons[(current + direction + buttons.length) % buttons.length];
    next.focus();
    selectTab(next.dataset.tab);
  });
});
