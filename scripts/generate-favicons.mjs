/**
 * Browser icons, app icons and the square brand icon, all from the "bag n" mark.
 * Full-bleed red: no transparent or white corners in tabs, on phones or in Google.
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const shopDir = path.join(root, "apps/storefront/public");
const adminIconDir = path.join(root, "apps/admin/public/admin/icons");

/** The mark is 100 wide and 134 tall (handle included), starting at y = -34. */
function iconSvg(scale) {
  const x = 512 - 50 * scale;
  const y = 512 - 33 * scale;
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024"><rect width="1024" height="1024" fill="#e11d2e"/><g transform="translate(${x} ${y}) scale(${scale})"><path d="M8 0H78A22 22 0 0 1 100 22V100H68V52a18 18 0 0 0-36 0V100H0V8A8 8 0 0 1 8 0Z" fill="#fff"/><path d="M23 3V-4a25 24 0 0 1 50 0V3" fill="none" stroke="#fff" stroke-width="12"/></g></svg>`,
  );
}

/** Tab icons fill more of the square so the bag still reads at 16px. */
const tabIcon = iconSvg(6.3);
/** Stays inside the circle that Android, Gmail and our emails crop to. */
const appIcon = iconSvg(4.7);

async function write(svg, size, dir, name) {
  await sharp(svg)
    .resize(size, size)
    .png({ compressionLevel: 9 })
    .toFile(path.join(dir, name));
  console.log(`Wrote ${name}`);
}

for (const size of [16, 32, 48, 96, 144]) {
  await write(tabIcon, size, shopDir, `favicon-${size}.png`);
}
await write(tabIcon, 32, shopDir, "favicon.ico");
for (const size of [180, 192, 512]) {
  await write(appIcon, size, shopDir, `favicon-${size}.png`);
  await write(appIcon, size, adminIconDir, `icon-${size}.png`);
}
await write(appIcon, 512, shopDir, "logo.png");
await write(appIcon, 512, path.join(shopDir, "brand"), "buyntry-icon-512.png");
