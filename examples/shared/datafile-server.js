#!/usr/bin/env node

/**
 * Copyright 2026, Optimizely
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 * https://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

/**
 * Simple HTTP server to serve the datafile for testing polling project config manager
 * Runs at http://localhost:PORT
 *
 * It listens on the loopback interface only, so it can't be reached from other machines on the network.
 */

const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = 8910;
// Loopback only. Without a host, Node listens on every network interface.
const HOST = 'localhost';
const datafilePath = path.join(__dirname, 'datafile.json');

// Plain HTTP is intended here: this is a local test server for the examples. It only listens on localhost
// (see HOST) and serves the sample datafile.json, so nothing sensitive crosses a network.
// nosemgrep: problem-based-packs.insecure-transport.js-node.using-http-server.using-http-server
const server = http.createServer((req, res) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);

  // Read and serve the datafile
  fs.readFile(datafilePath, 'utf8', (err, data) => {
    if (err) {
      console.error('Error reading datafile:', err);
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Failed to read datafile' }));
      return;
    }

    // Set CORS headers for cross-origin requests
    res.writeHead(200, {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    });

    res.end(data);
  });
});

server.listen(PORT, HOST, () => {
  console.log(`\n=== Datafile Server Started ===`);
  console.log(`Server running at http://${HOST}:${PORT}`);
  console.log(`Serving datafile from: ${datafilePath}`);
  console.log(`\nPress Ctrl+C to stop the server\n`);
});

// Handle graceful shutdown
const shutdown = () => {
  console.log('\n\nShutting down datafile server...');
  server.close(() => {
    console.log('Server stopped');
    process.exit(0);
  });
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
