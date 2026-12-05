// Profile photo (Ewen, 05/12): any picture, cut to a centred square and reduced to 256 × 256 px JPEG
// before it leaves the phone (about 20 to 40 KB).
const SIZE = 256;

export async function squarePhoto(file: File): Promise<Blob> {
  if (!/^image\//.test(file.type)) throw new Error('Choisis une image.');
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, ko) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => ko(new Error('Cette image ne s’ouvre pas. Essaie une autre photo.'));
      i.src = url;
    });
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    const c = document.createElement('canvas');
    c.width = c.height = SIZE;
    const ctx = c.getContext('2d');
    if (!ctx) throw new Error('Impossible de préparer la photo sur cet appareil.');
    ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, SIZE, SIZE);
    const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/jpeg', 0.85));
    if (!blob) throw new Error('Impossible de préparer la photo sur cet appareil.');
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}
