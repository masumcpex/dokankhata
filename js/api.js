export async function resizeImage(file, maxDim = 1024, quality = 0.82) {
  const bmp = await createImageBitmap(file).catch(() => null);
  if (!bmp) throw new Error(L('ছবিটি পড়া যায়নি', 'Could not read this image'));

  const scale = Math.min(1, maxDim / Math.max(bmp.width, bmp.height));
  const width = Math.max(1, Math.round(bmp.width * scale));
  const height = Math.max(1, Math.round(bmp.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.getContext('2d').drawImage(bmp, 0, 0, width, height);

  const toBlobAsync = (type, q) =>
    new Promise((res) => canvas.toBlob((b) => res(b), type, q));


  let q = quality;
  let blob = await toBlobAsync('image/webp', q);
  const targetBytes = 350 * 1024; 

  if (blob && file.size > targetBytes) {
    while (blob.size > targetBytes && q > 0.55) {
      q = Number((q - 0.08).toFixed(2));
      const next = await toBlobAsync('image/webp', q);
      if (!next) break;
      blob = next;
    }
    return { blob, ext: 'webp', mime: 'image/webp' };
  }

  if (blob) return { blob, ext: 'webp', mime: 'image/webp' };

  const jpegBlob = await toBlobAsync('image/jpeg', quality);
  if (!jpegBlob) throw new Error('image');
  return { blob: jpegBlob, ext: 'jpg', mime: 'image/jpeg' };
}

export async function uploadImage(file, maxDim = 1024) {
  const { blob, ext, mime } = await resizeImage(file, maxDim);
  const path = `${S.shop.id}/${crypto.randomUUID()}.${ext}`;
  const r = await S.sb.storage
    .from('shop-assets')
    .upload(path, blob, { contentType: mime, cacheControl: '31536000' });
  if (r.error) {
    const e = new Error(explain(r.error));
    throw e;
  }
  return S.sb.storage.from('shop-assets').getPublicUrl(path).data.publicUrl;
}
