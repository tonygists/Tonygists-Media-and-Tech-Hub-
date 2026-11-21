const fs = require('fs');
let code = fs.readFileSync('src/components/views/DashboardView.tsx', 'utf8');

const targetLoop = `    for (let i = 1; i <= count; i++) {
      setGenerationProgress({ current: i, total: count, message: \\\`Generating post \\\${i}/\\\${count}...\\\` });
      try {
        const topic = topics[(i - 1) % topics.length];
        const res = await fetch('/api/admin/blog/generate-single', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ topic })
        });
        if (res.ok) {
          successes++;
        }
      } catch (e) {
        console.warn("Failed to generate post " + i, e);
      }
    }`;

const newLoop = `    for (let i = 1; i <= count; i++) {
      let success = false;
      let retries = 0;
      while (!success && retries < 3) {
        setGenerationProgress({ current: i, total: count, message: \`Generating post \${i}/\${count}\${retries > 0 ? ' (Retry ' + retries + ')' : ''}...\` });
        try {
          const topic = topics[(i - 1 + retries) % topics.length];
          const res = await fetch('/api/admin/blog/generate-single', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ topic })
          });
          if (res.ok) {
            successes++;
            success = true;
          } else if (res.status === 409) {
            retries++;
            console.warn("Duplicate, retrying...");
          } else {
            retries++;
          }
        } catch (e) {
          console.warn("Failed to generate post " + i, e);
          retries++;
        }
      }
    }`;

code = code.replace(targetLoop, newLoop);
fs.writeFileSync('src/components/views/DashboardView.tsx', code);
console.log("Patched dash retry");
