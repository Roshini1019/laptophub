import http from 'node:http';
import { createDatabase } from './src/db.js';
import { createRequestHandler } from './src/app.js';

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';
const db = createDatabase();
const handler = createRequestHandler(db);

const server = http.createServer(handler);

server.listen(PORT, HOST, () => {
  console.log(`LaptopHub server running at http://${HOST}:${PORT}`);
});
