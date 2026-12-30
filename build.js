// Run: node build.js   Packs src/ into one file that opens by double-click.
const fs = require('fs'), path = require('path'), r = f => fs.readFileSync(path.join(__dirname, 'src', f), 'utf8');
const html = r('index.html').replace('<link rel="stylesheet" href="styles.css">', () => '<style>\n' + r('styles.css') + '</style>')
  .replace(/<script src="(\w+\.js)"><\/script>/g, (_, f) => '<script>\n' + r(f) + '</script>');
const icon = 'data:image/svg+xml;base64,' + Buffer.from(r('icon.svg')).toString('base64');
fs.writeFileSync(path.join(__dirname, 'SmartBox Factory.html'), html.replace(/"icon\.svg"/g, () => '"' + icon + '"'));
