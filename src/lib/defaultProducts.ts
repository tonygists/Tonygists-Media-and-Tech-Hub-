import { TechProduct } from '../types';

export const DEFAULT_TECH_PRODUCTS: TechProduct[] = [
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
