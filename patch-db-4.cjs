const fs = require('fs');
let code = fs.readFileSync('src/lib/db.ts', 'utf8');

code = code.replace(/if \(!includeDrafts && p.status !== 'published'\) return;/g, 
  "if (!includeDrafts && p.status !== 'published' && p.status !== undefined) return;");

fs.writeFileSync('src/lib/db.ts', code);
