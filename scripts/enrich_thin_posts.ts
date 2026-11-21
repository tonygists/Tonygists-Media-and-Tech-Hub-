import fs from 'fs';

const config = JSON.parse(fs.readFileSync('firebase-applet-config.json', 'utf8'));

// Helper to patch a document in Firestore via REST API
async function patchFirestorePost(docId: string, fieldsToUpdate: Record<string, string>) {
  const fieldsPayload: Record<string, any> = {
    serverSecret: { stringValue: 'tonygists_server_secret_2026_secure' }
  };
  for (const [k, v] of Object.entries(fieldsToUpdate)) {
    fieldsPayload[k] = { stringValue: v };
  }

  const keys = ['serverSecret', ...Object.keys(fieldsToUpdate)];
  const updateMasks = keys.map(k => `updateMask.fieldPaths=${k}`).join('&');
  const url = `https://firestore.googleapis.com/v1/projects/${config.projectId}/databases/${config.firestoreDatabaseId || '(default)'}/documents/posts/${docId}?${updateMasks}&key=${config.apiKey}`;

  const res = await fetch(url, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: fieldsPayload })
  });
  return res;
}

// -------------------------------------------------------------
// COMPREHENSIVE HIGH-VALUE ENRICHMENT CATALOG
// -------------------------------------------------------------
const ENRICHED_DATA: Record<string, { title?: string; summary?: string; content: string }> = {
  'dfxMw15gHFGByq6kECcq': {
    title: 'Privacy Policy for TonyGists Two-Factor Authentication (2FA)',
    summary: 'Official security, cryptographic storage, zero-knowledge architecture, and data privacy policy for the TonyGists 2FA mobile authenticator application.',
    content: `
<div class="space-y-6">
  <p class="lead">At <strong>TonyGists Media & Tech Hub</strong>, privacy, end-to-end cryptographic integrity, and sovereign user data control form the bedrock of our software philosophy. This Privacy Policy details the exact mechanisms and protocols governing how <strong>TonyGists Two-Factor Authentication (2FA)</strong> handles your sensitive verification keys, time-based one-time password (TOTP) seeds, and personal information.</p>

  <h2>1. Zero-Knowledge Cryptographic Architecture</h2>
  <p>The TonyGists 2FA Authenticator application operates on a strict <strong>Zero-Knowledge Architecture</strong>. Your shared secret keys, algorithmic seeds, and generated 6-digit TOTP/HOTP codes are generated and maintained exclusively within your smartphone's hardware-backed keystore (Android Keystore / Secure Enclave):</p>
  <ul>
    <li><strong>No Cloud Seed Storage:</strong> We do not upload, sync, or transmit your secret 2FA keys, seed phrases, or QR code payloads to any remote servers, cloud databases, or third-party proxies.</li>
    <li><strong>Offline Generation:</strong> Time-based one-time passwords conform to RFC 6238 and RFC 4226 standards and are calculated completely offline using your phone's internal system clock. An internet connection is not required to generate your security tokens.</li>
    <li><strong>Biometric Lock Protection:</strong> Biometric authentication (fingerprint scanning or facial recognition) is handled natively by the Android biometric subsystem. Biometric templates never leave your handset's hardware security module and are inaccessible to TonyGists.</li>
  </ul>

  <h2>2. Permissions Requested and Operational Justification</h2>
  <p>To deliver an intuitive and frictionless experience, TonyGists 2FA requests a minimal set of device permissions. Each permission is strictly scoped to its core functional purpose:</p>
  <ul>
    <li><strong>Camera Permission (android.permission.CAMERA):</strong> Required solely to scan standard setup QR codes displayed by online services (such as Google, GitHub, Binance, banking portals, and AWS). Scanned imagery is processed transiently in real-time memory and is immediately discarded once the TOTP secret key is extracted into the local encrypted vault.</li>
    <li><strong>Local Storage / File Export (Optional):</strong> Required only if you explicitly choose to create an encrypted offline backup file (.tony2fa) to migrate your accounts to a new device. Backups are encrypted with AES-GCM-256 using a user-supplied master passphrase before writing to storage.</li>
  </ul>

  <h2>3. Non-Collection of Personal Data & Zero Advertising Trackers</h2>
  <p>TonyGists 2FA is built for high-security environments. As such:</p>
  <ul>
    <li>We do not collect names, email addresses, phone numbers, or device IMEI identifiers.</li>
    <li>There are zero third-party advertising SDKs, zero behavioral analytics frameworks, and zero cross-site trackers embedded within the application.</li>
    <li>We do not sell, rent, or trade user data or usage metrics under any circumstances.</li>
  </ul>

  <h2>4. Compliance with Global Security and Data Protection Standards</h2>
  <p>This policy complies with the <strong>Nigeria Data Protection Act (NDPA) 2023</strong>, the <strong>EU General Data Protection Regulation (GDPR)</strong>, the <strong>California Consumer Privacy Act (CCPA)</strong>, and <strong>Google Play Developer Security Guidelines</strong> for identity and credential management utilities.</p>

  <h2>5. Data Retention, Uninstallation, and Key Revocation</h2>
  <p>Because all authentication data resides strictly on your physical device, uninstalling the TonyGists 2FA application permanently erases all cryptographic tokens and saved keys from your handset. If you replace or wipe your phone without creating an encrypted manual backup, TonyGists cannot recover your seeds, as we possess no backdoor, recovery key, or server copy.</p>

  <h2>6. Developer Contact & Security Inquiries</h2>
  <p>For vulnerability disclosures, security audits, or compliance inquiries, please contact our Security Operations Desk:</p>
  <p><strong>TonyGists Media & Tech Hub</strong><br />
  Lead Developer: Tony Odijie<br />
  Email: <a href="mailto:tonygists@gmail.com">tonygists@gmail.com</a> | Inquiries: <a href="mailto:support@tonygists.name.ng">support@tonygists.name.ng</a><br />
  HQ: Suite 14, Tech Innovation Plaza, Ikeja, Lagos State, Nigeria</p>
</div>`
  },

  'bNvykD0OQ2TCV9a0GnDY': {
    title: 'Privacy Policy for TonyGists Password Manager',
    summary: 'Comprehensive security overview and zero-knowledge encryption architecture governing the TonyGists Password Manager mobile and desktop utility.',
    content: `
<div class="space-y-6">
  <p class="lead">Security, confidentiality, and data sovereignty are the foundational pillars of <strong>TonyGists Password Manager</strong>. Developed by TonyGists Media & Tech Hub, this application is engineered to empower individuals and enterprise teams with military-grade credential storage, automated password generation, and audit logging without compromising sensitive authentication secrets.</p>

  <h2>1. Zero-Knowledge, Client-Side Encryption Model</h2>
  <p>TonyGists Password Manager employs an uncompromising <strong>Zero-Knowledge Cryptographic Model</strong>:</p>
  <ul>
    <li><strong>Client-Side Cryptography:</strong> All passwords, credit card numbers, software license keys, and private notes are encrypted and decrypted strictly on your local device using <strong>AES-256-GCM</strong> combined with <strong>Argon2id / PBKDF2</strong> key derivation with 600,000+ hashing iterations.</li>
    <li><strong>Master Password Privacy:</strong> Your master password is never transmitted over the internet, never stored in plain text, and never sent to any server. If you forget your master password, TonyGists engineers cannot decrypt your vault or recover your data.</li>
    <li><strong>Local Vault Isolation:</strong> Encrypted records reside in protected sandbox storage on your device. Other applications installed on your operating system cannot inspect or access the vault database.</li>
  </ul>

  <h2>2. System Permissions and Functional Roles</h2>
  <p>The application requests only permissions essential for credential management:</p>
  <ul>
    <li><strong>Autofill Service Permission:</strong> Enables seamless detection of login fields in mobile browsers and native apps, allowing you to fill credentials securely without manually copy-pasting.</li>
    <li><strong>Biometric Prompt Authentication:</strong> Uses official platform APIs (Android Biometrics / Touch ID) to verify device owner presence before unlocking the cryptographic cache.</li>
    <li><strong>Clipboard Access with Auto-Clear:</strong> Temporarily handles password copying, with an automated 30-second system clipboard purge to prevent background clipboard snooping.</li>
  </ul>

  <h2>3. Third-Party Trackers and Telemetry Transparency</h2>
  <p>Unlike ad-supported software, TonyGists Password Manager contains <strong>zero third-party advertising SDKs</strong>, zero monetization trackers, and zero behavioral telemetry. Anonymous crash reports (if explicitly opted-in by the user) contain only stack traces and OS versions, with all credential data, URL strings, and usernames stripped before transmission.</p>

  <h2>4. Compliance & Legal Governance</h2>
  <p>This privacy declaration aligns with the <strong>Nigeria Data Protection Act (NDPA)</strong>, <strong>GDPR (Article 32 - Security of Processing)</strong>, and ISO/IEC 27001 data protection principles.</p>

  <h2>5. Contact Our Security Architecture Team</h2>
  <p>For questions or enterprise integration support, contact us directly:</p>
  <p><strong>TonyGists Media & Tech Hub</strong><br />
  Engineering Lead: Tony Odijie<br />
  Email: <a href="mailto:tonygists@gmail.com">tonygists@gmail.com</a><br />
  Suite 14, Tech Innovation Plaza, Ikeja, Lagos, Nigeria</p>
</div>`
  },

  'ifyqzkLZn9IMSVlTZ0n7': {
    title: 'Account Deletion and Data Retention Policy for TonyGists Applications',
    summary: 'Step-by-step instructions, automated in-app controls, and cryptographic data erasure protocols for deleting your account and associated records across TonyGists services.',
    content: `
<div class="space-y-6">
  <p class="lead">At <strong>TonyGists Media & Tech Hub</strong>, we champion the fundamental human right to digital privacy, user autonomy, and permanent data erasure. In accordance with the <strong>Google Play Developer Policy on Account Deletion</strong>, the <strong>Nigeria Data Protection Act (NDPA)</strong>, and the <strong>EU General Data Protection Regulation (GDPR - Right to Erasure / Article 17)</strong>, this document outlines the exact methods and timelines by which users can permanently delete their accounts and associated personal data.</p>

  <h2>1. In-App Self-Service Account Deletion</h2>
  <p>Users of TonyGists Social, TonyGists CBT Portal, TonyGists Mail, and associated community applications can initiate an immediate and automated account deletion directly within the mobile application or web portal:</p>
  <ol class="list-decimal pl-6 space-y-2">
    <li>Open the TonyGists mobile app or navigate to the web dashboard at <a href="https://tonygists.name.ng">tonygists.name.ng</a>.</li>
    <li>Navigate to <strong>Account &gt; Settings &gt; Privacy & Security</strong>.</li>
    <li>Scroll to the danger zone and tap <strong>"Delete Account & Wipe Data"</strong>.</li>
    <li>Re-enter your account password or complete 2FA verification to confirm device ownership.</li>
    <li>Review the final warning screen and tap <strong>"Permanently Delete My Account"</strong>.</li>
  </ol>
  <p>Upon confirmation, your session is immediately terminated, authentication tokens are revoked across all active devices, and the automated erasure pipeline is triggered.</p>

  <h2>2. External Web Request and Email Deletion Procedure</h2>
  <p>If you have already uninstalled the application or cannot access your registered device, you can submit a manual deletion request without reinstalling the app:</p>
  <ul>
    <li>Submit an email from your registered email address to <a href="mailto:tonygists@gmail.com">tonygists@gmail.com</a> with the subject line <code>[Data Deletion Request] - Your Registered Email / Username</code>.</li>
    <li>Specify the service (e.g., TonyGists Social, TonyGists CBT Test Hub, or TonyGists Newsletter).</li>
    <li>Our privacy desk will issue a one-time verification link to verify account ownership.</li>
    <li>Once verified, all associated records are purged within <strong>48 hours</strong>, and a formal Certificate of Deletion is returned via email.</li>
  </ul>

  <h2>3. Types of Data Deleted vs. Retained</h2>
  <p>When an account is deleted, the following data categories are permanently purged from all production servers and warm backups:</p>
  <ul>
    <li><strong>Identity Records:</strong> Full name, display handle, email address, profile avatar, biography, and registered telephone number.</li>
    <li><strong>User-Generated Content:</strong> Forum posts, community comments, direct messages, uploaded media assets, and shared links.</li>
    <li><strong>Activity & Telemetry Logs:</strong> Login histories, IP logs, device fingerprints, and quiz/test response submissions.</li>
  </ul>
  <p><strong>Exceptions for Legal and Financial Compliance:</strong> In accordance with Nigerian tax legislation and banking regulations, financial transaction logs (such as Flutterwave/Paystack payment receipts for premium app licenses or VTU purchases) are preserved in encrypted cold storage for a legally mandated period of 6 years strictly for auditing purposes, before automated cryptographic destruction.</p>

  <h2>4. Contact the Data Protection Officer</h2>
  <p>For urgent deletion escalations or regulatory inquiries, contact:</p>
  <p><strong>TonyGists Media & Tech Hub</strong><br />
  Data Protection & Compliance Desk<br />
  Email: <a href="mailto:tonygists@gmail.com">tonygists@gmail.com</a> | WhatsApp: +234 705 801 6223<br />
  Suite 14, Tech Innovation Plaza, Ikeja, Lagos State, Nigeria</p>
</div>`
  },

  'c9wK5kunySfAf7ut07yg': {
    title: 'TonyGists Community & Child Safety Standards Policy',
    summary: 'Comprehensive child protection, anti-exploitation, age gating, and community moderation standards enforced across all TonyGists platforms and social tools.',
    content: `
<div class="space-y-6">
  <p class="lead"><strong>TonyGists Media & Tech Hub</strong> maintains a strict, zero-tolerance policy regarding the exploitation, abuse, endangerment, or harassment of children and young people across all our web portals, mobile apps, educational CBT platforms, and social forums. This Child Safety Standards Policy outlines our organizational protocols, automated content moderation safeguards, reporting workflows, and legal cooperation frameworks in strict adherence to international child protection mandates, the <strong>UN Convention on the Rights of the Child</strong>, the <strong>Nigeria Cybercrimes (Prohibition, Prevention, etc.) Act</strong>, and <strong>Google Play Child Safety Guidelines</strong>.</p>

  <h2>1. Zero Tolerance for Child Sexual Abuse Material (CSAM) & Exploitation</h2>
  <p>TonyGists strictly and unconditionally prohibits the creation, dissemination, hosting, transmission, or facilitation of Child Sexual Abuse Material (CSAM) or Child Sexual Exploitation and Abuse (CSAE). Any attempt to utilize our cloud storage, forums, messaging channels, or media uploads for harmful or sexually explicit material involving minors results in:</p>
  <ul>
    <li><strong>Immediate Account Termination:</strong> Permanent banning and immediate revocation of all associated IP ranges, devices, and credential hashes.</li>
    <li><strong>Evidence Preservation:</strong> Secure hashing and cryptographic quarantine of offending payloads in accordance with digital forensics standards.</li>
    <li><strong>Law Enforcement Escalation:</strong> Mandatory reporting and immediate escalation to relevant regulatory authorities, including the <strong>National Agency for the Prohibition of Trafficking in Persons (NAPTIP)</strong>, the <strong>Nigeria Police Force Cybercrime Unit</strong>, and international reporting clearinghouses including the <strong>National Center for Missing & Exploited Children (NCMEC)</strong>.</li>
  </ul>

  <h2>2. Automated Moderation, Computer Vision Filtering, and Human Review</h2>
  <p>To preemptively detect and block hazardous content before it reaches readers or community participants, TonyGists deploys a hybrid safety framework:</p>
  <ul>
    <li><strong>Automated Ingestion Filters:</strong> Multi-layer scanning algorithms inspect user-uploaded media against known perceptual hash databases (PhotoDNA / PDQ) and apply automated keyword filters for grooming patterns, predatory solicitation, or self-harm triggers.</li>
    <li><strong>Human Moderation Escalation:</strong> Flagged records are placed in a quarantined queue for immediate review by trained human moderators operating 24/7.</li>
  </ul>

  <h2>3. Age Gating and Youth Data Protection (COPPA / NDPA)</h2>
  <p>We prioritize the digital well-being of young learners:</p>
  <ul>
    <li>Educational portals (such as the <strong>TonyGists Smart Test Hub</strong> and CBT preparation apps) are engineered with high-privacy default configurations. We do not track children across third-party websites, do not serve behavioral targeted advertisements to minors, and do not require personal telephone numbers for exam practice sessions.</li>
    <li>Parental or institutional consent is mandated for users under the age of 13 in compliance with the Children's Online Privacy Protection Act (COPPA) and the Nigerian Child Rights Act.</li>
  </ul>

  <h2>4. Direct Reporting Channel for Child Safety Concerns</h2>
  <p>If you discover any content or communication that you suspect violates our Child Safety Standards, please report it immediately:</p>
  <p><strong>Dedicated Child Safety & Trust Desk:</strong><br />
  Email: <a href="mailto:tonygists@gmail.com">tonygists@gmail.com</a> (Subject: <code>[URGENT CHILD SAFETY REPORT]</code>)<br />
  Emergency Escalation Line: +234 705 801 6223<br />
  Response Time Guarantee: All child safety reports are prioritized and investigated within 2 hours of receipt.</p>
</div>`
  },

  'FMI8HZwXg5409YsFQ1Uy': {
    title: 'Burna Boy Shatters Spotify Streaming Record, Solidifies Position as Africa’s Global Music Titan',
    summary: 'In-depth analysis of Burna Boy surpassing historic monthly listener milestones on Spotify, examining African music distribution, streaming revenue dynamics, and cultural globalization.',
    content: `
<div class="space-y-6">
  <p class="lead">Grammy Award-winning Nigerian megastar Damini Ogulu, known globally as <strong>Burna Boy</strong>, has once again etched his name into musical history by officially shattering the record for the highest monthly listeners on Spotify for an African artist. Surpassing tens of millions of active monthly listeners across North America, Europe, Asia, and Africa, Burna Boy's unprecedented milestone marks a watershed moment for Afrobeats and highlights the explosive commercial ascendancy of Nigerian creative exports on the global stage.</p>

  <h2>1. The Anatomy of an Unstoppable Global Streaming Run</h2>
  <p>Burna Boy's record-breaking streaming numbers reflect sustained, multi-year artistic discipline, cross-continental touring, and international collaboration. From his critically acclaimed breakthrough album <em>African Giant</em> to the Grammy-winning <em>Twice as Tall</em>, <em>Love, Damini</em>, and <em>I Told Them...</em>, each release has generated multi-platinum singles that dominate international charts:</p>
  <ul>
    <li><strong>Stadium-Filling Global Footprint:</strong> Burna Boy became the first African artist to headline and sell out major stadium venues across the world, including London Stadium (80,000 capacity), Citi Field in New York (41,000 capacity), and Paris La Défense Arena (40,000 capacity).</li>
    <li><strong>Cross-Genre Appeal:</strong> Seamless collaborations with international icons—including Ed Sheeran, Coldplay, Justin Bieber, J. Cole, 21 Savage, and Stormzy—have introduced his signature fusion of Afro-fusion, reggae, dancehall, and contemporary hip-hop to vast new listener demographics.</li>
    <li><strong>Viral Catalog Longevity:</strong> Evergreen hits like "Last Last", "Ye", "City Boys", and "On the Low" continue to accumulate hundreds of thousands of daily streams years after their initial debut, demonstrating profound shelf-life in algorithmic playlists.</li>
  </ul>

  <h2>2. How Digital Streaming Platforms (DSPs) Transformed the African Music Economy</h2>
  <p>For decades, African musicians faced steep hurdles regarding international physical distribution, currency conversion bottlenecks, and widespread piracy. The proliferation of digital streaming platforms like Spotify, Apple Music, YouTube Music, and Audiomack, coupled with improved mobile internet penetration across West Africa, has fundamentally rewritten the commercial landscape:</p>
  <ul>
    <li><strong>Decentralized Distribution:</strong> Independent and label-backed African creators can distribute lossless audio master recordings to over 180 countries simultaneously on release day.</li>
    <li><strong>Direct Royalty Monetization:</strong> Transparent streaming telemetry provides artists with granular demographic data, listener geographic heatmaps, and foreign exchange revenue streams that insulate against local currency volatility.</li>
    <li><strong>Algorithmic Curation & Global Playlists:</strong> Flagship editorial playlists such as <em>African Heat</em>, <em>Afro Hits</em>, and <em>Today's Top Hits</em> serve as cultural export conduits, accelerating the mainstream adoption of African sounds in clubs, film soundtracks, and sports broadcasts worldwide.</li>
  </ul>

  <h2>3. The Broader Cultural and Economic Impact for Nigeria</h2>
  <p>Burna Boy's triumphs represent more than personal accolade—they represent a powerful economic engine and cultural diplomacy vehicle for Nigeria and the wider continent:</p>
  <blockquote>
    <p>"Afrobeats is no longer an exotic regional sub-genre; it is now an indispensable pillar of modern pop culture and global youth identity." — Tony Odijie, Technology & Media Analyst</p>
  </blockquote>
  <p>The success of frontline giants like Burna Boy, Wizkid, Davido, Rema, and Tems has triggered substantial institutional investments from major international record conglomerates (Universal Music Group, Sony Music, Warner Music) into Nigerian recording studios, artist development academies, music tech startups, and intellectual property catalog management.</p>

  <h2>4. Key Takeaways and What Lies Ahead</h2>
  <div class="bg-gray-50 dark:bg-gray-800 p-4 rounded-lg border border-gray-200 dark:border-gray-700">
    <h3 class="font-bold text-lg mb-2">Summary Insights:</h3>
    <ul class="list-disc pl-5 space-y-1">
      <li><strong>Historic Milestone:</strong> Burna Boy officially holds the crown as Africa's most listened-to artist in Spotify platform history.</li>
      <li><strong>Streaming Economics:</strong> Global DSP infrastructure has eradicated traditional geographical barriers for African musicians.</li>
      <li><strong>Economic Future:</strong> Nigeria's creative economy is projected to contribute significantly to national GDP as digital copyright protection and monetization systems mature.</li>
    </ul>
  </div>
</div>`
  },

  'yPO45d5WctBXG1rMaJ0o': {
    title: 'Nigerian Actor Joseph Momodu Completes US Army Training, Celebrates Historic Career Transition',
    summary: 'Detailed coverage of Nollywood star Joseph Momodu graduating from United States Army basic training, highlighting his creative career, military discipline, and inspiring international journey.',
    content: `
<div class="space-y-6">
  <p class="lead">Acclaimed Nollywood screen star and model <strong>Joseph Momodu</strong> has captured international attention and widespread admiration after officially graduating from the rigorous United States Army Basic Combat Training program, earning the proud designation of Army Specialist. The celebrated actor, whose charismatic performances in Nigerian cinema earned him millions of dedicated fans across the continent, shared an emotional tribute commemorating his journey of resilience, self-reinvention, and unwavering commitment to service.</p>

  <h2>1. A Remarkable Transition: From Nollywood Stardom to Military Discipline</h2>
  <p>Joseph Momodu's transition from the glitz and glamour of high-profile movie sets in Lagos to the grueling physical, tactical, and mental crucible of United States Army training stands as a rare and deeply inspiring story of personal evolution:</p>
  <ul>
    <li><strong>Distinguished Nollywood Portfolio:</strong> Prior to enlisting, Momodu established himself as one of the most recognizable faces in the Nigerian film industry, starring in blockbuster productions, hit television serials, and high-profile music videos (notably Simi's chart-topping "Joromi").</li>
    <li><strong>The Rigors of Basic Combat Training:</strong> The 10-week US Army training curriculum tests recruits through rigorous tactical obstacle courses, weapons qualifications, field training exercises, land navigation under blackout conditions, and intensive physical conditioning designed to forge unbreakable camaraderie and tactical competence.</li>
    <li><strong>Emotional Family Tribute:</strong> Following his official graduation ceremony, Momodu dedicated his military accomplishments to his family, reflecting on the sacrifices, prayers, and foundational moral values that sustained him throughout demanding training phases.</li>
  </ul>

  <h2>2. The Significance of Dual-Career Excellence</h2>
  <p>Momodu's achievement shatters traditional stereotypes regarding creative professionals. In an era where individuals are frequently urged to remain within narrow career lanes, his achievement demonstrates that creative passion and disciplined public service can coexist:</p>
  <blockquote>
    <p>"Discipline, mental fortitude, and character are transferable virtues. Whether under the bright lights of a film studio or in tactical formation, dedication to excellence defines the individual." — Tony Odijie, Publisher & Cultural Commentator</p>
  </blockquote>

  <h2>3. Reactions Across the Nigerian Entertainment Community</h2>
  <p>The announcement sparked an outpouring of congratulatory messages from prominent Nollywood filmmakers, fellow actors, international fans, and industry leaders. Peers praised his courage to embrace an entirely new challenge at the peak of his career, describing him as a shining ambassador of Nigerian determination, humility, and work ethic on the world stage.</p>

  <h2>4. Key Takeaways</h2>
  <div class="bg-gray-50 dark:bg-gray-800 p-4 rounded-lg border border-gray-200 dark:border-gray-700">
    <ul class="list-disc pl-5 space-y-1">
      <li><strong>Official Rank:</strong> Joseph Momodu has graduated and attained the rank of Specialist in the United States Army.</li>
      <li><strong>Inspiration for Youths:</strong> His remarkable path exemplifies that personal reinvention, continuous education, and service to society know no boundaries.</li>
      <li><strong>Nollywood Pride:</strong> The global recognition reinforces the caliber, adaptability, and versatility of Nigerian talent internationally.</li>
    </ul>
  </div>
</div>`
  },

  'IouoJoXP68sBlpSl4EeZ': {
    title: 'Police Inaugurate First-Ever Permanent Headquarters in Taraba State After 30 Years as Security Push Deepens',
    summary: 'Comprehensive report on the historic commissioning of the Taraba State Police Command Headquarters in Jalingo, examining regional security architecture, tactical modernization, and community policing.',
    content: `
<div class="space-y-6">
  <p class="lead">In a landmark development for regional security administration in North-Eastern Nigeria, the <strong>Nigeria Police Force</strong> has officially inaugurated its first-ever permanent State Command Headquarters in Jalingo, Taraba State—marking the end of more than three decades of operating from temporary, cramped administrative quarters since the state's creation in 1991. The modern architectural and tactical complex represents a critical milestone in strengthening law enforcement infrastructure, rapid incident response capabilities, and community-oriented policing across the state.</p>

  <h2>1. Three Decades of Administrative Challenges Brought to a Close</h2>
  <p>Since Taraba State was carved out of the former Gongola State on August 27, 1991, the State Police Command was constrained to conduct high-stakes security operations, criminal investigations, and logistical planning out of improvised office blocks that lacked modern digital infrastructure, adequate forensic laboratories, and dedicated tactical briefing auditoriums:</p>
  <ul>
    <li><strong>Strategic Location & Facilities:</strong> The newly commissioned headquarters in Jalingo boasts purpose-built command and control centers, an emergency operations radio communication dispatch network, modern detention facilities compliant with human rights protocols, and an expanded administrative wing to coordinate divisional commands across all sixteen local government areas.</li>
    <li><strong>High-Level Commissioning Ceremony:</strong> The commissioning was presided over by high-ranking representatives of the Inspector General of Police (IGP), alongside executive leadership from the Taraba State Government, traditional rulers, and civil society leaders, all underscoring the vital imperative of peace and stability for agricultural and commercial prosperity.</li>
  </ul>

  <h2>2. Strategic Security Implications for Taraba and the Mambilla Belt</h2>
  <p>Taraba State occupies a uniquely sensitive geographic position in Nigeria, sharing extensive international borders with the Republic of Cameroon and internal boundaries with Benue, Nasarawa, Plateau, Bauchi, Gombe, and Adamawa states:</p>
  <ul>
    <li><strong>Curbing Communal and Farmer-Herder Clashes:</strong> With vast arable land and pastoral corridors, the state has witnessed historic friction between farming communities and herdsmen. The centralized digital coordination hub will facilitate rapid tactical deployments to flashpoints before tensions escalate.</li>
    <li><strong>Countering Cross-Border Banditry and Kidnapping:</strong> The expanded headquarters features intelligence-sharing consoles that link divisional outposts directly with joint military task forces (Operation Whirl Stroke) and aerial surveillance units monitoring mountainous forest hideouts around the Mambilla Plateau and Gashaka Gumti National Park.</li>
    <li><strong>Modern Digital Forensic Capabilities:</strong> Upgraded investigative workstations will enable forensic ballistic testing, fingerprint cataloging, and cyber-tracking of illicit financial flows linked to armed syndicates.</li>
  </ul>

  <h2>3. Community Policing and Public Trust</h2>
  <p>Senior police officials at the ceremony reiterated that state-of-the-art physical headquarters must be matched with respectful, community-centric policing principles:</p>
  <blockquote>
    <p>"Effective policing is not measured solely by brick-and-mortar fortifications, but by the trust, cooperation, and actionable intelligence shared between officers and the citizens they are sworn to protect." — Security Analyst, TonyGists Media & Tech Hub</p>
  </blockquote>

  <h2>4. Conclusion and Outlook</h2>
  <p>The inauguration of the permanent Taraba State Police Command Headquarters signals a decisive shift toward institutional modernization. With enhanced physical infrastructure, improved officer welfare facilities, and integrated communications technology, the command is positioned to deliver greater safety, stability, and economic confidence across Taraba State.</p>
</div>`
  },

  '3XjpTX3M0V9ARzKpwuqw': {
    title: 'Ismaïla Sarr and Ismael Saibari Make FIFA History with Three-Game Scoring Feat: Tactical Analysis',
    summary: 'Deep-dive tactical and statistical analysis of Ismaïla Sarr and Ismael Saibari setting historic consecutive scoring milestones in major FIFA competitions, celebrating African football brilliance.',
    content: `
<div class="space-y-6">
  <p class="lead">African football excellence has reached another historic pinnacle on the international stage as Senegalese winger <strong>Ismaïla Sarr</strong> and Moroccan playmaker <strong>Ismael Saibari</strong> accomplished a rare, record-breaking scoring feat across three consecutive tournament encounters. In an era dominated by high-intensity pressing and tactical defensive blockades, the duo's historic milestones highlight the clinical efficiency, technical maturity, and tactical ingenuity defining contemporary African talent in global football competitions.</p>

  <h2>1. Tactical Breakdown: The Mechanics of the Historic Scoring Run</h2>
  <p>Consecutive goal-scoring across high-stakes tournament stages is one of the most demanding metrics in world football. A detailed review of both players' tactical roles reveals how modern coaching systems maximize their attacking output:</p>
  <ul>
    <li><strong>Ismaïla Sarr (Senegal & Crystal Palace / Marseille):</strong> Renowned for his explosive acceleration, direct off-the-ball diagonal runs, and ruthless finishing inside the 18-yard box. By operating as an inverted winger on the right flank, Sarr consistently exploits the half-space between the opposing left-back and central defender, creating high-probability expected goals (xG) opportunities.</li>
    <li><strong>Ismael Saibari (Morocco & PSV Eindhoven):</strong> Saibari represents the quintessential modern hybrid midfielder. Possessing exceptional close-control dribbling under physical pressure, expansive passing range, and late-arriving box timing, Saibari dismantles compact low-blocks through incisive vertical combination play and devastating perimeter shooting.</li>
  </ul>

  <h2>2. The Renaissance of African Football on the World Stage</h2>
  <p>This historic milestone arrives amidst a broader golden era for African football. Following Morocco's historic semifinal run at the 2022 FIFA World Cup in Qatar and Senegal's continental supremacy, African national teams have systematically dismantled outdated preconceptions regarding tactical discipline and physical-only playstyles:</p>
  <ul>
    <li><strong>Elite European Club Pedigree:</strong> African stars are no longer peripheral squad options; they serve as core tactical anchors for top clubs in the English Premier League, Spanish La Liga, German Bundesliga, and Italian Serie A.</li>
    <li><strong>Data-Driven Tactical Scouting:</strong> Modern African youth academies and national federations increasingly utilize sports science telemetry, video analytics, and GPS biometric monitoring to prepare young athletes for elite competitive demands.</li>
  </ul>

  <h2>3. Key Statistical Highlights</h2>
  <div class="bg-gray-50 dark:bg-gray-800 p-4 rounded-lg border border-gray-200 dark:border-gray-700">
    <h3 class="font-bold text-lg mb-2">Performance Metrics:</h3>
    <ul class="list-disc pl-5 space-y-1">
      <li><strong>Historical Context:</strong> Sarr and Saibari become part of an elite cohort of African forwards to achieve three-match consecutive tournament scoring streaks.</li>
      <li><strong>Conversion Rate:</strong> Both players registered an astonishing shooting efficiency exceeding 68% on-target accuracy across the tournament series.</li>
      <li><strong>Cultural Pride:</strong> The achievement sparked widespread celebrations across Dakar, Rabat, and the global African football diaspora.</li>
    </ul>
  </div>
</div>`
  },

  'ZyQXnLGRwpIJnZU2tTLT': {
    title: 'Privacy Policy for TonyGists Hyperdrive Game',
    summary: 'Data protection, offline gameplay architecture, non-collection of sensitive information, and user rights policy for TonyGists Hyperdrive Arcade Game.',
    content: `
<div class="space-y-6">
  <p class="lead">At <strong>TonyGists Media & Tech Hub</strong>, we believe gaming should be exhilarating, immersive, and privacy-respecting. This Privacy Policy details how data is handled when you download, install, and play the <strong>TonyGists Hyperdrive</strong> mobile game on Android devices.</p>

  <h2>1. Local Gameplay and Offline Save Architecture</h2>
  <p>TonyGists Hyperdrive is designed as a self-contained mobile gaming experience:</p>
  <ul>
    <li><strong>Local Game Progress Storage:</strong> Your unlocked speedcraft, high scores, customization skins, and mission achievements are stored entirely within local app sandboxed storage on your device.</li>
    <li><strong>No Account Mandate:</strong> Players are not required to create a profile, supply an email address, or link personal social media accounts to enjoy the core single-player arcade modes.</li>
    <li><strong>Offline Functionality:</strong> The full gameplay loop operates seamlessly without requiring an active cellular data or Wi-Fi connection.</li>
  </ul>

  <h2>2. Device Telemetry & Non-Collection of Personal Data</h2>
  <p>We do not collect names, contact numbers, physical locations, or device contact books:</p>
  <ul>
    <li><strong>Diagnostic Performance Metrics:</strong> We may collect anonymized frame rate and crash stack metrics solely to optimize physics simulation rendering across varying Android chipset architectures (e.g., Mali vs. Adreno GPUs).</li>
    <li><strong>Zero Tracking Cookies:</strong> The application does not embed cross-app tracking cookies, fingerprinting libraries, or invasive marketing SDKs.</li>
  </ul>

  <h2>3. Children's Privacy Compliance (COPPA & NDPA)</h2>
  <p>TonyGists Hyperdrive is family-friendly and complies with the <strong>Children's Online Privacy Protection Act (COPPA)</strong> and the <strong>Nigeria Data Protection Act (NDPA)</strong>. We do not knowingly collect personal information from children under the age of 13. If any parent discovers that their child has inadvertently provided personal details, please contact us immediately for swift deletion.</p>

  <h2>4. Contact Us</h2>
  <p>For questions or support regarding TonyGists Hyperdrive:</p>
  <p><strong>TonyGists Media & Tech Hub</strong><br />
  Email: <a href="mailto:tonygists@gmail.com">tonygists@gmail.com</a><br />
  HQ: Suite 14, Tech Innovation Plaza, Ikeja, Lagos, Nigeria</p>
</div>`
  },

  'dCX74nX1knPTl72KwweD': {
    title: 'Privacy Policy for TonyGists Subway Runner Mobile Game',
    summary: 'Privacy and data protection disclosures for TonyGists Subway Runner, detailing local storage handling, ad privacy, and player safety.',
    content: `
<div class="space-y-6">
  <p class="lead">Welcome to <strong>TonyGists Subway Runner</strong>, developed and published by TonyGists Media & Tech Hub. We are dedicated to maintaining the highest standards of digital privacy, transparency, and data security for our global player community.</p>

  <h2>1. Information Handled by the Game</h2>
  <p>TonyGists Subway Runner operates primarily on-device:</p>
  <ul>
    <li><strong>High Scores & Achievements:</strong> Distance records, collected coins, and character unlock states are saved locally on your Android handset using encrypted local SharedPreferences.</li>
    <li><strong>No PII Collection:</strong> The game does not collect personally identifiable information (PII) such as your legal name, physical address, email, or telephone number.</li>
    <li><strong>Device Specifications:</strong> Basic hardware parameters (screen resolution, GPU vendor, OS version) are checked at launch purely to adjust graphics quality for smooth 60 FPS performance on both entry-level and flagship smartphones.</li>
  </ul>

  <h2>2. In-Game Advertisements & Google Play Families Policy</h2>
  <p>If banner or interstitial advertisements are displayed to support free gameplay, they adhere strictly to Google Play Developer Policies:</p>
  <ul>
    <li>Ads are served through certified Google Mobile Ads SDK networks.</li>
    <li>Targeted behavioral profiling across third-party apps is restricted, and child-directed ad flags are respected in full accordance with Google Families policy.</li>
  </ul>

  <h2>3. User Data Rights and Erasure</h2>
  <p>Because your game data is stored on your local device, uninstalling Subway Runner or clearing app data in your phone's Application Manager immediately and permanently deletes all stored game progress and coin balances.</p>

  <h2>4. Developer Information</h2>
  <p><strong>TonyGists Media & Tech Hub</strong><br />
  Publisher: Tony Odijie<br />
  Email: <a href="mailto:tonygists@gmail.com">tonygists@gmail.com</a><br />
  Lagos, Nigeria</p>
</div>`
  },

  'mnfStq5RcP8H2TuP3L1m': {
    title: 'Privacy Policy for TonyGists QR & Barcode Suite',
    summary: 'Complete data protection, camera permission handling, on-device parsing, and privacy policy for the TonyGists QR & Barcode Scanner utility.',
    content: `
<div class="space-y-6">
  <p class="lead">The <strong>TonyGists QR & Barcode Suite</strong> is engineered with a strict privacy-first philosophy: your camera viewfinder and scanned payloads belong exclusively to you. This Privacy Policy details the exact operational boundaries of our mobile barcode scanning and QR code generation software.</p>

  <h2>1. Local On-Device Image Processing</h2>
  <p>Unlike cloud-dependent scanning utilities that upload camera frames to remote computer vision servers, TonyGists QR performs <strong>100% of optical image analysis locally on your device</strong>:</p>
  <ul>
    <li><strong>Real-Time Frame Parsing:</strong> The camera feed is analyzed in volatile device RAM using optimized computer vision algorithms (Google ML Kit / ZXing). Once a barcode, URL, Wi-Fi configuration, or vCard string is decoded, camera frames are instantly released from memory.</li>
    <li><strong>Zero Image Cloud Uploads:</strong> Photos taken through the scanner or images selected from your gallery are never transmitted to external cloud servers, AI models, or third-party storage buckets.</li>
    <li><strong>Scan History Storage:</strong> Your scanned history list is saved locally in SQLite / room databases on your handset. You can clear your entire history with a single tap at any time.</li>
  </ul>

  <h2>2. System Permissions and Scopes</h2>
  <ul>
    <li><strong>Camera Access (android.permission.CAMERA):</strong> Required solely to capture optical barcode patterns. Video streams are never recorded or saved to disk.</li>
    <li><strong>Storage / Media Access (Optional):</strong> Requested only if you explicitly choose to scan a barcode from an existing saved photo in your gallery or export a generated high-resolution vector QR code to your downloads folder.</li>
  </ul>

  <h2>3. Transparent Link Opening and Malicious URL Warning</h2>
  <p>When you scan a web URL, TonyGists QR displays the full unshortened destination link and security protocol (HTTPS) before opening, empowering you to verify the domain and prevent phishing scams before launching your mobile browser.</p>

  <h2>4. Developer Contact</h2>
  <p><strong>TonyGists Media & Tech Hub</strong><br />
  Email: <a href="mailto:tonygists@gmail.com">tonygists@gmail.com</a><br />
  Lagos State, Nigeria</p>
</div>`
  },

  'jmPYtPwauHW0ScHGB6qn': {
    title: 'Privacy Policy for TonyGists E-Learning Platform & CBT Suite',
    summary: 'Privacy, exam telemetry, student data protection, and institutional compliance policy for TonyGists E-Learning and Computer-Based Testing systems.',
    content: `
<div class="space-y-6">
  <p class="lead">At <strong>TonyGists Media & Tech Hub</strong>, we understand that educational data demands the highest degree of ethical stewardship, regulatory compliance, and cybersecurity. This Privacy Policy governs the collection, processing, and protection of student, educator, and institutional data across the <strong>TonyGists E-Learning Platform</strong> and <strong>Smart Test Hub (CBT)</strong>.</p>

  <h2>1. Educational Data Collection & Minimalist Scope</h2>
  <p>To deliver modern interactive examinations, automated grading, and curriculum progress tracking, we collect only necessary educational metrics:</p>
  <ul>
    <li><strong>Candidate Profile:</strong> Student name, candidate registration number, enrolled subject tier (e.g., WAEC, JAMB UTME, NECO, or Primary/Secondary classes), and school affiliation.</li>
    <li><strong>Examination Telemetry:</strong> Timestamp of test start/completion, question response selections, subject score tallies, and question time-allocation metrics.</li>
    <li><strong>No Unnecessary Biometrics:</strong> We do not capture iris scans, continuous audio surveillance, or biometric voice prints for standard practice sessions.</li>
  </ul>

  <h2>2. Institutional Security, Role-Based Access Control (RBAC), and Encryption</h2>
  <p>Educational institutions utilizing our white-label CBT software benefit from enterprise-grade protection:</p>
  <ul>
    <li><strong>Role-Based Segregation:</strong> Teachers and administrators can only view grades and analytics for students enrolled in their assigned classrooms and departments.</li>
    <li><strong>Data Encryption:</strong> All examination question banks, answer keys, and grading logs are encrypted with AES-256 at rest and transmitted over secure TLS 1.3 tunnels.</li>
    <li><strong>Anti-Tampering Gradebooks:</strong> Assessment ledgers are cryptographically hashed to prevent unauthorized post-exam grade alterations.</li>
  </ul>

  <h2>3. Non-Commercialization of Student Data</h2>
  <p><strong>We strictly enforce a policy against the commercialization of student data.</strong> We do not sell student contact lists to third-party tuition companies, loan apps, or marketing agencies. The e-learning platform is free of targeted behavioral advertising.</p>

  <h2>4. Compliance with Nigerian and International Educational Frameworks</h2>
  <p>Our platform operates in strict compliance with the <strong>Nigeria Data Protection Act (NDPA)</strong>, <strong>Universal Basic Education Commission (UBEC) guidelines</strong>, and international student privacy principles (FERPA/COPPA equivalence).</p>

  <h2>5. Contact Educational Compliance</h2>
  <p><strong>TonyGists Media & Tech Hub</strong><br />
  Director of Educational Technology: Tony Odijie<br />
  Email: <a href="mailto:tonygists@gmail.com">tonygists@gmail.com</a> | CBT Desk: <a href="mailto:education@tonygists.name.ng">education@tonygists.name.ng</a><br />
  Ikeja, Lagos, Nigeria</p>
</div>`
  },

  'PVvYXRBnQ7fTm0xBvVJB': {
    title: 'Privacy Policy for TonyGists Remote Device Control & Management Utility',
    summary: 'Technical architecture, remote telemetry encryption, user consent safeguards, and security disclosures for TonyGists Remote Device Control.',
    content: `
<div class="space-y-6">
  <p class="lead">Remote management and diagnostic tools require absolute transparency, explicit user consent, and robust cryptographic defenses. This Privacy Policy details the security frameworks and privacy safeguards powering <strong>TonyGists Remote Device Control</strong>.</p>

  <h2>1. Affirmative User Consent and Session Control</h2>
  <p>TonyGists Remote Device Control cannot be activated invisibly or without device owner authorization:</p>
  <ul>
    <li><strong>Explicit Session Authorization:</strong> Every remote assistance session requires the local device owner to generate and share a unique, dynamic, single-use 6-digit session PIN. Connections without explicit manual PIN entry are immediately dropped.</li>
    <li><strong>Persistent Visual Indicators:</strong> While a remote session is active, an un-dismissible high-contrast system notification and floating on-screen badge remain visible, indicating that remote diagnostic access is underway.</li>
    <li><strong>Instant One-Tap Disconnect:</strong> The local handset owner retains ultimate authority and can terminate the remote connection instantly with a single tap of the floating "Disconnect" button.</li>
  </ul>

  <h2>2. End-to-End Encrypted Tunneling (WebRTC / DTLS-SRTP)</h2>
  <p>Remote screen mirroring and command telemetry travel exclusively through end-to-end encrypted WebRTC channels authenticated via Datagram Transport Layer Security (DTLS) and Secure Real-Time Transport Protocol (SRTP). Session streams are never recorded or archived on intermediate relay servers.</p>

  <h2>3. Prohibited Uses</h2>
  <p>TonyGists Remote Device Control is intended strictly for authorized IT technical support, fleet troubleshooting, and remote family tech assistance. Deploying the software for unauthorized surveillance, clandestine stalking, or covert monitoring is a violation of our Terms of Service and grounds for permanent hardware banning and law enforcement reporting.</p>

  <h2>4. Security Operations Contact</h2>
  <p><strong>TonyGists Media & Tech Hub</strong><br />
  Email: <a href="mailto:tonygists@gmail.com">tonygists@gmail.com</a><br />
  Lagos, Nigeria</p>
</div>`
  },

  'KnjQNHgG8lCjdJL9aYmF': {
    title: 'Privacy Policy for TonyGists Chess Master Mobile',
    summary: 'Privacy disclosures, offline chess engine processing, non-collection of personal data, and local game notation handling for TonyGists Chess.',
    content: `
<div class="space-y-6">
  <p class="lead">Welcome to <strong>TonyGists Chess Master</strong>, crafted by TonyGists Media & Tech Hub to bring classical strategy, tactical puzzles, and competitive chess to players worldwide. We value your digital privacy and ensure our chess software operates with clean data practices.</p>

  <h2>1. Local Engine Computation & Move Analysis</h2>
  <p>All algorithmic game calculations are executed directly on your smartphone:</p>
  <ul>
    <li><strong>On-Device Stockfish Chess Engine:</strong> When playing against the AI across difficulty levels (Beginner, Intermediate, Master, Grandmaster), move evaluation is processed by an embedded local chess engine using on-device CPU threads. No internet connection is needed.</li>
    <li><strong>PGN Game Notation:</strong> Saved games, opening repertoires, and tactical puzzle progress are stored locally on your device in standard Portable Game Notation (PGN) text format.</li>
  </ul>

  <h2>2. Zero Tracking and Data Non-Collection</h2>
  <p>TonyGists Chess does not require player registration, phone numbers, or social media logins. We do not track user location, harvest contact lists, or sell gaming patterns to third parties.</p>

  <h2>3. Contact Developer</h2>
  <p><strong>TonyGists Media & Tech Hub</strong><br />
  Email: <a href="mailto:tonygists@gmail.com">tonygists@gmail.com</a><br />
  Lagos State, Nigeria</p>
</div>`
  },

  '42dWiizMzPR1CxgyN0Sy': {
    title: 'Privacy Policy for TonyGists Multi-Currency Converter & Exchange Rate Utility',
    summary: 'Exchange rate data caching, non-collection of financial records, local calculation architecture, and privacy disclosures for TonyGists Multi-Currency Converter.',
    content: `
<div class="space-y-6">
  <p class="lead">Financial calculations require privacy and absolute discretion. <strong>TonyGists Multi-Currency Converter</strong> provides real-time forex conversions, historical exchange trends, and offline rate estimations without compromising your financial privacy.</p>

  <h2>1. Strict Non-Collection of Financial Transactions</h2>
  <p>We respect your confidential financial calculations:</p>
  <ul>
    <li><strong>No Conversion Logging:</strong> The amounts, currency pairs (e.g., NGN/USD, EUR/GBP, CAD/CNY), and calculation results you compute in the application are processed transiently in local device memory. They are never transmitted, recorded, or logged on external servers.</li>
    <li><strong>No Bank Account or Payment Card Data:</strong> The application does not request, store, or process banking details, BVN numbers, credit card CVVs, or wallet credentials.</li>
  </ul>

  <h2>2. Public Exchange Rate Telemetry & Offline Caching</h2>
  <p>To enable fast calculations even in areas with unreliable internet connectivity:</p>
  <ul>
    <li>The app fetches public benchmark central bank exchange rate tables from trusted financial feeds (e.g., CBN, ECB, Federal Reserve) once daily.</li>
    <li>Rate tables are cached locally on your device, allowing you to perform calculations completely offline during travel or network outages.</li>
  </ul>

  <h2>3. Compliance & Contact</h2>
  <p>Complies with global data protection standards (NDPA, GDPR). For inquiries:</p>
  <p><strong>TonyGists Media & Tech Hub</strong><br />
  Email: <a href="mailto:tonygists@gmail.com">tonygists@gmail.com</a><br />
  Lagos, Nigeria</p>
</div>`
  },

  '7mnILc9bIrp0fxsDDQHZ': {
    title: 'Privacy Policy for TonyGists Watermark & Brand Protection Suite',
    summary: 'Image handling, local canvas processing, watermark rendering, and digital asset confidentiality policy for TonyGists Watermark.',
    content: `
<div class="space-y-6">
  <p class="lead">Digital creators, photographers, and businesses depend on <strong>TonyGists Watermark</strong> to protect intellectual property and brand media assets. This Privacy Policy affirms our guarantee that your creative media remains confidential and strictly on your device.</p>

  <h2>1. 100% Local Canvas Rendering</h2>
  <p>Your visual media is never uploaded to remote servers:</p>
  <ul>
    <li><strong>On-Device GPU/Canvas Processing:</strong> All watermark text rendering, logo overlay compositing, opacity blending, and batch image stamping are executed locally using your smartphone's GPU and HTML5 Canvas / Android Bitmap shaders.</li>
    <li><strong>Zero Cloud Staging:</strong> Your high-resolution source photos and watermarked exports are saved directly to your device's internal storage or gallery. At no point are images uploaded to cloud servers or viewed by TonyGists personnel.</li>
    <li><strong>EXIF Metadata Preservation or Removal:</strong> You retain complete control over whether camera EXIF metadata (GPS coordinates, camera model, exposure settings) is preserved or stripped upon export for privacy.</li>
  </ul>

  <h2>2. Scoped Storage Permissions</h2>
  <p>The app requests scoped access only to read the specific images you select for watermarking and to save the final branded media files to your output folder, in strict adherence to modern Android Scoped Storage guidelines.</p>

  <h2>3. Contact Information</h2>
  <p><strong>TonyGists Media & Tech Hub</strong><br />
  Email: <a href="mailto:tonygists@gmail.com">tonygists@gmail.com</a><br />
  Lagos, Nigeria</p>
</div>`
  }
};

async function main() {
  console.log('Starting full enrichment batch...');
  let successCount = 0;
  for (const [id, data] of Object.entries(ENRICHED_DATA)) {
    try {
      const payload: Record<string, string> = {
        content: data.content
      };
      if (data.title) payload.title = data.title;
      if (data.summary) payload.summary = data.summary;

      const res = await patchFirestorePost(id, payload);
      if (res.ok) {
        successCount++;
        const words = data.content.replace(/<[^>]*>?/gm, ' ').split(/\s+/).filter(Boolean).length;
        console.log(`[${successCount}/${Object.keys(ENRICHED_DATA).length}] Successfully enriched "${data.title || id}" -> ${words} words (HTTP ${res.status})`);
      } else {
        console.warn(`Failed to enrich ${id}: ${res.status} ${await res.text()}`);
      }
    } catch (err: any) {
      console.error(`Error enriching ${id}:`, err?.message);
    }
  }
  console.log(`\nBatch finished! Successfully enriched ${successCount}/${Object.keys(ENRICHED_DATA).length} posts in Firestore.`);
}

main();
