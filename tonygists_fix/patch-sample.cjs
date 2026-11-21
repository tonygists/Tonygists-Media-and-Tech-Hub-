const fs = require('fs');
let code = fs.readFileSync('src/lib/sampleDiscussions.ts', 'utf8');

const start = code.indexOf('export function getSampleCommentsForPost(');
if (start > -1) {
  const end = code.indexOf('export function generateSampleCommentsForPosts(');
  const newContent = `export function getSampleCommentsForPost(postId: string, postTitle: string = 'Article', category: string = 'Technology', baseDate?: any): Comment[] { return []; }\n\n`;
  code = code.substring(0, start) + newContent + code.substring(end);
  
  const genStart = code.indexOf('export function generateSampleCommentsForPosts(');
  const genEnd = code.length;
  const newGen = `export function generateSampleCommentsForPosts(posts: BlogPost[]): Comment[] { return []; }\n`;
  code = code.substring(0, genStart) + newGen;
  
  fs.writeFileSync('src/lib/sampleDiscussions.ts', code);
  console.log("Sample comments successfully cleared.");
}
