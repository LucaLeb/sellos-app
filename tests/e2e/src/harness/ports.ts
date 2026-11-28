import net from 'node:net';

export async function allocatePort(host = '127.0.0.1'): Promise<number> {
  return new Promise<number>((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on('error', reject);
    server.listen(0, host, () => {
      const addr = server.address();
      if (!addr || typeof addr === 'string') {
        server.close();
        reject(new Error('Failed to allocate ephemeral TCP port'));
        return;
      }
      const { port } = addr;
      server.close((closeErr) => {
        if (closeErr) {
          reject(closeErr);
          return;
        }
        resolve(port);
      });
    });
  });
}

export async function allocatePorts(
  count: number,
  host = '127.0.0.1',
): Promise<number[]> {
  const ports = new Set<number>();
  while (ports.size < count) {
    ports.add(await allocatePort(host));
  }
  return Array.from(ports);
}
