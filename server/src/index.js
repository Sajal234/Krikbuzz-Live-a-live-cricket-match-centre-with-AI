import { createServer } from 'node:http';
import { createApp } from './app.js';
import { loadConfig } from './config.js';

const { PORT } = loadConfig();
const server = createServer(createApp());

server.listen(PORT, () => {
  console.log(`Krikbuzz API listening on port ${PORT}`);
});
