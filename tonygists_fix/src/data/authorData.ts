/**
 * Author Data Model for TonyGists Media & Tech Hub
 * Verified and Approved Author Profile for Tony Odijie
 */

export interface AuthorProfile {
  name: string;
  slug: string;
  jobTitle: string;
  shortDescription: string;
  fullBiography: string[];
  professionalBackground: string[];
  experience: string[];
  areasOfExpertise: string[];
  selectedProjects: {
    title: string;
    description: string;
    category: string;
    link?: string;
  }[];
  verifiedContact: {
    email: string;
    website: string;
  };
  canonicalUrl: string;
  avatarPlaceholderText: string;
}

export const TONY_ODIJIE_AUTHOR: AuthorProfile = {
  name: 'Tony Odijie',
  slug: 'tony-odijie',
  jobTitle: 'Technology Entrepreneur and Software Developer',
  shortDescription: 'Nigerian technology entrepreneur, software developer, and digital solutions professional.',
  fullBiography: [
    'Tony Odijie is a Nigerian technology entrepreneur, software developer, and digital solutions professional known for his work in technology and online services. He is Founder & CEO of TonyGists Media & Tech Hub, a digital platform that provides technology-related services, software systems, and educational CBT portals. His career reflects a strong interest in software engineering, cybersecurity, networking, cloud technologies, and enterprise digital solutions.',
    'Tony Odijie studied Industrial Chemistry at the University of Benin (UNIBEN), where he obtained his bachelor’s degree. Despite his academic background in chemistry, he developed extensive skills in information technology and software engineering. His areas of expertise include full-stack web development, Android application development, network engineering, cybersecurity, systems administration, cloud and DevOps technologies, and digital project management.',
    'One notable aspect of his career is his involvement in mobile application development and CBT software architectures. He has developed numerous Android applications covering areas such as educational testing, communication, productivity, browsing, and utility services. Some of the applications associated with his work include TonyGists Browser, TonyGists Mail, TonyGists Location Tracker, and CBT practice suites.',
    'Tony is also Founder & CEO of TonyGists Smart Test Hub, an online examination and assessment platform designed to support schools and enterprise organizations in conducting computer-based tests.',
    'Through his various technology projects, Tony Odijie combines software engineering discipline, educational CBT systems, and enterprise cloud solutions to solve practical problems for users and organizations.'
  ],
  professionalBackground: [
    'Tony Odijie studied Industrial Chemistry at the University of Benin (UNIBEN), where he obtained his bachelor’s degree. Despite his academic background in chemistry, he developed extensive skills in information technology and software development.',
    'His multidisciplinary technical foundation spans full-stack web development, Android mobile development, networking and systems administration, cybersecurity protocols, cloud infrastructure, DevOps practices, and digital project management.'
  ],
  experience: [
    'Tony Odijie has gained experience across several areas of information technology, software development, cloud infrastructure, and digital entrepreneurship. His professional journey includes working with web technologies, Android application development, networking, cybersecurity, systems administration, and cloud-related technologies.',
    'As a technology professional, he has developed Android applications and web systems designed for educational testing, communication, browsing, and utility services. His experience in software development has enabled him to create digital products aimed at solving everyday problems and providing useful services to users.',
    'Tony has also been involved in the development and management of TonyGists Smart Test Hub, an online examination platform that helps schools and organizations conduct computer-based tests and assessments. This demonstrates his experience in applying technology to the education sector.',
    'In addition to mobile software development, he has experience in full-stack web development and digital cloud services through his leadership at TonyGists Media & Tech Hub.',
    'Overall, Tony Odijie’s experience combines technical software engineering knowledge with digital entrepreneurship, enterprise cloud solutions, and educational CBT systems.'
  ],
  areasOfExpertise: [
    'Web Development',
    'Android Application Development',
    'Software Development',
    'Cybersecurity',
    'Network Engineering',
    'Systems Administration',
    'Cloud Computing',
    'DevOps',
    'Digital Solutions',
    'Project Management',
    'Digital Entrepreneurship',
    'Educational Technology'
  ],
  selectedProjects: [
    {
      title: 'TonyGists',
      description: 'A digital platform providing technology-related services, in-depth technical analysis, and digital solutions.',
      category: 'Digital Platform & Web Services',
      link: '/'
    },
    {
      title: 'TonyGists Smart Test Hub',
      description: 'An online examination and assessment platform designed to support schools and organizations in conducting computer-based tests (CBT).',
      category: 'Educational Technology',
      link: '/smart-test-hub'
    },
    {
      title: 'TonyGists Browser',
      description: 'An Android mobile browsing and web navigation application with fast rendering capabilities.',
      category: 'Android Application'
    },
    {
      title: 'TonyGists Mail',
      description: 'A dedicated email and communication management solution for organization workflows.',
      category: 'Communication & Web Portal',
      link: '/tonygists-mail'
    },
    {
      title: 'Utility & Productivity Systems',
      description: 'A suite of Android and web utilities including location-tracking tools, VTU portals, and administrative software solutions.',
      category: 'Software Utilities',
      link: '/products'
    }
  ],
  verifiedContact: {
    email: 'tonygists@gmail.com',
    website: 'https://www.tonygists.name.ng'
  },
  canonicalUrl: 'https://www.tonygists.name.ng/author/tony-odijie',
  avatarPlaceholderText: 'TO'
};
