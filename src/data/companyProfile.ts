export interface CompanyServiceCategory {
  number: string;
  title: string;
  description: string;
}

export interface EcosystemProductGroup {
  category: string;
  subtitle: string;
  items: Array<{
    name: string;
    description: string;
    url?: string;
    internalPath?: string;
    internalTab?: string;
    note?: string;
  }>;
}

export const COMPANY_PROFILE = {
  name: 'Tonygists Media and Tech Hub',
  shortName: 'Tonygists',
  website: 'https://www.tonygists.name.ng',
  email: 'tonygists@gmail.com',
  phone: '+234 705 801 6223',
  location: 'Lagos, Nigeria',
  tagline: 'Innovating Technology. Empowering People. Connecting Possibilities.',
  positioning:
    'A modern digital technology company delivering solutions that make businesses smarter, education more accessible and everyday digital experiences better.',
  description:
    'Tonygists Media and Tech Hub is a digital media, software engineering and technology solutions company committed to developing innovative digital products, providing professional technology services and delivering information-driven media experiences. We combine creativity, technology and innovation to develop practical digital solutions for individuals, educational institutions, businesses and organisations.',
  whoWeAreParagraphs: [
    'Tonygists Media and Tech Hub is a technology and digital media company focused on building useful digital products, developing innovative software solutions and connecting people with valuable information and technology services.',
    'We believe technology should solve real problems, simplify everyday activities and create opportunities for growth.',
    'Through our growing ecosystem of digital products, educational platforms, media services and business solutions, we are committed to making technology accessible, useful and impactful.',
  ],
  vision:
    'To become a recognised digital technology and media brand delivering innovative solutions that empower individuals, businesses and institutions across Africa and beyond.',
  mission:
    'To develop reliable digital solutions, provide valuable media content, promote technology adoption and empower organisations and individuals through innovation, creativity and practical technology.',
  coreValues: [
    {
      title: 'Innovation',
      description: 'Developing practical software and digital media shaped around real-world needs.',
    },
    {
      title: 'Integrity',
      description: 'Maintaining transparency, honest product scope, and accountable editorial standards.',
    },
    {
      title: 'Excellence',
      description: 'Striving for dependable engineering quality, clean usability, and thoughtful execution.',
    },
    {
      title: 'Creativity',
      description: 'Combining fresh digital thinking with purposeful design across every product and publication.',
    },
    {
      title: 'Reliability',
      description: 'Building consistent tools and services that individuals, schools, and teams can depend on.',
    },
    {
      title: 'Customer Satisfaction',
      description: 'Listening to users and institutions to deliver clear, responsive, and supportive experiences.',
    },
    {
      title: 'Continuous Improvement',
      description: 'Regularly refining platforms, guides, and workflows as technology and user needs evolve.',
    },
  ],
  services: [
    {
      number: '01',
      title: 'Software Engineering and Development',
      description:
        'Custom software applications engineered for stability, clarity, and practical day-to-day operations across organisations and institutions.',
    },
    {
      number: '02',
      title: 'Website Design and Development',
      description:
        'Responsive, fast, and search-ready websites, institutional portals, and web applications designed for seamless desktop and mobile access.',
    },
    {
      number: '03',
      title: 'Mobile Application Development',
      description:
        'Purpose-built Android applications and digital utilities focused on intuitive interfaces, offline readiness where needed, and reliable performance.',
    },
    {
      number: '04',
      title: 'Educational Technology and CBT Solutions',
      description:
        'Computer-Based Testing (CBT) platforms with timed examinations, randomized question banks, and automated grading for schools and academies.',
    },
    {
      number: '05',
      title: 'School Management and Administration Systems',
      description:
        'Integrated student portals, academic record systems, result checking tools, and administrative workflows built to simplify school operations.',
    },
    {
      number: '06',
      title: 'Digital Media and Publishing',
      description:
        'Original technology journalism, software guides, artificial intelligence insights, cybersecurity briefings, and practical editorial publishing.',
    },
    {
      number: '07',
      title: 'Artificial Intelligence Solutions',
      description:
        'Practical AI-assisted workflows, content structuring, and intelligent automation designed to enhance productivity and customer responsiveness.',
    },
    {
      number: '08',
      title: 'Business Automation and Digital Transformation',
      description:
        'Digital workforce portals, process streamlining, online documentation systems, and tailored tools that help businesses work smarter.',
    },
    {
      number: '09',
      title: 'Technology Consulting',
      description:
        'Clear technical guidance on digital product planning, web and software architecture, platform modernization, and educational technology rollout.',
    },
    {
      number: '10',
      title: 'Digital Skills and Technology Education',
      description:
        'Structured tutorials, research guidance, and practical learning resources helping learners, educators, and professionals build modern tech skills.',
    },
  ] as CompanyServiceCategory[],
  productEcosystem: [
    {
      category: 'Education and Learning',
      subtitle: 'Digital assessments and structured learning support',
      items: [
        {
          name: 'Tonygists Smart Test Hub',
          description:
            'Timed Computer-Based Testing (CBT) platform with randomized question banks, automated grading, and structured performance reports for schools and exam candidates.',
          url: 'https://sth.tonygists.name.ng/',
          internalTab: 'smart-test-hub',
        },
        {
          name: 'Tonygists Research & Assignment Assistance',
          description:
            'Guided research planning, formatting assistance, and academic clarity resources for students and independent scholars.',
          url: 'https://research.tonygists.name.ng/',
          internalTab: 'research',
        },
      ],
    },
    {
      category: 'Communication and Collaboration',
      subtitle: 'Tools built for meetings, messaging, and team connectivity',
      items: [
        {
          name: 'Tonygists Talkio',
          description:
            'Online video conferencing and meeting rooms helping teams, educators, and organisations collaborate cleanly from the browser.',
          url: 'https://talkio.tonygists.name.ng',
          internalTab: 'communication',
        },
        {
          name: 'Tonygists Mail',
          description:
            'Dedicated webmail workspace for reliable personal, organisational, and business correspondence across the Tonygists ecosystem.',
          url: 'https://www.tonygistsmail.name.ng/',
          internalTab: 'tonygists-mail',
        },
        {
          name: 'Tonygists Video Call',
          description:
            'Lightweight browser-based voice and video calling for fast check-ins and shareable direct meeting links.',
          url: 'https://videocall.tonygists.name.ng/',
          internalTab: 'communication',
        },
      ],
    },
    {
      category: 'Productivity and Digital Tools',
      subtitle: 'Everyday digital organisation and workflow essentials',
      items: [
        {
          name: 'Tonygists Keep',
          description:
            'Clean, distraction-free workspace for notes, task checklists, pinned ideas, and everyday digital organization.',
          url: 'https://keep.tonygists.name.ng',
          internalTab: 'productivity',
        },
        {
          name: 'Tonygists Forms',
          description:
            'Online form builder and survey tool for structured submissions, registrations, and feedback collection.',
          internalPath: '/forms',
          internalTab: 'forms',
        },
        {
          name: 'Tonygists Calendar',
          description:
            'Scheduling and event planning utility designed to support organised daily workflows across the Tonygists ecosystem.',
        },
        {
          name: 'Tonygists Browser',
          description:
            'Focused browsing tool aligned with simple, practical everyday access to web resources.',
        },
      ],
    },
    {
      category: 'Digital Applications',
      subtitle: 'Official mobile and desktop software distribution',
      items: [
        {
          name: 'Tonygists App Store',
          description:
            'Official storefront showcasing Tonygists Android applications, educational utilities, and software releases.',
          url: 'https://appstore.tonygists.name.ng/',
          internalTab: 'app-store',
        },
        {
          name: 'Tonygists Mobile Applications',
          description:
            'Practical mobile utilities engineered for learning, personal security, and everyday productivity.',
          internalPath: '/downloads',
          internalTab: 'downloads',
        },
      ],
    },
    {
      category: 'Digital Services',
      subtitle: 'Operational platforms and documentation services',
      items: [
        {
          name: 'Tonygists Copyright Documentation and Verification Service',
          description:
            'Independent authorship claim documentation, timestamped records, and public verification lookup for original creative and digital works.',
          url: 'https://www.tonygists.name.ng/copyright/',
          internalPath: '/copyright/',
          internalTab: 'copyright-verify',
          note: 'Independent record maintained by Tonygists and not a government-issued copyright registration certificate.',
        },
        {
          name: 'Tonygists Admin Portal',
          description:
            'Integrated workforce and staff administration portal supporting personnel profiles, attendance, leave requests, and internal operations.',
          url: 'https://hrm.tonygists.name.ng',
          internalTab: 'business',
        },
        {
          name: 'Tony Odijie Portfolio',
          description:
            'Showcase of software engineering builds, web portals, and architecture work delivered across the Tonygists brand.',
          url: 'https://www.tonyodijie.com.ng/',
          internalTab: 'portfolio',
        },
      ],
    },
  ] as EcosystemProductGroup[],
};
