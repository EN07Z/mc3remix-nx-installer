// Streams the generated zip directly to disk as a normal browser download
// without holding the multi-GB archive in memory.
// From renut_nx_ultimate_installer / nfsmw-nx-installer (GPL-3.0).

const jobs = new Map();

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'download') {
    const [port, ack] = event.ports;
    jobs.set(data.id, { port, size: data.size, filename: data.filename });
    ack.postMessage('registered');
  } else if (data.type === 'claim') {
    event.waitUntil(self.clients.claim());
  }
});

self.addEventListener('fetch', (event) => {
  const match = /\/download\/([\w-]+)\/[^/]+$/.exec(new URL(event.request.url).pathname);
  if (!match) return;
  const job = jobs.get(match[1]);
  if (!job) return;
  jobs.delete(match[1]);
  event.respondWith(serveDownload(job));
});

function serveDownload(job) {
  const { port } = job;
  const stream = new ReadableStream(
    {
      start(controller) {
        port.onmessage = ({ data }) => {
          if (data.type === 'chunk') controller.enqueue(new Uint8Array(data.buffer));
          else if (data.type === 'end') controller.close();
          else if (data.type === 'error') controller.error(new Error(data.message));
        };
      },
      pull() {
        port.postMessage({ type: 'pull' });
      },
      cancel() {
        port.postMessage({ type: 'cancel' });
      },
    },
    { highWaterMark: 4 },
  );
  const headers = {
    'Content-Type': 'application/zip',
    'Content-Disposition': `attachment; filename="${job.filename}"`,
  };
  if (Number.isFinite(job.size)) headers['Content-Length'] = String(job.size);
  return new Response(stream, { headers });
}
