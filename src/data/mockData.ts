import { TechService, TechProduct, BlogPost, PortfolioItem, Certification, CustomHtmlSnippet, AboutMember, PaymentOption } from '../types';
import { IMPORTED_POSTS } from './importedPosts';
import { EXPANDED_BLOG_POSTS } from './blogArticles';

export const FALLBACK_SERVICES: TechService[] = [
  {
    id: 'tonygists-money-transfer',
    title: 'TonyGists Money Transfer',
    description: 'Fintech & Payment Technology Solutions providing modern payment gateway integrations, automated virtual accounts, tuition billing systems, and secure transaction software.',
    features: [
      'Payment Gateway Integration (Paystack, Flutterwave, Monnify, Interswitch)',
      'Automated Virtual Accounts (Dynamic NUBAN generation & reconciliation)',
      'School Fee & Tuition Collection Systems with instant receipts',
      'Merchant Payment Portals & custom checkout integrations',
      'Airtime, Data, and Utility Bill APIs with instant delivery',
      'Secure Webhook & Real-time Transaction Notification Systems'
    ],
    price: 'Custom / Tiered',
    imageKey: 'CreditCard',
    slug: 'tonygists-money-transfer'
  },
  {
    id: 'web-dev',
    title: 'Website Development',
    description: 'Highly responsive, secure, SEO-optimized custom web applications built for commercial scaling and corporate branding.',
    features: [
      'Custom React/Vite development',
      'Fully responsive mobile design',
      'SEO (Search Engine Optimization) configured',
      'Admin dashboard management',
      'Nginx & Server cloud hosting configuration',
      'SSL security & monthly backups'
    ],
    price: '₦150,000',
    imageKey: 'Globe',
    slug: 'website-development'
  },
  {
    id: 'mobile-app',
    title: 'Mobile App Development',
    description: 'Elegant native and hybrid Android & iOS mobile solutions optimized for lightweight performance and intuitive usability.',
    features: [
      'Hybrid React Native execution',
      'Push notifications integrated',
      'Play Store & App Store submissions',
      'Offline-first synchronization',
      'Secure customer gate access',
      'Seamless API endpoint configurations'
    ],
    price: '₦350,000',
    imageKey: 'Smartphone',
    slug: 'mobile-app-development'
  },
  {
    id: 'cbt-software',
    title: 'CBT Software Development',
    description: 'Robust computer-based testing suites custom fitted for schools, regulatory recruitment hubs, and entrance examination training.',
    features: [
      'Full-screen kiosk mode support',
      'Randomized question shufflers',
      'Visual timer controls',
      'Automatic instant result grading',
      'Candidate statistics dashboard',
      'Export results to Excel/PDF'
    ],
    price: '₦250,000',
    imageKey: 'Monitor',
    slug: 'cbt-software-development'
  },
  {
    id: 'school-portal',
    title: 'School Portal Development',
    description: 'Consolidated school portal ecosystems integrating academic report cards, tuition fee checkers, and virtual student files.',
    features: [
      'Dynamic result checking',
      'Fee payment gateways (e.g., Paystack/Flutterwave)',
      'Class scheduling & reminders',
      'Teacher gradebook accounts',
      'Parent report monitoring view',
      'Automated SMS notifications'
    ],
    price: '₦300,000',
    imageKey: 'GraduationCap',
    slug: 'school-portal-development'
  },
  {
    id: 'ecommerce-dev',
    title: 'E-commerce Development',
    description: 'Stunning virtual storefronts with payment processors, coupon codes, inventories trackers, and customer delivery tools.',
    features: [
      'Dynamic shopping carts & checkouts',
      'Paystack, Flutterwave & PayPal setups',
      'Interactive inventories trackers',
      'Automated invoicing & emails',
      'Client reviews & product ratings',
      'Multi-currency support configurations'
    ],
    price: '₦180,000',
    imageKey: 'ShoppingBag',
    slug: 'ecommerce-development'
  },
  {
    id: 'ai-solutions',
    title: 'AI Solutions & Integrations',
    description: 'Drive automation using Gemini and other LLMs to streamline operations, customer support, and automatic content drafting.',
    features: [
      'Custom LLM automated customer agents',
      'Automated internal workflows',
      'Semantic database queries integration',
      'Image & content draft generation suites',
      'Language translation processors',
      'Speech-to-text systems'
    ],
    price: '₦400,000',
    imageKey: 'Cpu',
    slug: 'ai-solutions'
  },
  {
    id: 'digital-marketing',
    title: 'Digital Marketing & SEO',
    description: 'High-impact outreach campaigns, organic search growth strategies, and search engine optimizations to scale business leads.',
    features: [
      'Organic Google Rankings (SEO)',
      'Social media content management',
      'Facebook & Google advert campaigns',
      'Targeted email campaign models',
      'Google Analytics setups',
      'Content writing & blog setups'
    ],
    price: '₦80,000/mo',
    imageKey: 'Megaphone',
    slug: 'digital-marketing-seo'
  },
  {
    id: 'graphic-design',
    title: 'Graphic Design & UI/UX',
    description: 'Premium visual assets, custom logo prints, branding identity styles, and high-fidelity webpage interface designs.',
    features: [
      'Branding & Corporate Identity booklets',
      'Custom SVG vector design',
      'Figma website prototypes',
      'Advertisement banner flyers',
      'High-impact social media assets',
      'Custom vector illustrators'
    ],
    price: '₦35,000',
    imageKey: 'Palette',
    slug: 'graphic-design-branding'
  },
  {
    id: 'enterprise-architecture',
    title: 'Enterprise Architecture & Cloud Systems',
    description: 'Expert structural reviews, safety planning, cloud setup strategies, and dedicated software recommendations.',
    features: [
      'Cloud Server optimization (AWS, GCP)',
      'Vulnerability cybersecurity checks',
      'Backup & recovery architectures',
      'Software procurement audit',
      'Database layout advice',
      'System scaling strategy'
    ],
    price: '₦100,000',
    imageKey: 'Users',
    slug: 'enterprise-architecture-cloud-systems'
  },
  {
    id: 'software-training',
    title: 'Software & Digital Skills Training',
    description: 'State-certified intensive tutorials covering Web Development, Mobile Engineering, and CBT operations matching modern needs.',
    features: [
      'Practical Javascript/React bootcamps',
      'Node.js & Firestore masterclasses',
      'Kiosk CBT software training modules',
      'Digital literacy training blocks',
      'Certificate preparation lectures',
      'One-on-one professional mentorship'
    ],
    price: '₦50,000/course',
    imageKey: 'BookOpen',
    slug: 'software-training'
  }
];

export const FALLBACK_PRODUCTS: TechProduct[] = [
  {
    id: 'prod-cbt',
    title: 'TonyGists CBT Offline/Online Exam Suite',
    description: 'The benchmark computer testing software configured with high-performance timers, shuffle engines, and custom branding for schools & centers.',
    features: [
      'Works with or without Internet connection',
      'Support up to 10,000 concurrent candidates',
      'Instant grading and Excel sheet exports',
      'Rich text, math equations, and diagram questions support',
      'Kiosk mode security overrides'
    ],
    screenshots: [
      '/images/editorial/cbt-education.jpg',
      '/images/editorial/digital-skills.jpg'
    ],
    price: '₦75,000',
    numericPrice: 75000,
    demoUrl: '#demo',
    downloadUrl: 'https://www.tonygists.name.ng/downloads',
    imageKey: 'MonitorCheck',
    slug: 'cbt-exam-software-suite'
  },
  {
    id: 'prod-school-sys',
    title: 'EduScore School Management System',
    description: 'A complete administrative nervous system controlling result gradebooks compilation, attendance, profile databases, and report cards.',
    features: [
      'Automated grading standard (First Term, Second Term, Cumulative)',
      'Tuition accounting records & PDF receipts',
      'Staff, student, and parent registration gates',
      'Interactive classroom schedules',
      'Bulk SMS sender integrated'
    ],
    screenshots: [
      '/images/editorial/software-dev.jpg',
      '/images/editorial/cbt-education.jpg'
    ],
    price: '₦120,000',
    numericPrice: 120000,
    demoUrl: '#demo',
    downloadUrl: 'https://www.tonygists.name.ng/downloads',
    imageKey: 'School',
    slug: 'eduscore-school-management-system'
  },
  {
    id: 'prod-exam-portal',
    title: 'Custom National-Grade Examination Portal',
    description: 'Fabulous online portal to register, assign, and stage large scale corporate or academic examination procedures with confidence.',
    features: [
      'Secure photo capture and bio registry',
      'Integrated live screen tracking algorithms',
      'Remote proctoring capabilities',
      'Instant PDF registration slips',
      'Highly optimized database queries'
    ],
    screenshots: [
      '/images/editorial/cbt-education.jpg'
    ],
    price: '₦50,000',
    numericPrice: 50000,
    demoUrl: '#demo',
    downloadUrl: 'https://www.tonygists.name.ng/downloads',
    imageKey: 'Activity',
    slug: 'exam-portal-management'
  },
  {
    id: 'prod-result-checker',
    title: 'Premium Scratch-Card Result Checker',
    description: 'Replicate the WAEC/NECO resultChecking workflow. Students buy virtual pin tokens to view, download, and print report cards instantly.',
    features: [
      'Serial Pin Generator engine with limits',
      'Mobile-friendly result print card formats',
      'Bulk Pin PDF layout generator',
      'Admin pin usages monitor logs',
      'Paystack API pin checkout integrated'
    ],
    screenshots: [
      '/images/editorial/digital-skills.jpg'
    ],
    price: '₦30,000',
    numericPrice: 30000,
    demoUrl: '#demo',
    downloadUrl: 'https://www.tonygists.name.ng/downloads',
    imageKey: 'FileCheck',
    slug: 'scratch-card-result-checker'
  },
  {
    id: 'prod-lms',
    title: 'ClassHub Learning Management System (LMS)',
    description: 'Provide state-of-the-art virtual classroom spaces containing class notes folders, video playback pipelines, and assignments managers.',
    features: [
      'Video hosting & DRM safety configurations',
      'Quiz makers & course curriculum builders',
      'Group forums & messaging utilities',
      'Dynamic teacher certifications generator',
      'Mobile web progressive (PWA) deployment ready'
    ],
    screenshots: [
      '/images/editorial/cbt-education.jpg'
    ],
    price: '₦95,000',
    numericPrice: 95000,
    demoUrl: '#demo',
    downloadUrl: 'https://www.tonygists.name.ng/downloads',
    imageKey: 'Compass',
    slug: 'classhub-learning-management-system'
  },
  {
    id: 'prod-vtu',
    title: 'NairaPay Telecommunication VTU airtime seller script',
    description: 'Start your own telecom reseller business selling MTN, Glo, Airtel, 9mobile airtime, internet data plans, and Cable TV bills.',
    features: [
      'Automated SIM API integrations (Clubkonnect, Simhost, etc.)',
      'Wallet deposit using dynamic bank accounts and Paystack',
      'Custom administrative commissions adjustments',
      'Interactive users wallets tracking',
      'Instant delivery logs'
    ],
    screenshots: [
      '/images/editorial/mobile-dev.jpg'
    ],
    price: '₦45,000',
    numericPrice: 45000,
    demoUrl: '#demo',
    downloadUrl: 'https://www.tonygists.name.ng/downloads',
    imageKey: 'Wifi',
    slug: 'telecommunication-vtu-script'
  }
];

export const FALLBACK_POSTS: BlogPost[] = EXPANDED_BLOG_POSTS;

export const FALLBACK_PORTFOLIO: PortfolioItem[] = [
  {
    id: 'port-1',
    slug: 'lagos-island-mega-cbt-recruitment-center',
    title: 'Lagos CBT & Assessment Platform Deployment',
    shortDescription: 'A multi-room computer exam platform configured with randomized question banks and session monitoring.',
    description: 'A multi-room computer exam platform configured with randomized question banks, timed session controls, and automated grading workflows.',
    category: 'CBT Software',
    imageUrl: '/images/editorial/cbt-education.jpg',
    featuredImageUrl: '/images/editorial/cbt-education.jpg',
    clientName: 'Examination Assessment Partner',
    completionDate: 'November 2025',
    testimonial: '',
    caseStudy: 'Architecture walkthrough detailing question randomization algorithms, offline browser locking, and automated score export workflows.',
    published: true
  },
  {
    id: 'port-2',
    slug: 'graceville-international-school-portal',
    title: 'Multi-Campus Academy & Gradebook Portal',
    shortDescription: 'Consolidated report card gradebook portal, fee tracking, and student result pin verification system.',
    description: 'Consolidated academic gradebook portal, tuition reconciliation workflow, and student result checking interface supporting multi-branch schools.',
    category: 'School Portal',
    imageUrl: '/images/editorial/software-dev.jpg',
    featuredImageUrl: '/images/editorial/software-dev.jpg',
    clientName: 'Private Secondary Academy',
    completionDate: 'April 2026',
    testimonial: '',
    caseStudy: 'Implementation overview showing how structured digital gradebooks reduce manual end-of-term reporting errors.',
    published: true
  },
  {
    id: 'port-3',
    slug: 'nairapay-telecommunications-vtu-hub',
    title: 'Automated VTU & Merchant Payment Portal',
    shortDescription: 'Web payment portal integrating bill settlement APIs, webhook verification, and transaction logs.',
    description: 'Web payment portal integrating telecommunications top-up APIs, Paystack settlement webhooks, and audited wallet ledgers.',
    category: 'Web/App Development',
    imageUrl: '/images/editorial/nigerian-business.jpg',
    featuredImageUrl: '/images/editorial/nigerian-business.jpg',
    clientName: 'Fintech Merchant Client',
    completionDate: 'February 2026',
    testimonial: '',
    caseStudy: 'Technical breakdown of idempotent webhook verification and API retry handling for digital utility fulfillment.',
    published: true
  }
];

export const MOCK_TESTIMONIALS: Array<{ name: string; role: string; feedback: string; avatar: string }> = [];

export const AD_SLOTS_FALLBACK = [
  {
    id: 'ad-header',
    slot: 'header',
    title: 'Header Sponsorship Slot',
    imageUrl: '/images/editorial/cloud-infra.jpg',
    targetUrl: '/contact',
    isActive: false
  },
  {
    id: 'ad-sidebar',
    slot: 'sidebar',
    title: 'Sidebar Sponsorship Slot',
    imageUrl: '/images/editorial/cbt-education.jpg',
    targetUrl: '/products',
    isActive: false
  }
];

export const FALLBACK_CERTIFICATIONS: Certification[] = [
  {
    "id": "web-page-design-using-html5-and-css3",
    "title": "Web Page Design Using HTML5 and CSS3",
    "issuer": "ALISON",
    "date": "30th October 2020",
    "credentialId": "17698078 ",
    "description": "Web Page Design Using HTML5 and CSS3 highlights Tony Odijie’s ability to create structured, responsive, and visually appealing web pages. It demonstrates his knowledge of modern web development principles, including page layout, styling, and user-friendly design, while reflecting his practical skills in building effective and accessible digital experiences.",
    "skills": [
      "html",
      "css"
    ],
    "verificationUrl": "https://alison.com/certification/check/$2y$10$lNkOuD1hySUL34uaCmd4WOEt.diq4sWY0mQ1DK.S9jzfyBW1R2Aya",
    "featured": true,
    "securityHash": "a34e0a19e90d421a7f2bff70"
  },
  {
    "id": "introduction-to-devops",
    "title": "Introduction to DevOps",
    "issuer": "ALISON",
    "date": "4th July 2023",
    "credentialId": "17698078 ",
    "description": "Introduction to DevOps highlights Tony Odijie’s understanding of modern software development and IT operations practices. It reflects his knowledge of collaboration, automation, continuous integration, continuous delivery, and system efficiency, demonstrating his ability to support streamlined workflows, improve productivity, and contribute to reliable, scalable, and agile technology environments.",
    "skills": [
      "DEVOPS"
    ],
    "verificationUrl": "https://alison.com/certification/check/%242y%2410%24UYEXs3T8R80dn8pIZ2Qq6uhVq1fWCk2fEk0Qnv5kN3JHqLmCV8K",
    "featured": true,
    "securityHash": "3fa6c629f24d3b76f04f30e4"
  },
  {
    "id": "ibm-fullstack-dev",
    "description": "Covers modern application architectures, containerization (Docker & Kubernetes), Node.js/Express, Python Web, database connections, and serverless backends.",
    "securityHash": "bb92dc01fe32ad8d9cbaee61bca8",
    "verificationUrl": "https://coursera.org/verify/IBM-FS-942M88S9",
    "skills": [
      "Express & Node.js",
      "React.js UI",
      "Docker Containerization",
      "Kubernetes Orchestration",
      "Serverless APIs"
    ],
    "date": "January 2023",
    "title": "IBM Full Stack Software Developer Certificate",
    "featured": false,
    "credentialId": "IBM-FS-942M88S9",
    "issuer": "IBM"
  },
  {
    "id": "google-ux-design",
    "description": "Comprehensive design frameworks detailing user-centric research theories, wireframing architectures, high-fidelity prototypes, and rigorous usability evaluation using Figma.",
    "skills": [
      "User Experience (UX)",
      "UX Research & Testing",
      "Wireframing",
      "Figma",
      "Interactive Prototyping"
    ],
    "date": "August 2021",
    "securityHash": "55bc29ade832d73bc9281a17fa2b",
    "verificationUrl": "https://coursera.org/verify/COUR-UXD73B45L711",
    "issuer": "Google",
    "credentialId": "COUR-UXD73B45L711",
    "title": "Google UX Design Professional Certificate",
    "featured": false
  },
  {
    "id": "iso-management-system-audit-techniques-and-best-practices",
    "title": "ISO Management System Audit Techniques and Best Practices",
    "issuer": "ALISON",
    "date": "1st November 2020",
    "credentialId": "17698078 ",
    "description": "ISO Management System Audit Techniques and Best Practices certifies Tony Odijie’s understanding of effective auditing methods, compliance evaluation, and continual improvement processes within management systems. It demonstrates his ability to apply structured audit techniques, identify gaps, support organizational standards, and promote best practices that enhance quality, efficiency, and regulatory compliance.",
    "skills": [
      "t auditing plans and team members",
      "and how to review documents",
      "conduct interviews",
      "and verify information."
    ],
    "verificationUrl": "https://alison.com/certification/check/%242y%2410%24AnPVoi6qO65WLqiYNhC5On4FDOKRro0AhCWcDiNUxcAX99Ft65u",
    "featured": true,
    "securityHash": "315cc8490d57c152f073e986"
  },
  {
    "id": "google-it-support",
    "credentialId": "COUR-GQ8E3N95X3L9",
    "issuer": "Google",
    "title": "Google IT Support Professional Certificate",
    "featured": true,
    "description": "A 5-course professional-grade curriculum covering troubleshooting, computer networking, operating systems, system administration, and network security infrastructure.",
    "securityHash": "8b7fca12dc8301fa918b99c0abe8",
    "verificationUrl": "https://coursera.org/verify/COUR-GQ8E3N95X3L9",
    "skills": [
      "Technical Support",
      "Computer Networking",
      "System Administration",
      "Network Security",
      "Linux/shell scripting"
    ],
    "date": "March 2021"
  },
  {
    "id": "meta-frontend-dev",
    "skills": [
      "HTML5/CSS3 Frameworks",
      "Advanced JavaScript ES6",
      "React State Management",
      "REST API Consumptions",
      "Jest Unit Testing"
    ],
    "date": "May 2023",
    "securityHash": "cc7af32b918cbcca8fa321fb90a1",
    "verificationUrl": "https://coursera.org/verify/META-FE-519E3C84",
    "description": "Engineering standards validated by Meta. Training covers responsive state-driven web projects, modular components optimization, UX layouts, and strict Jest unit testing.",
    "featured": true,
    "title": "Meta Front-End Developer Professional Certificate",
    "issuer": "Meta",
    "credentialId": "META-FE-519E3C84"
  },
  {
    "id": "oracle-oca-java",
    "featured": true,
    "title": "Oracle Certified Associate, Java SE 8 Programmer",
    "credentialId": "ORAC-OCA8-829104F",
    "issuer": "Oracle",
    "securityHash": "ef92bca9810d7a716c52a381de01",
    "verificationUrl": "https://education.oracle.com/",
    "skills": [
      "Java SE 8",
      "Object-Oriented Programming (OOP)",
      "API Design",
      "Data Structures",
      "Exception Handling"
    ],
    "date": "February 2020",
    "description": "Validates a highly structured technical understanding of core Java SE development, object-oriented design pillars, multithreaded runtime safety, and exception frameworks."
  },
  {
    "id": "-solar-energy-solar-technology-and-its-use-worldwide",
    "title": " Solar Energy - Solar Technology and Its Use Worldwide",
    "issuer": "Custom",
    "date": "24th November 2020",
    "credentialId": "17698078 ",
    "description": "Solar Energy - Solar Technology and Its Use Worldwide demonstrates Tony Odijie’s understanding of renewable energy systems, solar power technologies, and their global applications. It reflects his awareness of sustainable energy solutions, environmental impact, and the growing role of solar innovation in addressing energy needs, supporting sustainability, and advancing clean technology.",
    "skills": [
      "olar technology"
    ],
    "verificationUrl": "https://alison.com/certification/check/%242y%2410%24J7uizA6iNn3C8dorcO6wEv.jD9NX.Px4kW48okba6bg2SwJ92",
    "featured": true,
    "securityHash": "8e96853688fa973eea1a9650"
  },
  {
    "id": "human-resource-management-diploma",
    "title": "Human Resource Management Diploma",
    "issuer": "ALISON",
    "date": " 26th January 2021",
    "credentialId": "17698078 ",
    "description": "Diploma in Human Resources (HR) highlights Tony Odijie’s knowledge of workforce management, employee relations, recruitment, performance development, and organizational policies. It reflects his ability to support effective human resource practices, foster positive workplace culture, and contribute to strategic people management that enhances employee engagement and organizational success.",
    "skills": [
      "training and development"
    ],
    "verificationUrl": "https://alison.com/certification/check/%242y%2410%243lkPxg7F1GOhRXyVYVGjI.s2su3Ogo7iuuBXhxq1rKPpQuRVv5C3O",
    "featured": true,
    "securityHash": "2ec1de56618f4eb57fce16d6"
  },
  {
    "id": "google-project-mgmt",
    "skills": [
      "Project Management",
      "Agile & Scrum Methodologies",
      "Strategic Risk Management",
      "Procurement & Logistics",
      "Budgeting"
    ],
    "date": "November 2021",
    "securityHash": "fa2cd1e83921cbaa6291aee9931b",
    "verificationUrl": "https://coursera.org/verify/COUR-PM92K71S88D2",
    "description": "Rigorous project delivery mapping including Waterfall & Agile frameworks, Sprint tracking, procurement logistics, key stakeholders communication, and budget allocation dashboards.",
    "featured": true,
    "title": "Google Project Management Professional Certificate",
    "issuer": "Google",
    "credentialId": "COUR-PM92K71S88D2"
  },
  {
    "id": "aws-cloud-practitioner",
    "featured": true,
    "title": "AWS Certified Cloud Practitioner",
    "credentialId": "AWS-CCP-928K48M1",
    "issuer": "AWS",
    "securityHash": "3ac8109dcb41fa091bbffea21033",
    "verificationUrl": "https://aws.amazon.com/verification",
    "skills": [
      "AWS Cloud",
      "Cloud Architecture",
      "Identity & Access Management (IAM)",
      "EC2/S3/RDS Services",
      "Billing Systems"
    ],
    "date": "June 2022",
    "description": "Demonstrates deep fundamental knowledge of the Amazon Web Services cloud platform, secure system architectures, pricing models, global databases, and core EC2/S3 resources."
  },
  {
    "id": "explainable-ai-explained",
    "title": "Explainable AI Explained",
    "issuer": "ALISON",
    "date": "25th March 2024",
    "credentialId": "17698078 ",
    "description": "Explainable AI Explained highlights Tony Odijie’s understanding of transparent and interpretable artificial intelligence systems. It reflects his knowledge of how AI models make decisions, the importance of trust and accountability in AI applications, and his ability to engage with responsible AI practices that support fairness, clarity, and informed decision-making.",
    "skills": [
      "AI"
    ],
    "verificationUrl": "https://alison.com/certification/check/2y10GyHcES434CcOdpnWMRvJLOb33lY6RBCA288K73hqrOQv0VpD8mrxO",
    "featured": true,
    "securityHash": "df800d93feeda91c9b66878c"
  },
  {
    "id": "oracle-sql-specialist",
    "featured": false,
    "title": "Oracle SQL & PL/SQL Database Specialist",
    "credentialId": "ORAC-SQL-773102P",
    "issuer": "Oracle",
    "securityHash": "721a998ceef01ab32da9df02ccba",
    "verificationUrl": "https://education.oracle.com/",
    "skills": [
      "Relational Database Design",
      "SQL & Subqueries",
      "PL/SQL Block Programming",
      "Triggers & Procedures",
      "Performance Tuning"
    ],
    "date": "September 2020",
    "description": "Standardized advanced design credential focusing on modern relational databases, complex join algebra, stored procedures, Triggers, and execution plan tunings."
  },
  {
    "id": "introduction-to-the-internet-of-things-iot-revised",
    "title": "Introduction To The Internet Of Things (IoT) - Revised",
    "issuer": "Alison",
    "date": "21st January 2021",
    "credentialId": "17698078 ",
    "description": "Introduction to the Internet of Things (IoT) – Revised equips Tony Odijie with foundational knowledge of connected devices, smart systems, and data-driven technologies. It reflects his understanding of how IoT transforms industries through automation, communication, and innovation, while strengthening his ability to engage with emerging digital and networked solutions.",
    "skills": [
      "history of IoT"
    ],
    "verificationUrl": "https://alison.com/certification/check/%242y%2410%24HzKOHQWbH.2ub1RTWovtbOcqO8Zs3A8cc28guhrYhJYtGJJ2taVte",
    "featured": true,
    "securityHash": "8b617f37c9b8a228e1d24c85"
  },
  {
    "id": "principles-of-animation-",
    "title": "Principles of Animation ",
    "issuer": "ALISON",
    "date": "27th August 2023",
    "credentialId": "17698078 ",
    "description": "Principles of Animation reflects Tony Odijie’s understanding of core animation concepts such as timing, movement, spacing, and visual storytelling. It highlights his creative and technical ability to bring ideas to life through motion, while demonstrating an appreciation for design, communication, and the foundational techniques used in engaging digital media.",
    "skills": [
      "Animation"
    ],
    "verificationUrl": " https://alison.com/certification/check/%242y%2410%24ZymKTjojncS.62lgNuWDcOrRUZzPRkONqZv0TXM4BCyKROPgp5Zq",
    "featured": true,
    "securityHash": "3a40d79ccac2d7689b1f4858"
  },
  {
    "id": "pmp-project-management-fundamental-concepts-for-beginners",
    "title": "PMP Project Management - Fundamental Concepts for Beginners",
    "issuer": "ALISON",
    "date": "13th June 2023",
    "credentialId": "17698078 ",
    "description": "Principles of Animation reflects Tony Odijie’s understanding of core animation concepts such as timing, movement, spacing, and visual storytelling. It highlights his creative and technical ability to bring ideas to life through motion, while demonstrating an appreciation for design, communication, and the foundational techniques used in engaging digital media.",
    "skills": [
      "PMP Project Management"
    ],
    "verificationUrl": "https://alison.com/certification/check/%242y%2410%24.xQti2GTJ0TIMmXvYloWWub2LuPtejcwz.hylEv.EOtX80XI7jUG",
    "featured": true,
    "securityHash": "81b14ad85711be106bba2c3a"
  }
];

export const FALLBACK_HTML_SNIPPETS: CustomHtmlSnippet[] = [
  {
    id: 'snippet_hv4zg',
    title: 'Bing website verification',
    code: '<meta name="msvalidate.01" content="BCB24A246C07105DDDF5050C7A6CC414" />',
    placement: 'head',
    isActive: true,
    enabled: true
  },
  {
    id: 'snippet_e0t5a',
    title: 'Google AdSense Account Verification Meta (Pre-Approval Safe)',
    code: '<meta name="google-adsense-account" content="ca-pub-2828177243285851" />',
    placement: 'head',
    isActive: true,
    enabled: true
  }
];
export const FALLBACK_PAYMENT_OPTIONS = [];
