const express = require('express');
const path = require('path');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const ROOT_DIR = __dirname;

app.disable('x-powered-by');

app.use('/js', express.static(path.join(ROOT_DIR, 'js')));
app.use('/icons', express.static(path.join(ROOT_DIR, 'icons')));

app.get('/styles.css', (req, res) => {
  res.sendFile(path.join(ROOT_DIR, 'styles.css'));
});

app.get('/', (req, res) => {
  res.sendFile(path.join(ROOT_DIR, 'index.html'));
});

app.get('*', (req, res) => {
  if (path.extname(req.path)) {
    res.status(404).end();
    return;
  }
  res.sendFile(path.join(ROOT_DIR, 'index.html'));
});

app.listen(PORT, HOST, () => {
  console.log(`The Last Matchstick listening on http://${HOST}:${PORT}`);
});
