import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../dist/', import.meta.url));
const port = Number(process.env.PORT ?? 4173);
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.txt': 'text/plain; charset=utf-8' };

createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url, 'http://localhost').pathname;
    const relative = pathname === '/' ? 'index.html' : pathname.slice(1);
    if (relative.split('/').includes('..')) { response.writeHead(400).end('Bad request'); return; }
    const filename = path.join(root, relative);
    const data = await readFile(filename);
    response.writeHead(200, { 'Content-Type': types[path.extname(filename)] ?? 'application/octet-stream' }).end(data);
  } catch (error) {
    if (error.code === 'ENOENT') { response.writeHead(404).end('Not found'); return; }
    console.error(error);
    response.writeHead(500).end('Internal server error');
  }
}).listen(port, () => console.log(`Gallery: http://localhost:${port}`));
