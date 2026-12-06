import http from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadConfig } from './config.mjs';
import { OmniDatabase } from './db.mjs';
import { PostScheduler } from './scheduler.mjs';
import { createRequestHandler } from './router.mjs';

export function startServer(customConfig = null) {
  const config = customConfig || loadConfig();
  const db = new OmniDatabase(config);
  const scheduler = new PostScheduler(db, config.schedulerIntervalMs);
  const handler = createRequestHandler({ db, config, scheduler });
  const server = http.createServer(handler);
  let ipv6Server = null;

  scheduler.start();

  return new Promise((resolve) => {
    server.listen(config.port, config.host, () => {
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : config.port;

      const finishResolve = () => {
        resolve({
          server,
          ipv6Server,
          db,
          scheduler,
          config,
          port,
          url: `http://${config.host === '0.0.0.0' ? '127.0.0.1' : config.host}:${port}`,
          close: () =>
            new Promise((done) => {
              scheduler.stop();
              const closePrimary = () => {
                server.close(() => {
                  db.close();
                  done();
                });
              };
              if (ipv6Server) {
                ipv6Server.close(() => closePrimary());
              } else {
                closePrimary();
              }
            }),
        });
      };

      // Also listen on IPv6 loopback (::1) so http://localhost:<port> works if Android/Chrome resolves localhost to ::1 first
      if (config.host === '127.0.0.1') {
        const s6 = http.createServer(handler);
        s6.once('error', () => {
          ipv6Server = null;
          finishResolve();
        });
        s6.listen(port, '::1', () => {
          ipv6Server = s6;
          finishResolve();
        });
      } else {
        finishResolve();
      }
    });
  });
}

// Run directly when launched as entrypoint
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const instance = await startServer();
  console.log(`OmniPost Personal Studio running at ${instance.url} (and http://localhost:${instance.port})`);

  const shutdown = async () => {
    await instance.close();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
