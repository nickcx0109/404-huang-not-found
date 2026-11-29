import { readFile } from 'node:fs/promises';

export async function contactSheet(browser, shots, path) {
  const images = await Promise.all(shots.map(async ({ file, seconds }) => ({
    url: 'data:image/jpeg;base64,' + (await readFile(file)).toString('base64'),
    title: seconds.toFixed(1) + ' s',
  })));
  const columns = Math.min(4, images.length);
  const page = await browser.newPage({ viewport: { width: columns * 324, height: 1 } });
  try {
    await page.setContent('<style>body{margin:0;background:#16181d;color:white;font:16px sans-serif}' +
      'main{display:grid;grid-template-columns:repeat(' + columns + ',1fr)}' +
      'figure{margin:2px}img{width:100%;display:block}figcaption{padding:4px}</style><main></main>');
    await page.evaluate(async images => {
      const main = document.querySelector('main');
      for (const { url, title } of images) {
        const tile = document.createElement('figure');
        const image = new Image();
        image.src = url;
        const caption = document.createElement('figcaption');
        caption.textContent = title;
        tile.append(image, caption);
        main.append(tile);
        await image.decode();
      }
    }, images);
    await page.screenshot({ path, type: 'jpeg', quality: 90, fullPage: true });
  } finally {
    await page.close();
  }
}
