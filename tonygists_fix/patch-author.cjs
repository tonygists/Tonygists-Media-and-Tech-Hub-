const fs = require('fs');
let code = fs.readFileSync('src/components/views/BlogView.tsx', 'utf8');

code = code.replace(/By \{post.authorName\}/g, "By {post.authorName || 'Tonygists Editorial Team'}");
code = code.replace(/\{currentPost.authorName\}/g, "{currentPost.authorName || 'Tonygists Editorial Team'}");
code = code.replace(/"name": currentPost.authorName \|\| 'Tony Odijie',/g, `"name": currentPost.authorName || 'Tonygists Editorial Team',`);

fs.writeFileSync('src/components/views/BlogView.tsx', code);
