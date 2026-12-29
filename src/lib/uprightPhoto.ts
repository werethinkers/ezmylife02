/*
 * Phones often save a photo sideways with a note (EXIF orientation) saying how to turn it. Browsers
 * follow the note, but an image model may read the raw pixels and return the picture sideways. Such
 * photos are turned upright here before they are sent. Every other photo is sent untouched.
 */

/** The EXIF orientation of a JPEG, 1 to 8. 1 means upright, and is also the answer when there is no note. */
export function jpegOrientation(b: Uint8Array): number {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (b.length < 4 || v.getUint16(0) !== 0xffd8) return 1;
  for (let i = 2; i + 4 <= b.length && b[i] === 0xff && b[i + 1] !== 0xda; ) {
    const size = v.getUint16(i + 2);
    const tiff = i + 10; // after the marker, the size and "Exif\0\0"
    if (b[i + 1] === 0xe1 && tiff + 8 <= b.length && v.getUint32(i + 4) === 0x45786966) {
      const little = v.getUint16(tiff) === 0x4949;
      const ifd = tiff + v.getUint32(tiff + 4, little);
      if (ifd + 2 > b.length) return 1;
      const entries = v.getUint16(ifd, little);
      for (let e = 0; e < entries; e++) {
        const at = ifd + 2 + e * 12;
        if (at + 12 > b.length) return 1;
        if (v.getUint16(at, little) === 0x0112) {
          const o = v.getUint16(at + 8, little);
          return o >= 1 && o <= 8 ? o : 1;
        }
      }
      return 1;
    }
    i += 2 + size;
  }
  return 1;
}

/** The same photo with its pixels upright, at full size. Photos that are already upright come back as they are. */
export async function uprightPhoto(file: File): Promise<File> {
  // The note sits at the start of the file, in a block of at most 64 KB.
  const head = new Uint8Array(await file.slice(0, 256 * 1024).arrayBuffer());
  if (jpegOrientation(head) === 1) return file;

  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    canvas.getContext("2d")?.drawImage(img, 0, 0);
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.95));
    if (!blob) throw new Error("no picture");
    return new File([blob], file.name, { type: "image/jpeg" });
  } catch {
    throw new Error(`${file.name} couldn't be opened. Please save it again as JPG or PNG, or try a smaller photo.`);
  } finally {
    URL.revokeObjectURL(url);
  }
}
