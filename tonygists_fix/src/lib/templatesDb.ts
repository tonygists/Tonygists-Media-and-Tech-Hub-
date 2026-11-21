import { TonygistsForm, FormCategory } from '../types';

export const FORM_CATEGORIES: FormCategory[] = [
  'Education',
  'Employment',
  'Business',
  'Healthcare',
  'Church',
  'Events',
  'Finance',
  'Government',
  'Real Estate',
  'Travel',
  'Technology',
  'Research',
  'Marketing',
  'Customer Feedback',
  'Legal',
  'Personal'
];

// Seed templates base definition generator to achieve 150+ professional templates across 16 categories
const generate150Templates = (): TonygistsForm[] => {
  const templates: TonygistsForm[] = [];

  const categoryPresets: Record<FormCategory, { titles: string[]; headerColor: string; bannerUrl: string }> = {
    Education: {
      titles: [
        'School Admission Application', 'Student Portal Registration', 'Course Evaluation Survey',
        'Teacher Feedback Form', 'Parent Teacher Conference Signup', 'Scholarship Application',
        'Library Membership Form', 'E-Exam Candidate Feedback', 'Student Transfer Request',
        'Graduation Ceremony RSVP'
      ],
      headerColor: '#1e3a8a',
      bannerUrl: 'https://images.unsplash.com/photo-1523050854058-8df90110c9f1?w=1200&auto=format&fit=crop&q=80'
    },
    Employment: {
      titles: [
        'Job Application Form', 'Employee Onboarding Portal', 'Annual Performance Review',
        'Exit Interview Questionnaire', 'Remote Work Request Form', 'Overtime Approval Slip',
        'Staff Training Survey', 'Interview Evaluation Form', 'Internship Application',
        'Employee Expense Reimbursement'
      ],
      headerColor: '#0f766e',
      bannerUrl: 'https://images.unsplash.com/photo-1521737711867-e3b97375f902?w=1200&auto=format&fit=crop&q=80'
    },
    Business: {
      titles: [
        'Client Intake Form', 'Vendor Registration Form', 'Purchase Order Request',
        'Business Partnership Agreement', 'Service Level Agreement Feedback', 'Project Brief Questionnaire',
        'Wholesale Account Signup', 'Discovery Form', 'Business Card Request',
        'Office Supplies Requisition'
      ],
      headerColor: '#4338ca',
      bannerUrl: 'https://images.unsplash.com/photo-1460925895917-afdab827c52f?w=1200&auto=format&fit=crop&q=80'
    },
    Healthcare: {
      titles: [
        'Patient Intake & History', 'Medical Consultation Request', 'COVID/Flu Screening Form',
        'Dental Appointment Booking', 'Telemedicine Consent Form', 'Pharmacy Prescription Refill',
        'Hospital Discharge Feedback', 'Health Insurance Claim', 'Blood Donation Registration',
        'Mental Wellness Check-in'
      ],
      headerColor: '#0369a1',
      bannerUrl: 'https://images.unsplash.com/photo-1519494026892-80bbd2d6fd0d?w=1200&auto=format&fit=crop&q=80'
    },
    Church: {
      titles: [
        'Church Membership Registration', 'Baptism Candidate Request', 'Prayer Request Submission',
        'Youth Fellowship Registration', 'Volunteer Ministry Signup', 'Tithe & Donation Record',
        'Bible Study Group Signup', 'Choir Audition Form', 'Evangelism Outreach Survey',
        'Pastoral Counseling Booking'
      ],
      headerColor: '#7c3aed',
      bannerUrl: 'https://images.unsplash.com/photo-1438232992991-995b7058bbb3?w=1200&auto=format&fit=crop&q=80'
    },
    Events: {
      titles: [
        'Conference Registration Form', 'Wedding Guest RSVP', 'Birthday Party Booking',
        'Exhibition Booth Booking', 'Concert Pass Application', 'Virtual Webinar Signup',
        'Sports Tournament Registration', 'Networking Dinner RSVP', 'Workshop Attendance Log',
        'Speaker Bio & Proposal Form'
      ],
      headerColor: '#be185d',
      bannerUrl: 'https://images.unsplash.com/photo-1511578314322-379afb476865?w=1200&auto=format&fit=crop&q=80'
    },
    Finance: {
      titles: [
        'Loan Application Form', 'Bank Account Opening Slip', 'Investment Risk Questionnaire',
        'Grant Application Form', 'Tax Filing Consultation Request', 'Credit Card Application',
        'Mortgage Pre-approval Form', 'Financial Planning Assessment', 'Audit Request Form',
        'Charity Donation Receipt Request'
      ],
      headerColor: '#15803d',
      bannerUrl: 'https://images.unsplash.com/photo-1559526324-4b87b5e36e44?w=1200&auto=format&fit=crop&q=80'
    },
    Government: {
      titles: [
        'Citizen Petition Form', 'Public Facility Booking', 'Driver License Renewal Request',
        'Voter Feedback Survey', 'City Improvement Reporting', 'Business Permit Application',
        'Zoning Compliance Request', 'Public Health Inquiry', 'Community Volunteer Signup',
        'Tax Payer Inquiry Form'
      ],
      headerColor: '#1e293b',
      bannerUrl: 'https://images.unsplash.com/photo-1541872703-74c5e44368f9?w=1200&auto=format&fit=crop&q=80'
    },
    'Real Estate': {
      titles: [
        'Property Rental Application', 'Tenant Maintenance Request', 'Real Estate Buying Inquiry',
        'Property Appraisal Booking', 'House Viewing Schedule', 'Lease Renewal Agreement Request',
        'Commercial Space Reservation', 'Land Inspection Booking', 'Mortgage Broker Inquiry',
        'Property Listing Submission'
      ],
      headerColor: '#c2410c',
      bannerUrl: 'https://images.unsplash.com/photo-1560518883-ce09059eeffa?w=1200&auto=format&fit=crop&q=80'
    },
    Travel: {
      titles: [
        'Visa Assistance Application', 'Tour Package Booking', 'Flight & Hotel Reservation',
        'Vacation Feedback Form', 'Travel Insurance Claim', 'Cruise Line Registration',
        'Car Rental Booking', 'Tour Guide Feedback', 'Passport Renewal Assistance',
        'Group Travel Inquiry'
      ],
      headerColor: '#0284c7',
      bannerUrl: 'https://images.unsplash.com/photo-1488646953014-85cb44e25828?w=1200&auto=format&fit=crop&q=80'
    },
    Technology: {
      titles: [
        'Software Bug Report', 'IT Support Ticket Submission', 'Feature Request Form',
        'API Integration Access Key Request', 'Cybersecurity Incident Report', 'Beta Tester Sign-up',
        'Hardware Procurement Request', 'Cloud Server Hosting Request', 'App Development Inquiry',
        'SaaS User Satisfaction Survey'
      ],
      headerColor: '#6366f1',
      bannerUrl: 'https://images.unsplash.com/photo-1518770660439-4636190af475?w=1200&auto=format&fit=crop&q=80'
    },
    Research: {
      titles: [
        'Academic Research Survey', 'Demographic Data Collection', 'Product Market Fit Questionnaire',
        'Clinical Trial Consent', 'Behavioral Science Assessment', 'Consumer Perception Study',
        'Ecology & Environment Survey', 'Focus Group Registration', 'Thesis Survey Questionnaire',
        'Statistical Data Entry Form'
      ],
      headerColor: '#0891b2',
      bannerUrl: 'https://images.unsplash.com/photo-1507679799987-c73779587ccf?w=1200&auto=format&fit=crop&q=80'
    },
    Marketing: {
      titles: [
        'Lead Generation Form', 'Newsletter Subscription Slip', 'Influencer Collaboration Request',
        'Brand Ambassador Application', 'Ad Campaign Feedback', 'Social Media Giveaway Entry',
        'Content Marketing Inquiry', 'Sponsorship Application', 'SEO Audit Request',
        'Product Sample Request'
      ],
      headerColor: '#d97706',
      bannerUrl: 'https://images.unsplash.com/photo-1533750349088-cd871a92f312?w=1200&auto=format&fit=crop&q=80'
    },
    'Customer Feedback': {
      titles: [
        'Customer Satisfaction Survey (CSAT)', 'Net Promoter Score (NPS) Form', 'Restaurant Dining Feedback',
        'E-Commerce Order Review', 'Hotel Stay Evaluation', 'Customer Service Quality Check',
        'Product Return / Refund Request', 'Warranty Claim Submission', 'Store Experience Feedback',
        'Service Cancellation Survey'
      ],
      headerColor: '#e11d48',
      bannerUrl: 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=1200&auto=format&fit=crop&q=80'
    },
    Legal: {
      titles: [
        'Non-Disclosure Agreement (NDA) Request', 'Legal Consultation Intake', 'Contract Review Form',
        'Power of Attorney Request', 'Copyright Infringement Claim', 'Whistleblower Anonymous Log',
        'Dispute Resolution Form', 'Trademark Registration Request', 'Will & Estate Inquiry',
        'Compliance Violation Log'
      ],
      headerColor: '#334155',
      bannerUrl: 'https://images.unsplash.com/photo-1450133064473-71024230f91b?w=1200&auto=format&fit=crop&q=80'
    },
    Personal: {
      titles: [
        'Personal Goal Tracker', 'Daily Habit Checklist', 'Expense Tracker Slip',
        'Fitness & Diet Questionnaire', 'Personal Contact Card', 'Family Reunion RSVP',
        'Book Club Member Form', 'Secret Santa Signup', 'Pet Care Instructions Form',
        'Travel Itinerary Share'
      ],
      headerColor: '#8b5cf6',
      bannerUrl: 'https://images.unsplash.com/photo-1499750310107-5fef28a66643?w=1200&auto=format&fit=crop&q=80'
    }
  };

  let globalCounter = 1;

  FORM_CATEGORIES.forEach(cat => {
    const config = categoryPresets[cat];
    
    // Create 10 variations per category (16 * 10 = 160 templates)
    config.titles.forEach((title, idx) => {
      const templateId = `tpl_${cat.toLowerCase().replace(/\s+/g, '_')}_${idx + 1}`;
      
      templates.push({
        id: templateId,
        title: title,
        description: `Official ${title} template powered by Tonygists Forms. Designed for instant deployment on desktop, tablet, and mobile devices.`,
        category: cat,
        isPublished: true,
        isAcceptingResponses: true,
        collectEmail: true,
        confirmationMessage: `Thank you! Your ${title} submission has been successfully received.`,
        createdAt: new Date(Date.now() - globalCounter * 86400000).toISOString(),
        updatedAt: new Date().toISOString(),
        responseCount: Math.floor(Math.random() * 80) + 5,
        isTemplate: true,
        templateCategory: cat,
        theme: {
          headerColor: config.headerColor,
          backgroundColor: '#f8fafc',
          headerBannerUrl: config.bannerUrl,
          fontFamily: 'Inter'
        },
        questions: [
          {
            id: 'q1',
            type: 'short_text',
            title: 'Full Name / Applicant Name',
            description: 'Enter legal full name as required for official records',
            required: true
          },
          {
            id: 'q2',
            type: 'email',
            title: 'Email Address',
            description: 'Confirmation and receipt will be dispatched here',
            required: true
          },
          {
            id: 'q3',
            type: 'phone',
            title: 'Phone Number',
            required: true
          },
          {
            id: 'q4',
            type: 'dropdown',
            title: 'Category / Select Option',
            required: true,
            options: [
              { id: 'opt1', label: 'Primary Option A' },
              { id: 'opt2', label: 'Standard Option B' },
              { id: 'opt3', label: 'Priority Option C' }
            ]
          },
          {
            id: 'q5',
            type: 'date',
            title: 'Preferred Date',
            required: true
          },
          {
            id: 'q6',
            type: 'passport_photo',
            title: 'Passport Photo / Identity Document Upload',
            description: 'Upload gallery photo or capture picture with mobile device camera',
            required: false,
            maxFileSizeMb: 5
          },
          {
            id: 'q7',
            type: 'rating',
            title: 'Importance / Preference Level',
            required: false,
            scaleMin: 1,
            scaleMax: 5
          },
          {
            id: 'q8',
            type: 'signature',
            title: 'Digital Signature & Declaration',
            description: 'Draw finger/mouse signature to authorize form submission',
            required: true
          },
          {
            id: 'q9',
            type: 'paragraph',
            title: 'Additional Remarks & Notes',
            required: false
          }
        ]
      });

      globalCounter++;
    });
  });

  return templates;
};

export const BUILTIN_TEMPLATES: TonygistsForm[] = generate150Templates();

export function getAllTemplates(category?: string, searchQuery?: string): TonygistsForm[] {
  let list = [...BUILTIN_TEMPLATES];

  if (category && category !== 'All') {
    list = list.filter(t => t.category?.toLowerCase() === category.toLowerCase() || t.templateCategory?.toLowerCase() === category.toLowerCase());
  }

  if (searchQuery && searchQuery.trim().length > 0) {
    const query = searchQuery.toLowerCase().trim();
    list = list.filter(t => 
      t.title.toLowerCase().includes(query) ||
      t.description.toLowerCase().includes(query) ||
      t.category?.toLowerCase().includes(query)
    );
  }

  return list;
}
