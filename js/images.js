// Picture catalog and loading.
// A picture descriptor is plain data so it can be saved with the game:
//   { kind: 'photo', id, category } | { kind: 'art', id } | { kind: 'upload', id, data }

import { ARTWORKS, artUrl } from './art.js';

const PHOTOS = {
  nature: ['1506905925346-21bda4d32df4', '1441974231531-c6227db76b6e', '1469474968028-56623f02e42e', '1447752875215-b2761acb3c5d'],
  city: ['1449824913935-59a10b8d2000', '1651408451633-ff492f347ec1', '1514565131-fce0801e5785', '1477959858617-67f85cf4f1df'],
  abstract: ['1558591710-4b4a1ae0f04d', '1557672172-298e090bd0f1', '1541701494587-cb58502866ab'],
  animals: ['1564349683136-77e08dba1ef7', '1583337130417-3346a1be7dee', '1546026423-cc4642628d2b', '1559827260-dc66d52bef19'],
  space: ['1446776877081-d282a0f896e2', '1502134249126-9f3755a50d78', '1419242902214-272b3f66ee7a', '1446776653964-20c1d3a81b06'],
};

export const CATEGORIES = [
  { id: 'nature', label: 'Nature' },
  { id: 'city', label: 'City' },
  { id: 'abstract', label: 'Abstract' },
  { id: 'animals', label: 'Animals' },
  { id: 'space', label: 'Space' },
  { id: 'originals', label: 'Originals' },
];

const photoUrl = (id, size) =>
  `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&crop=entropy&w=${size}&h=${size}&q=80`;

export function picturesIn(category) {
  if (category === 'originals') return ARTWORKS.map((a) => ({ kind: 'art', id: a.id, title: a.title }));
  return (PHOTOS[category] || []).map((id, i) => ({ kind: 'photo', id, category, title: `Photo ${i + 1}` }));
}

export function pictureKey(p) {
  return p ? `${p.kind}:${p.id}` : '';
}

export function samePicture(a, b) {
  return !!a && !!b && pictureKey(a) === pictureKey(b);
}

export function categoryOf(p) {
  if (!p) return 'nature';
  if (p.kind === 'art') return 'originals';
  if (p.kind === 'photo') return p.category || 'nature';
  return 'upload';
}

export function randomPicture(category, avoid) {
  const list = picturesIn(category).filter((p) => !samePicture(p, avoid));
  const pool = list.length ? list : picturesIn('originals');
  return pool[Math.floor(Math.random() * pool.length)];
}

export function nextPicture(p) {
  const cat = categoryOf(p);
  const list = picturesIn(cat === 'upload' ? 'originals' : cat);
  const i = list.findIndex((x) => samePicture(x, p));
  return list[(i + 1) % list.length];
}

export function thumbUrl(p) {
  if (p.kind === 'photo') return Promise.resolve(photoUrl(p.id, 320));
  if (p.kind === 'art') return artUrl(p.id, 240);
  return Promise.resolve(p.data);
}

function loadImage(url, timeout = 15000) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    let done = false;
    const timer = setTimeout(() => {
      if (done) return;
      done = true;
      img.src = '';
      reject(new Error('timeout'));
    }, timeout);
    img.onload = async () => {
      if (done) return;
      try {
        if (img.decode) await img.decode();
      } catch {}
      done = true;
      clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      reject(new Error('load failed'));
    };
    img.src = url;
  });
}

// Resolve a picture to something the board can paint: { url, w, h }.
export async function loadPicture(p) {
  let url;
  if (p.kind === 'photo') url = photoUrl(p.id, 1200);
  else if (p.kind === 'art') url = await artUrl(p.id, 1200);
  else url = p.data;
  const img = await loadImage(url);
  return { url, w: img.naturalWidth || 1, h: img.naturalHeight || 1 };
}

// Make an uploaded photo into a square JPEG small enough to save with the game.
export async function processUpload(file) {
  if (!file || !file.type.startsWith('image/')) throw new Error('not an image');
  let source;
  let w;
  let h;
  try {
    source = await createImageBitmap(file, { imageOrientation: 'from-image' });
    w = source.width;
    h = source.height;
  } catch {
    const url = URL.createObjectURL(file);
    try {
      source = await loadImage(url);
      w = source.naturalWidth;
      h = source.naturalHeight;
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 0);
    }
  }
  const side = Math.min(w, h);
  const out = Math.min(1080, side);
  const canvas = document.createElement('canvas');
  canvas.width = out;
  canvas.height = out;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, (w - side) / 2, (h - side) / 2, side, side, 0, 0, out, out);
  if (source.close) source.close();
  return { kind: 'upload', id: `upload-${Date.now()}`, title: 'Your photo', data: canvas.toDataURL('image/jpeg', 0.86) };
}
