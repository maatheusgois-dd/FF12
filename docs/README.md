# FFXII PS2 Save Workshop

A static editor for original NTSC-U Final Fantasy XII saves on PlayStation 2. It has no server, package manager, CDN, or network dependency. Open `index.html` in a modern browser and choose a save file or a full memory card image.

## Supported format

The save must contain the game file `BASLUS-20963`. The editor identifies an EMS/PSU save or a memory card image from the file contents, regardless of its extension. Standard raw PS2 memory cards with 512-byte pages are supported, including cards with 16-byte ECC spare areas (`.ps2`, `.mcd`, and `.mc2`). Compressed `.vm2`, MAX/CBS files, and saves from other regions are not supported.

The supplied `ffxxii.ps2` file was identified as an EMS/PSU save container, not a full memory card image. For an individual save, the editor validates its CRC-32 and downloads a new `.psu` copy. When a full memory card image is opened, the browser can list, import, export, and delete save folders, edit supported FFXII saves, and download a complete `.ps2` card copy. The exported card is reopened and checked before download. The original card file is never overwritten.

## Features

- Edit Gil, steps, and play time.
- Edit level, experience, LP, HP, MP, and attributes for the six main characters.
- Inspect consumables, weapons, armor and shields, accessories, ammunition, and loot. Each known item is shown with its name and save ID; search accepts either. Edit quantities or add an item by ID. The editor uses a free slot, updates the category total, and preserves equipment markers.
- Check the checksum and inspect files inside the selected save container.
- Open a full PS2 memory card, browse its root entries, import and export flat `.PSU` save folders, and delete save folders from the in-browser card copy.
- Choose among FFXII saves on a card, edit one at a time, and download a validated complete card copy.

Card management currently accepts standard raw 512-byte-page cards (with or without ECC spare bytes) and flat PSU folders. PSU archives containing nested directories, compressed `.vm2` cards, and MAX/CBS containers are not supported. Keep a backup of the original card image before using any memory-card editor.

Names use the English Final Fantasy XII: The Zodiac Age item tables, mapped to the recognized PS2 inventory ranges. IDs remain visible in the byte order used by PS2 save references, so you can verify each mapping even when a name is unavailable.

## Format references

- [myMCpp memory card format and filesystem reference](https://github.com/PCSX2/myMCpp/blob/master/docs/memcard.md)
- [myMCpp PS2 memory card implementation](https://github.com/PCSX2/myMCpp/blob/master/src/core/formats/PS2MemoryCard.cpp)
- [mymc PSU/EMS parser](https://github.com/ps2dev/mymc/blob/master/ps2save.py)
- [Final Fantasy XII PS2 save format guide](https://gamefaqs.gamespot.com/ps2/459841-final-fantasy-xii/faqs/59603)
- [ff12tza-utils item identifier tables](https://github.com/LuminaSapphira/ff12tza-utils)

See [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md) for the item-name data license.
