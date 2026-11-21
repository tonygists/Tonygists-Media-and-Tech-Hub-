const fs = require('fs');
let code = fs.readFileSync('src/data/mockData.ts', 'utf8');

const fallbackPostsStart = code.indexOf('export const FALLBACK_POSTS: BlogPost[] = [');
if (fallbackPostsStart > -1) {
  const fallbackPostsEnd = code.indexOf('];', fallbackPostsStart) + 2;
  const newContent = `export const FALLBACK_POSTS: BlogPost[] = [];`;
  code = code.substring(0, fallbackPostsStart) + newContent + code.substring(fallbackPostsEnd);
  fs.writeFileSync('src/data/mockData.ts', code);
  console.log("FALLBACK_POSTS successfully cleared.");
} else {
  console.log("FALLBACK_POSTS not found.");
}
