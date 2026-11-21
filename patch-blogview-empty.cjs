const fs = require('fs');
let code = fs.readFileSync('src/components/views/BlogView.tsx', 'utf8');

const oldText = `<p className="text-sm text-slate-400">No blog posts found matching your current filter filters.</p>`;
const newText = `<p className="text-sm text-slate-400">{posts.length === 0 ? "No posts published yet." : "No blog posts found matching your current filters."}</p>`;

code = code.replace(oldText, newText);
fs.writeFileSync('src/components/views/BlogView.tsx', code);
