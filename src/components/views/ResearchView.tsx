import React, { useState } from 'react';
import { 
  GraduationCap, Search, BookOpen, ExternalLink, Sparkles, 
  HelpCircle, CheckCircle, FileText, Share2, Clipboard, ArrowRight, Layers
} from 'lucide-react';

interface ResearchViewProps {
  isDarkMode: boolean;
}

export const ResearchView: React.FC<ResearchViewProps> = ({ isDarkMode }) => {
  const [copied, setCopied] = useState(false);
  const portalUrl = 'https://research.tonygists.name.ng/';

  const handleCopyLink = () => {
    navigator.clipboard.writeText(portalUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const researchOfferings = [
    {
      title: "Academic Project Writing & Review",
      desc: "Comprehensive formatting, structure alignment, literature reviews, and citations tailored for university standards.",
      icon: BookOpen,
      tag: "Pro Consulting"
    },
    {
      title: "Plagiarism Verification & Editing",
      desc: "Accurate Turnitin checking, document refinement, paraphrasing, and reference optimization guides.",
      icon: Search,
      tag: "100% Unique"
    },
    {
      title: "Technical Assignment Support",
      desc: "Practical assignments, programming tasks, case studies, and quantitative data analysis methodologies.",
      icon: GraduationCap,
      tag: "All Majors"
    }
  ];

  return (
    <div className="animate-fadeIn pb-16">
      
      {/* Page Header Banner */}
      <div className={`p-8 md:p-12 text-left border-b ${
        isDarkMode 
          ? 'bg-gradient-to-r from-rose-950/20 via-blue-950/10 to-transparent border-slate-900' 
          : 'bg-gradient-to-r from-rose-50 via-blue-50 to-transparent border-slate-200'
      }`}>
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
          <div className="space-y-3">
            <div className="flex items-center space-x-2">
              <span className="w-2 h-2 rounded-full bg-[#EC4899]"></span>
              <span className="font-mono font-bold text-[10px] text-[#DB2777] dark:text-[#F472B6] uppercase tracking-widest bg-[#EC4899]/10 px-2.5 py-0.5 rounded-lg">
                Interactive Portal
              </span>
            </div>
            <h2 className="font-display font-black text-2xl md:text-3xl text-[#10152B] dark:text-white tracking-tight leading-tight">
              TonyGists Research &amp; Assignment Assistance
            </h2>
            <p className="text-xs md:text-sm text-slate-600 dark:text-slate-400 max-w-2xl font-normal leading-relaxed">
              Your trusted study partner. Acquire scholarly source files, structured templates, Turnitin-compliant write-ups, and step-by-step assistance for academic coursework.
            </p>
          </div>
          
          <div className="flex flex-wrap gap-3 shrink-0">
            <button 
              onClick={handleCopyLink}
              className="px-4 py-2.5 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-800 hover:border-slate-450 dark:hover:border-slate-700 transition-all flex items-center space-x-2 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300 shadow-sm active:scale-97 cursor-pointer"
            >
              <Share2 className="w-4 h-4 text-rose-500" />
              <span>{copied ? 'Copied Link!' : 'Share Page'}</span>
            </button>
            <a 
              href={portalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-2.5 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white shadow-md hover:shadow-rose-600/10 transition-all flex items-center space-x-2 cursor-pointer hover:scale-102 active:scale-97"
            >
              <span>Launch Site Directly</span>
              <ExternalLink className="w-4 h-4" />
            </a>
          </div>
        </div>
      </div>

      {/* Main Layout containing both the Embedded Frame and Sidebar Information */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-8">
        
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          
          {/* LEFT: Complete iframe Embedded Port */}
          <div className="lg:col-span-8 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2 text-left">
                <Layers className="w-4 h-4 text-rose-500" />
                <span className="font-mono text-xs font-bold text-slate-500 dark:text-slate-400">EMBEDDED PORTAL CONSOLE</span>
              </div>
              <div className="text-[10px] font-mono text-slate-400 dark:text-slate-500 flex items-center space-x-1">
                <span>Domain:</span>
                <span className="underline select-all text-rose-600 dark:text-rose-400">{portalUrl}</span>
              </div>
            </div>

            {/* Embedded Web Frame container */}
            <div className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-3xl overflow-hidden shadow-2xl relative group">
              
              {/* Address bar / Frame chrome */}
              <div className="bg-slate-100 dark:bg-slate-900 px-4 py-2.5 border-b border-slate-200 dark:border-slate-850 flex items-center justify-between">
                <div className="flex items-center space-x-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-red-500/80"></span>
                  <span className="w-2.5 h-2.5 rounded-full bg-yellow-500/80"></span>
                  <span className="w-2.5 h-2.5 rounded-full bg-green-500/80"></span>
                </div>
                <div className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-lg px-3 py-1 text-[10px] font-mono text-slate-500 max-w-sm truncate w-full mx-4 flex items-center justify-center space-x-1.5">
                  <span className="text-emerald-500">🔒</span>
                  <span className="truncate">{portalUrl}</span>
                </div>
                <div className="w-12"></div>
              </div>

              {/* The Sandbox Frame */}
              <div className="relative w-full aspect-video md:h-[680px]">
                <iframe 
                  src={portalUrl || undefined}
                  title="Tonygists Research & Assignment Assistance Portal"
                  className="w-full h-full border-0 bg-white"
                  sandbox="allow-same-origin allow-scripts allow-popups allow-forms"
                  loading="lazy"
                />
              </div>
            </div>
          </div>

          {/* RIGHT: Quick consultation card & detail blocks */}
          <div className="lg:col-span-4 space-y-6">
            
            {/* Quick Consulting Pitch Card */}
            <div className={`p-6 rounded-3xl border text-left space-y-6 relative overflow-hidden ${
              isDarkMode 
                ? 'bg-slate-950/60 border-slate-900' 
                : 'bg-white border-slate-200 shadow-xl'
            }`}>
              <div className="absolute top-0 right-0 w-24 h-24 bg-rose-500/5 rounded-full blur-xl -z-10"></div>
              
              <div className="space-y-2">
                <h4 className="font-display font-bold text-sm text-slate-900 dark:text-white uppercase tracking-wider flex items-center space-x-1.5">
                  <Sparkles className="w-4 h-4 text-amber-500" />
                  <span>How We Help You Excel</span>
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-normal leading-relaxed">
                  Struggling with writing deadlines? Tonygists Research streamlines assignments, proofreading, and structuring so you can focus on mastering your discipline.
                </p>
              </div>

              {/* Offerings list */}
              <div className="space-y-4">
                {researchOfferings.map((item, idx) => (
                  <div key={idx} className="flex gap-4 items-start p-3 hover:bg-slate-100/50 dark:hover:bg-rose-550/5 rounded-2xl transition-all">
                    <div className="p-2 ml-1 rounded-xl bg-rose-500/10 text-rose-500 mt-0.5 shrink-0">
                      <item.icon className="w-4 h-4" />
                    </div>
                    <div className="space-y-1 text-left">
                      <div className="flex items-center space-x-1.5">
                        <span className="font-display font-semibold text-xs text-slate-900 dark:text-white">{item.title}</span>
                        <span className="text-[8px] font-mono font-bold uppercase py-0.5 px-1 bg-slate-100 dark:bg-slate-900 text-slate-500 dark:text-slate-400 rounded">
                          {item.tag}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-450 leading-relaxed font-normal">
                        {item.desc}
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              {/* Action buttons */}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-900 text-center space-y-3">
                <p className="text-[10px] text-slate-500 dark:text-slate-450">
                  Ready to submit your guidelines? Start a quick query right away.
                </p>
                <a 
                  href="https://research.tonygists.name.ng/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-rose-600/10 dark:hover:bg-rose-600/20 text-slate-100 dark:text-rose-400 font-bold text-xs flex items-center justify-center space-x-1.5 border border-slate-850 transition-all cursor-pointer shadow-md active:scale-97"
                >
                  <span>Access Main Database Portal</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>

            {/* Turnitin Safety Badge */}
            <div className={`p-6 rounded-3xl border border-dashed text-left ${
              isDarkMode 
                ? 'border-slate-800 bg-slate-950/20' 
                : 'border-slate-300 bg-slate-50'
            }`}>
              <div className="flex items-start space-x-3">
                <CheckCircle className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h5 className="font-display font-bold text-xs text-[#10152B] dark:text-white">Structured Originality &amp; Citation Support</h5>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-normal font-normal">
                    Provides structured topic guidance, original reference drafting support, and formatting assistance aligned with APA, MLA, Harvard, and Chicago standards. Outcomes depend on institutional review.
                  </p>
                </div>
              </div>
            </div>

          </div>

        </div>

        {/* Rich SEO-Optimized Academic Research & Methodology Guide for AdSense */}
        <div className={`mt-12 p-6 sm:p-10 rounded-3xl border text-left space-y-10 ${
          isDarkMode 
            ? 'bg-slate-950/40 border-slate-900 text-slate-300' 
            : 'bg-white border-slate-200/80 text-slate-700 shadow-sm'
        }`}>
          <div className="space-y-4">
            <span className="text-xs font-bold text-rose-600 dark:text-rose-405 font-mono uppercase tracking-widest bg-rose-500/10 px-3 py-1 rounded-full">
              Academic Masterclass
            </span>
            <h3 className="font-display font-black text-2xl sm:text-3xl text-slate-900 dark:text-white leading-tight">
              A Comprehensive Blueprint for West African Academic Research, Project Writing & Formatting
            </h3>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 font-sans leading-relaxed">
              Writing a high-impact thesis or dissertation requires a rigorous understanding of structured research methodologies, academic citation standards, and integrity parameters. In West African universities, strict compliance with international styling formats—such as APA, IEEE, Harvard, and Chicago—is paired with rigorous verification systems like Turnitin to eradicate plagiarism. This guide serves as an authoritative reference for students, supervisors, and independent researchers.
            </p>
          </div>

          <div className="border-t border-slate-200/50 dark:border-slate-800/80 pt-8 grid grid-cols-1 md:grid-cols-2 gap-8">
            {/* Column 1 */}
            <div className="space-y-4">
              <h4 className="font-display font-bold text-base text-slate-900 dark:text-white flex items-center space-x-2">
                <span className="text-rose-500 font-mono font-black text-sm bg-rose-500/10 px-2 py-0.5 rounded mr-1">1.</span>
                <span>Structured Academic Chapters Alignment</span>
              </h4>
              <p className="text-xs sm:text-sm leading-relaxed font-sans">
                A standard academic thesis is structured into five distinct chapters. Maintaining a logical flow of evidence from the introduction to the conclusion is critical:
              </p>
              <ul className="list-disc pl-5 space-y-2 text-xs sm:text-sm font-sans">
                <li>
                  <strong className="text-slate-900 dark:text-white">Chapter 1: Introduction & Context:</strong> Establish the background, statement of the problem, research questions, hypotheses, and scope. The problem statement must be concise and clearly demonstrate a gap in the existing literature.
                </li>
                <li>
                  <strong className="text-slate-900 dark:text-white">Chapter 2: Literature Review:</strong> Perform a comprehensive review of theoretical frameworks, conceptual definitions, and empirical studies. Avoid a simple list of summaries; instead, critically evaluate and synthesize previous findings.
                </li>
                <li>
                  <strong className="text-slate-900 dark:text-white">Chapter 3: Methodology & Research Design:</strong> Detail the research design (survey, experimental, or mixed-mode), target population, sampling techniques (randomized, purposive), data collection instruments, and statistical tools for analysis.
                </li>
              </ul>
            </div>

            {/* Column 2 */}
            <div className="space-y-4">
              <h4 className="font-display font-bold text-base text-slate-900 dark:text-white flex items-center space-x-2">
                <span className="text-rose-500 font-mono font-black text-sm bg-rose-500/10 px-2 py-0.5 rounded mr-1">2.</span>
                <span>Understanding Plagiarism and Integrity Standards</span>
              </h4>
              <p className="text-xs sm:text-sm leading-relaxed font-sans">
                With the deployment of advanced software engines like Turnitin, universities maintain a low-tolerance policy towards academic dishonesty. Here is how plagiarism is analyzed and prevented:
              </p>
              <ul className="list-disc pl-5 space-y-2 text-xs sm:text-sm font-sans">
                <li>
                  <strong className="text-slate-900 dark:text-white">The Similarity Index:</strong> Turnitin compares your submission against billions of web pages, journals, and previously submitted academic works. A similarity index above 15% (or 20% depending on institutional policies) will often lead to a rejection of the manuscript.
                </li>
                <li>
                  <strong className="text-slate-900 dark:text-white">Paraphrasing Techniques:</strong> Copying paragraphs and simply replacing a few adjectives is classified as "patchwriting." True paraphrasing involves reading the source, capturing the conceptual structure, and rewriting the idea in your own voice while retaining the citation.
                </li>
                <li>
                  <strong className="text-slate-900 dark:text-white">Self-Plagiarism:</strong> Re-using sections from your own previously published papers without self-citation is an ethical violation. All prior materials must be cited.
                </li>
              </ul>
            </div>
          </div>

          <div className="border-t border-slate-200/50 dark:border-slate-800/80 pt-8 grid grid-cols-1 md:grid-cols-2 gap-8">
            {/* Column 3 */}
            <div className="space-y-4">
              <h4 className="font-display font-bold text-base text-slate-900 dark:text-white flex items-center space-x-2">
                <span className="text-rose-500 font-mono font-black text-sm bg-rose-500/10 px-2 py-0.5 rounded mr-1">3.</span>
                <span>Deciding Between APA, IEEE, and Chicago Formats</span>
              </h4>
              <p className="text-xs sm:text-sm leading-relaxed font-sans">
                The choice of citation style depends on your department and field of study. Using multiple styling guides within a single manuscript is a severe formatting error:
              </p>
              <ul className="list-disc pl-5 space-y-2 text-xs sm:text-sm font-sans">
                <li>
                  <strong className="text-slate-900 dark:text-white">APA Style (7th Edition):</strong> Standard for social sciences, business management, and education. Uses the author-date system for in-text citations (e.g., Smith, 2023) and lists the references alphabetically at the end.
                </li>
                <li>
                  <strong className="text-slate-900 dark:text-white">IEEE Style:</strong> Standard for engineering, computer science, and technical programs. Uses numerical brackets for in-text citations (e.g., [1]) corresponding to a numbered list in the references.
                </li>
                <li>
                  <strong className="text-slate-900 dark:text-white">Chicago Style (Notes-Bibliography):</strong> Standard for history and humanities. Uses superscript numbers in the text corresponding to footnotes at the bottom of the page, along with a full bibliography.
                </li>
              </ul>
            </div>

            {/* Column 4 */}
            <div className="space-y-4">
              <h4 className="font-display font-bold text-base text-slate-900 dark:text-white flex items-center space-x-2">
                <span className="text-rose-500 font-mono font-black text-sm bg-rose-500/10 px-2 py-0.5 rounded mr-1">4.</span>
                <span>Best Practices for Data Analysis and Validation</span>
              </h4>
              <p className="text-xs sm:text-sm leading-relaxed font-sans">
                Chapter 4 contains the core empirical evidence of your research. Simple descriptive graphs (pie charts, bar charts) must be backed by rigorous statistical tests:
              </p>
              <ul className="list-disc pl-5 space-y-2 text-xs sm:text-sm font-sans">
                <li>
                  <strong className="text-slate-900 dark:text-white">Quantitative Analysis:</strong> Use correlation analysis, multiple regression analysis, or ANOVA to test hypotheses. Always report the p-values and R-square coefficients to establish statistical significance.
                </li>
                <li>
                  <strong className="text-slate-900 dark:text-white">Qualitative Validation:</strong> For interview-based research, transcribe responses verbatim, apply thematic coding protocols, and validate findings through triangulation across multiple informant groups.
                </li>
                <li>
                  <strong className="text-slate-900 dark:text-white">Sample Size Calculator:</strong> Ensure your study group meets sample requirements (e.g., Cochran\'s Formula or Taro Yamane\'s Formula) to qualify as representative.
                </li>
              </ul>
            </div>
          </div>
        </div>

      </div>

    </div>
  );
};
