const fs = require('fs');
let code = fs.readFileSync('src/components/views/DashboardView.tsx', 'utf8');

const targetState = "  const [blogEditorTab, setBlogEditorTab] = useState<'visual' | 'code'>('visual');";
const newState = `  const [blogEditorTab, setBlogEditorTab] = useState<'visual' | 'code'>('visual');
  const [isGeneratingPosts, setIsGeneratingPosts] = useState(false);
  const [generationProgress, setGenerationProgress] = useState<{current: number, total: number, message: string} | null>(null);

  const handleGeneratePosts = async (count: number) => {
    setIsGeneratingPosts(true);
    setGenerationProgress({ current: 0, total: count, message: 'Starting generation...' });
    
    let successes = 0;
    
    const topics = [
      'Software development trends in Nigeria',
      'The future of website development for businesses',
      'Mobile app development best practices',
      'Artificial intelligence in education',
      'Cloud technology for Nigerian startups',
      'Digital transformation for local businesses',
      'Cybersecurity awareness for students',
      'TonyGists App Store: A new era',
      'How to use TonyGists Smart Test Hub',
      'Online learning vs traditional classrooms',
      'CBT examinations in Nigeria',
      'School management systems for productivity',
      'Website development for business growth',
      'Digital marketing strategies for 2026',
      'Business automation tools you need',
      'TonyGists HR Management overview',
      'TonyGists Location Tracker for logistics',
      'Internet technology updates in Nigeria',
      'The TonyGists TV and Radio platforms',
      'Digital education solutions for schools',
      'Customer management with digital tools',
      'TonyGists Converter and utility apps',
      'Why every business needs a website',
      'TonyGists Bible app features',
      'TonyGists Screen Recorder for creators',
      'Productivity apps for students',
      'Cloud-based systems vs on-premise',
      'TonyGists Browser speed and privacy',
      'Online examinations made easy',
      'Technology innovations in Nigeria'
    ];
    
    for (let i = 1; i <= count; i++) {
      setGenerationProgress({ current: i, total: count, message: \`Generating post \${i}/\${count}...\` });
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
    }
    
    setGenerationProgress(null);
    setIsGeneratingPosts(false);
    alert(\`Successfully generated and published \${successes} out of \${count} posts.\`);
    reloadAllAdminData();
  };
`;

code = code.replace(targetState, newState);
fs.writeFileSync('src/components/views/DashboardView.tsx', code);
console.log("Patched states");
