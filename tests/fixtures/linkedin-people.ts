/*
 * Invented people for the LinkedIn Profile Makeover's tests (src/apps/flagship/linkedin.test.ts, section 28): different
 * professions, experience levels and ways of pasting a profile. Each has a job post, and a fair draft made only from the
 * profile's own facts. No real person, employer data or recorded model reply.
 */
export interface Person {
  id: string;
  profile: string;
  job: string;
  target: string;
  answers?: string[];
  /** Work experience in the profile, or none (a student or fresher). */
  mode: "roles" | "none";
  /** How many roles, and projects, the profile has. */
  roles: number;
  projects: number;
  draft: {
    headlines: string[];
    about: string;
    roles?: [heading: string, bullets: string[]][];
    projects?: [heading: string, bullets: string[]][];
    verified: string[];
    learn: string[];
  };
}

export const PEOPLE: Person[] = [
  {
    id: "nurse",
    profile: `Anjali Thomas
Staff Nurse at Lakeside Hospital, Kochi

About
I am a registered nurse with 6 years of experience in critical care. I look after post-surgery patients and train new nurses on the ward.

Experience
Staff Nurse, Lakeside Hospital (Jun 2021 - Present)
- Cared for 8 ICU patients per shift, including ventilator care and medication administration
- Trained 12 new nurses on infection control
- Kept patient records in the hospital information system

Junior Nurse, St Marys Clinic (May 2018 - May 2021)
- Assisted doctors during minor surgeries
- Monitored vital signs and gave wound care

Education
BSc Nursing, Kerala Nursing College (2014 - 2018)

Skills
Patient care, ICU care, Ventilator care, Infection control, Wound care, Medication administration`,
    job: `ICU Nurse
Requirements:
- BSc Nursing with 3+ years in critical care
- Ventilator care, IV cannulation and medication administration
- Infection control and patient records
- BLS certification preferred
Responsibilities:
- Monitor vital signs
- Train junior nurses`,
    target: "ICU nurse roles",
    mode: "roles",
    roles: 2,
    projects: 0,
    draft: {
      headlines: [
        "**Recruiter Search:** ICU Staff Nurse | Ventilator Care | Infection Control | Medication Administration",
        "**Impact & Metrics:** Staff Nurse caring for 8 ICU patients per shift | 12 new nurses trained",
        "**Domain Specialist:** Critical Care Nurse | Post-surgery and ventilator patients",
        "**Problem Solver / Value:** Helping post-surgery patients recover safely in critical care",
        "**Personal Brand / Concise:** Registered nurse who trains the next team of ICU nurses",
      ],
      about: "I am a registered nurse with 6 years of experience in critical care.\n\nAt Lakeside Hospital I care for 8 ICU patients per shift, including ventilator care and medication administration. I have trained 12 new nurses on infection control.",
      roles: [
        ["Staff Nurse, Lakeside Hospital (Jun 2021 - Present)", ["Managed care for 8 ICU patients per shift, including ventilator care and medication administration", "Trained 12 new nurses on infection control", "Maintained patient records in the hospital information system"]],
        ["Junior Nurse, St Marys Clinic (May 2018 - May 2021)", ["Assisted doctors during minor surgeries", "Monitored vital signs and provided wound care"]],
      ],
      verified: ["Patient care", "ICU care", "Ventilator care", "Infection control", "Wound care", "Medication administration", "Patient records"],
      learn: ["IV cannulation", "BLS certification"],
    },
  },
  {
    id: "accountant",
    profile: `Rakesh Jain
Senior Accountant | GST, Tally, Taxation

About
I handle accounts, GST returns and audits for trading companies. I like clean books and on-time filings.

Experience
Senior Accountant at Mahavir Traders (Apr 2019 – Present)
• Prepared monthly GST returns for 14 branches
• Managed accounts payable of ₹2.5 crore a month in Tally Prime
• Reduced closing time from 10 days to 6 days
Accounts Executive at Shree Associates (Jan 2016 – Mar 2019)
• Maintained ledgers and bank reconciliation
• Supported statutory audit for 5 clients

Education
B.Com, Devi Ahilya University (2012 – 2015)

Skills
Tally, GST, Taxation, Excel, Bank reconciliation, Accounts payable, Audit`,
    job: `Accounts Manager
We need an accountant with GST, TDS and Tally experience.
Requirements:
- B.Com or M.Com
- 5+ years of experience in accounting
- GST returns, TDS, bank reconciliation
- SAP is a plus
- Advanced Excel`,
    target: "Accounts manager roles",
    answers: ["Closed the books for 14 branches every month", "", "Closing time down from 10 days to 6 days"],
    mode: "roles",
    roles: 2,
    projects: 0,
    draft: {
      headlines: [
        "**Recruiter Search:** Senior Accountant | GST Returns | Tally Prime | Taxation | Audit",
        "**Impact & Metrics:** Senior Accountant | GST returns for 14 branches | Closing time cut from 10 days to 6",
        "**Domain Specialist:** Accounts and GST specialist for trading companies",
        "**Problem Solver / Value:** Helping trading companies keep clean books and on-time filings",
        "**Personal Brand / Concise:** Accountant who likes clean books",
      ],
      about: "I handle accounts, GST returns and audits for trading companies.\n\nAt Mahavir Traders I prepare monthly GST returns for 14 branches and manage accounts payable of ₹2.5 crore a month in Tally Prime. I reduced closing time from 10 days to 6 days.",
      roles: [
        ["Senior Accountant at Mahavir Traders (Apr 2019 – Present)", ["Prepared monthly GST returns for 14 branches", "Managed accounts payable of ₹2.5 crore a month in Tally Prime", "Cut closing time from 10 days to 6 days"]],
        ["Accounts Executive at Shree Associates (Jan 2016 – Mar 2019)", ["Maintained ledgers and bank reconciliation", "Supported statutory audit for 5 clients"]],
      ],
      verified: ["Tally", "GST", "Taxation", "Excel", "Bank reconciliation", "Accounts payable", "Audit"],
      learn: ["SAP", "TDS"],
    },
  },
  {
    id: "sales",
    profile: `Imran Sheikh
Area Sales Manager at Orion Beverages

About
I run general trade sales for a beverage brand in Gujarat. I have grown distribution in small towns and built a team from scratch.

Experience
Area Sales Manager
Orion Beverages
Aug 2020 - Present
- Led a team of 9 sales executives across 4 districts
- Grew monthly sales by 32% in 2023
- Opened 210 new retail outlets

Sales Executive
Kesar Foods
Jul 2017 - Jul 2020
- Handled 60 distributors
- Negotiated trade terms with retailers

Skills
Sales management, Distribution, Negotiation, Team leadership, General trade, Channel sales`,
    job: `Regional Sales Manager - FMCG
Responsibilities
- Manage channel sales and distributors
- Lead a team of area sales managers
- Forecast monthly sales
Requirements
- MBA preferred
- 6+ years in FMCG sales
- Negotiation, distribution and CRM`,
    target: "Regional sales manager roles in FMCG",
    mode: "roles",
    roles: 2,
    projects: 0,
    draft: {
      headlines: [
        "**Recruiter Search:** Area Sales Manager | Channel Sales | Distribution | General Trade",
        "**Impact & Metrics:** Area Sales Manager | Monthly sales up 32% | 210 new outlets opened",
        "**Domain Specialist:** Beverage sales leader in general trade | Gujarat",
        "**Problem Solver / Value:** Growing distribution for beverage brands in small towns",
        "**Personal Brand / Concise:** Sales manager who builds teams from scratch",
      ],
      about: "I run general trade sales for a beverage brand in Gujarat.\n\nI lead a team of 9 sales executives across 4 districts, grew monthly sales by 32% in 2023 and opened 210 new retail outlets.",
      roles: [
        ["Area Sales Manager, Orion Beverages (Aug 2020 - Present)", ["Led a team of 9 sales executives across 4 districts", "Grew monthly sales by 32% in 2023", "Opened 210 new retail outlets"]],
        ["Sales Executive, Kesar Foods (Jul 2017 - Jul 2020)", ["Managed 60 distributors", "Negotiated trade terms with retailers"]],
      ],
      verified: ["Sales management", "Distribution", "Negotiation", "Team leadership", "General trade", "Channel sales"],
      learn: ["CRM", "Forecasting", "MBA"],
    },
  },
  {
    id: "teacher",
    profile: `Meera Iyer
Mathematics Teacher (Classes 9-12)

Summary
I teach maths to senior school students in a CBSE school. My lessons use real examples, so students stop fearing the subject.

Work Experience
PGT Mathematics, Sunrise Public School — Apr 2015 – Present
Taught maths to 160 students a year in classes 11 and 12. Raised the board exam pass rate from 82% to 96%. Started a weekly maths club.

Education
M.Sc Mathematics, University of Madras, 2013
B.Ed, 2014

Skills
Mathematics, Lesson planning, Classroom management, CBSE curriculum, Student assessment`,
    job: `PGT Maths Teacher
Requirements: B.Ed, CBSE curriculum, lesson planning, classroom management, smart board teaching
You will teach classes 11 and 12, prepare question papers and meet parents.`,
    target: "PGT maths teacher or academic coordinator roles",
    mode: "roles",
    roles: 1,
    projects: 0,
    draft: {
      headlines: [
        "**Recruiter Search:** PGT Mathematics Teacher | CBSE Curriculum | Lesson Planning | Classes 9-12",
        "**Impact & Metrics:** Maths Teacher | Board exam pass rate raised from 82% to 96%",
        "**Domain Specialist:** Senior school maths teacher in the CBSE curriculum",
        "**Problem Solver / Value:** Helping senior students stop fearing maths",
        "**Personal Brand / Concise:** Maths teacher who uses real examples",
      ],
      about: "I teach maths to senior school students in a CBSE school.\n\nI teach 160 students a year in classes 11 and 12, and raised the board exam pass rate from 82% to 96%. I also started a weekly maths club.",
      roles: [["PGT Mathematics, Sunrise Public School (Apr 2015 – Present)", ["Taught maths to 160 students a year in classes 11 and 12", "Raised the board exam pass rate from 82% to 96%", "Started a weekly maths club"]]],
      verified: ["Mathematics", "Lesson planning", "Classroom management", "CBSE curriculum", "Student assessment"],
      learn: ["Smart board teaching"],
    },
  },
  {
    id: "analyst",
    profile: `Karan Mehta
Data Analyst at Zestline Retail | SQL, Power BI, Python

About
I turn sales data into dashboards that store managers use every week. I enjoy finding the reason behind a number.

Experience
Data Analyst at Zestline Retail
Feb 2022 - Present
- Built 15 Power BI dashboards used by 40 store managers
- Wrote SQL queries on a 2 TB sales warehouse
- Automated weekly reports in Python, saving 6 hours a week

Education
B.Tech in Information Technology, 2017 - 2021

Skills
SQL, Power BI, Python, Excel, Pandas, Data visualization, Statistics

Certifications
Microsoft Power BI Data Analyst`,
    job: `Senior Data Analyst
Must have: SQL, Python, Tableau or Power BI, A/B testing
Good to have: dbt, Snowflake, Airflow
- Bachelor's degree in Computer Science, Information Technology or a related field
- Build dashboards and present insights to stakeholders`,
    target: "Senior data analyst roles in retail or e-commerce",
    mode: "roles",
    roles: 1,
    projects: 0,
    draft: {
      headlines: [
        "**Recruiter Search:** Data Analyst | SQL | Power BI | Python | Data Visualization",
        "**Impact & Metrics:** Data Analyst | 15 Power BI dashboards for 40 store managers | 6 hours a week saved",
        "**Domain Specialist:** Retail Data Analyst | Sales dashboards in Power BI and SQL",
        "**Problem Solver / Value:** Turning retail sales data into dashboards managers use every week",
        "**Personal Brand / Concise:** Data analyst who finds the reason behind a number",
      ],
      about: "I turn sales data into dashboards that store managers use every week.\n\nAt Zestline Retail I built 15 Power BI dashboards used by 40 store managers and automated weekly reports in Python, saving 6 hours a week.",
      roles: [["Data Analyst at Zestline Retail (Feb 2022 - Present)", ["Built 15 Power BI dashboards used by 40 store managers", "Wrote SQL queries on a 2 TB sales warehouse", "Automated weekly reports in Python, saving 6 hours a week"]]],
      verified: ["SQL", "Power BI", "Python", "Excel", "Pandas", "Data visualization", "Statistics"],
      learn: ["Tableau", "A/B testing", "dbt", "Snowflake", "Airflow", "Information Technology degree"],
    },
  },
  {
    id: "mechanical-intern",
    profile: `Harsh Patil
Mechanical Engineering Graduate | SolidWorks | AutoCAD

About
I am a 2024 mechanical engineering graduate who likes machine design. I learnt a lot about shop floor work in my internship.

Experience
Design Intern, Deccan Pumps (Jan 2024 - Jun 2024)
- Drew 25 pump parts in SolidWorks
- Checked tolerances with the production team

Projects
Solar Water Pump (2023)
Designed a small solar water pump for farms in our final year. Tested it at three flow rates.
Tools used: SolidWorks, ANSYS

Education
B.E. Mechanical Engineering, Pune University, 2020 - 2024

Skills
SolidWorks, AutoCAD, ANSYS, Machine design, GD&T`,
    job: `Graduate Engineer Trainee - Design
Requirements
- B.E./B.Tech in Mechanical Engineering
- SolidWorks or CATIA, AutoCAD, GD&T
- Good communication
Responsibilities
- Prepare 2D drawings
- Work with the production team`,
    target: "Design engineer roles, fresher",
    mode: "roles",
    roles: 1,
    projects: 1,
    draft: {
      headlines: [
        "**Recruiter Search:** Mechanical Engineering Graduate | SolidWorks | AutoCAD | ANSYS | GD&T",
        "**Impact & Metrics:** Design Intern | 25 pump parts drawn in SolidWorks",
        "**Domain Specialist:** Machine design graduate | SolidWorks and ANSYS",
        "**Problem Solver / Value:** Designing pumps that work on real farms",
        "**Personal Brand / Concise:** 2024 mechanical graduate who likes machine design",
      ],
      about: "I am a 2024 mechanical engineering graduate who likes machine design.\n\nAs a Design Intern at Deccan Pumps I drew 25 pump parts in SolidWorks and checked tolerances with the production team.",
      roles: [["Design Intern, Deccan Pumps (Jan 2024 - Jun 2024)", ["Drew 25 pump parts in SolidWorks", "Checked tolerances with the production team"]]],
      projects: [["Solar Water Pump (2023)", ["Designed a small solar water pump for farms", "Tested the pump at three flow rates"]]],
      verified: ["SolidWorks", "AutoCAD", "ANSYS", "Machine design", "GD&T"],
      learn: ["CATIA", "Communication", "Mechanical Engineering degree"],
    },
  },
  {
    id: "commerce-fresher",
    profile: `Pooja Verma
B.Com Graduate

About
I finished my B.Com in 2025. I am good with Excel and I like working with numbers and people.

Education
B.Com, Indore Christian College, 2022 - 2025

Skills
Excel, Tally, Communication, Data entry`,
    job: `Accounts Assistant (Fresher)
Requirements:
- B.Com graduate
- Tally and Excel
- Data entry, invoicing
- Good communication skills`,
    target: "Accounts assistant roles",
    mode: "none",
    roles: 0,
    projects: 0,
    draft: {
      headlines: [
        "**Recruiter Search:** B.Com Graduate | Excel | Tally | Data Entry",
        "**Impact & Metrics:** 2025 B.Com Graduate | Tally, Excel and data entry",
        "**Domain Specialist:** Commerce graduate with Tally and Excel",
        "**Problem Solver / Value:** B.Com graduate good with numbers and people",
        "**Personal Brand / Concise:** Commerce graduate open to accounts assistant roles",
      ],
      about: "I finished my B.Com in 2025. I am good with Excel and I like working with numbers and people.\n\nI am looking for accounts assistant roles where I can grow.",
      verified: ["Excel", "Tally", "Communication", "Data entry"],
      learn: ["Invoicing", "B.Com degree"],
    },
  },
  {
    id: "devops",
    profile: `Arjun Reddy
Senior DevOps Engineer | AWS, Kubernetes, Terraform

About
I build and run cloud platforms. I care about boring, reliable releases.

Experience
Senior DevOps Engineer — Nimbus Pay (Mar 2021 – Present)
- Migrated 120 services from EC2 to Kubernetes on AWS
- Cut deployment time from 45 minutes to 8 minutes with GitHub Actions
- Wrote Terraform modules used by 6 teams
DevOps Engineer — Cloudmint (Jul 2017 – Feb 2021)
- Set up Prometheus and Grafana monitoring for 300 servers
- Ran on-call for production systems

Skills
AWS, Kubernetes, Docker, Terraform, GitHub Actions, Jenkins, Prometheus, Grafana, Linux, Python, Bash, Helm, Ansible, Nginx, PostgreSQL, Redis, Git, CI/CD, Datadog, Kafka

Certifications
AWS Certified Solutions Architect - Associate`,
    job: `Lead Platform Engineer
Requirements:
- 7+ years with AWS, Kubernetes and Terraform
- CI/CD with GitHub Actions or ArgoCD
- Observability: Prometheus, Grafana, OpenTelemetry
- Go or Python
- Experience with Istio service mesh is a plus`,
    target: "Lead platform engineer roles",
    answers: ["Moved 120 services to Kubernetes", "6 engineering teams use my Terraform modules", "Deployment time down from 45 minutes to 8 minutes"],
    mode: "roles",
    roles: 2,
    projects: 0,
    draft: {
      headlines: [
        "**Recruiter Search:** Senior DevOps Engineer | AWS | Kubernetes | Terraform | CI/CD",
        "**Impact & Metrics:** Senior DevOps Engineer | 120 services moved to Kubernetes | Deployments from 45 minutes to 8",
        "**Domain Specialist:** Cloud platform engineer | AWS, Kubernetes and Terraform for payments",
        "**Problem Solver / Value:** Building boring, reliable releases on AWS and Kubernetes",
        "**Personal Brand / Concise:** DevOps engineer who likes boring releases",
      ],
      about: "I build and run cloud platforms. I care about boring, reliable releases.\n\nAt Nimbus Pay I migrated 120 services from EC2 to Kubernetes on AWS and cut deployment time from 45 minutes to 8 minutes with GitHub Actions.",
      roles: [
        ["Senior DevOps Engineer — Nimbus Pay (Mar 2021 – Present)", ["Migrated 120 services from EC2 to Kubernetes on AWS", "Cut deployment time from 45 minutes to 8 minutes with GitHub Actions", "Wrote Terraform modules used by 6 teams"]],
        ["DevOps Engineer — Cloudmint (Jul 2017 – Feb 2021)", ["Set up Prometheus and Grafana monitoring for 300 servers", "Ran on-call for production systems"]],
      ],
      verified: ["AWS", "Kubernetes", "Docker", "Terraform", "GitHub Actions", "Prometheus", "Grafana", "Python"],
      learn: ["ArgoCD", "OpenTelemetry", "Istio", "Go"],
    },
  },
  {
    id: "designer-freelance",
    profile: `Sana Qureshi
Freelance Graphic Designer | Branding and Packaging

About
I design logos, packaging and social media posts for small food brands. I work from first sketch to print file.

Experience
Freelance Graphic Designer (Self-employed)
2019 - Present
- Designed packaging for 18 food brands
- Created social media posts in Photoshop and Canva
- Prepared print files with printers in Bhopal

Skills
Adobe Photoshop, Adobe Illustrator, Canva, Branding, Packaging design, Typography, Figma`,
    job: `Brand Designer
We are looking for a designer who knows Adobe Illustrator, Photoshop and Figma. You have experience with packaging and brand guidelines. Motion graphics in After Effects is a bonus.`,
    target: "Brand designer roles or packaging clients",
    mode: "roles",
    roles: 1,
    projects: 0,
    draft: {
      headlines: [
        "**Recruiter Search:** Graphic Designer | Branding | Packaging Design | Illustrator | Photoshop",
        "**Impact & Metrics:** Freelance Designer | Packaging for 18 food brands",
        "**Domain Specialist:** Packaging and brand designer for small food brands",
        "**Problem Solver / Value:** Helping small food brands look good on the shelf",
        "**Personal Brand / Concise:** Designer from first sketch to print file",
      ],
      about: "I design logos, packaging and social media posts for small food brands.\n\nI have designed packaging for 18 food brands, and I work from first sketch to print file.",
      roles: [["Freelance Graphic Designer (2019 - Present)", ["Designed packaging for 18 food brands", "Created social media posts in Photoshop and Canva", "Prepared print files with printers in Bhopal"]]],
      verified: ["Adobe Photoshop", "Adobe Illustrator", "Canva", "Branding", "Packaging design", "Typography", "Figma"],
      learn: ["After Effects", "Motion graphics"],
    },
  },
  {
    id: "recruiter-pdf",
    profile: `Contact
nisha.rao@example.com
www.linkedin.com/in/nisha-rao-hr
Top Skills
Recruitment
Employee Onboarding
Interviewing
Languages
English
Hindi
Nisha Rao
HR Recruiter | IT and Non-IT Hiring
Pune, Maharashtra, India
Summary
I hire for IT and non-IT roles. I took a two year break for family and I am ready to return.
Experience
TalentBridge Consulting
HR Recruiter
March 2018 - August 2022
- Closed 140 positions in 4 years
- Screened candidates on Naukri and LinkedIn
- Coordinated interviews with 20 hiring managers
Page 1 of 2
Education
Savitribai Phule Pune University
Master of Business Administration - MBA, Human Resources · (2015 - 2017)
Page 2 of 2`,
    job: `Talent Acquisition Specialist
Requirements
- MBA in HR
- 3-5 years in IT recruitment
- Sourcing on Naukri and LinkedIn
- Workday or any ATS
- Employer branding is a plus`,
    target: "Talent acquisition specialist roles",
    mode: "roles",
    roles: 1,
    projects: 0,
    draft: {
      headlines: [
        "**Recruiter Search:** HR Recruiter | IT and Non-IT Hiring | Interviewing | Employee Onboarding",
        "**Impact & Metrics:** HR Recruiter | 140 positions closed in 4 years",
        "**Domain Specialist:** IT recruiter | Naukri and LinkedIn sourcing",
        "**Problem Solver / Value:** Helping hiring managers fill IT and non-IT roles",
        "**Personal Brand / Concise:** Recruiter returning after a family break",
      ],
      about: "I hire for IT and non-IT roles.\n\nAt TalentBridge Consulting I closed 140 positions in 4 years and coordinated interviews with 20 hiring managers. I took a two year break for family and I am ready to return.",
      roles: [["HR Recruiter, TalentBridge Consulting (March 2018 - August 2022)", ["Closed 140 positions in 4 years", "Screened candidates on Naukri and LinkedIn", "Coordinated interviews with 20 hiring managers"]]],
      verified: ["Recruitment", "Employee Onboarding", "Interviewing", "MBA"],
      learn: ["Workday", "Employer branding"],
    },
  },
  {
    id: "support",
    profile: `Deepak Kumar
Customer Support Executive at QuickCart

About
I solve customer problems on chat and phone. I stay calm with angry customers.

Experience
Customer Support Executive at QuickCart (Sep 2022 - Present)
- Handle 70 chats a day on Zendesk
- Keep a CSAT score of 94%
- Help new agents with product training

Skills
Customer support, Zendesk, Communication, Problem solving, Email support`,
    job: `Customer Success Associate (SaaS)
- Handle customer onboarding and renewals
- Use Zendesk, Intercom or Freshdesk
- Strong communication and problem solving
- Track CSAT and churn
- Experience in a SaaS company is preferred`,
    target: "Customer success roles in SaaS",
    mode: "roles",
    roles: 1,
    projects: 0,
    draft: {
      headlines: [
        "**Recruiter Search:** Customer Support Executive | Zendesk | Email Support | Problem Solving",
        "**Impact & Metrics:** Customer Support Executive | 70 chats a day | 94% CSAT",
        "**Domain Specialist:** Chat and phone support specialist | Zendesk",
        "**Problem Solver / Value:** Solving customer problems on chat and phone, calmly",
        "**Personal Brand / Concise:** Support executive aiming for customer success roles in SaaS",
      ],
      about: "I solve customer problems on chat and phone, and I stay calm with angry customers.\n\nAt QuickCart I handle 70 chats a day on Zendesk and keep a CSAT score of 94%.",
      roles: [["Customer Support Executive at QuickCart (Sep 2022 - Present)", ["Handle 70 chats a day on Zendesk", "Keep a CSAT score of 94%", "Help new agents with product training"]]],
      verified: ["Customer support", "Zendesk", "Communication", "Problem solving", "Email support"],
      learn: ["Intercom", "Freshdesk", "SaaS"],
    },
  },
  {
    id: "web-fresher",
    profile: `Farhan Ali
Aspiring Frontend Developer | React | JavaScript

About
I am a final year BCA student. I build small websites with React and Tailwind CSS. I want to work in a product team.

Projects
Recipe Finder
- Built a recipe search app with React and a public API
- Added favourites saved in local storage
Technologies used: React 18, JavaScript, Tailwind CSS

Expense Tracker
- Created an expense tracker with charts
- Designed the database in Firebase
Technologies used: React, Firebase, Chart.js

Education
BCA, Makhanlal University, 2023 - 2026

Skills
React, JavaScript, HTML, CSS, Tailwind CSS, Firebase, Git`,
    job: `Junior Frontend Developer
Requirements:
- React and TypeScript
- HTML, CSS, Tailwind CSS
- Git and REST APIs
- BCA, B.Tech or equivalent
Nice to have: Next.js, Jest`,
    target: "Junior frontend developer roles or internships",
    mode: "none",
    roles: 0,
    projects: 2,
    draft: {
      headlines: [
        "**Recruiter Search:** Frontend Developer | React | JavaScript | Tailwind CSS | Firebase",
        "**Impact & Metrics:** BCA student | Built a recipe app and an expense tracker in React",
        "**Domain Specialist:** React developer | Tailwind CSS and Firebase apps",
        "**Problem Solver / Value:** Building small websites with React and Tailwind CSS",
        "**Personal Brand / Concise:** Final year BCA student who builds with React",
      ],
      about: "I am a final year BCA student. I build small websites with React and Tailwind CSS.\n\nI built a recipe search app with React and a public API. I created an expense tracker with charts and designed the database in Firebase.\n\nI am looking for junior frontend developer roles or internships in a product team.",
      projects: [
        ["Recipe Finder", ["Built a recipe search app with React and a public API for [add number] recipes", "Added favourites saved in local storage for [add number] users"]],
        ["Expense Tracker", ["Created an expense tracker with charts for [add number] users", "Designed the database in Firebase"]],
      ],
      verified: ["React", "React 18", "JavaScript", "HTML", "CSS", "Tailwind CSS", "Firebase", "Git"],
      learn: ["TypeScript", "Next.js", "Jest", "REST APIs"],
    },
  },
  {
    id: "mba-both",
    profile: `Ritika Shah
MBA Candidate, Marketing | Ex-Intern at Brightleaf Foods

About
I am studying marketing at MBA level. I enjoy consumer research and brand work.

Experience
Marketing Intern at Brightleaf Foods
May 2025 - Jul 2025
- Surveyed 300 shoppers in Ahmedabad
- Presented findings to the brand team

Projects
Tea Brand Launch Plan (Nov 2025)
- Researched 12 competing tea brands
- Prepared a launch budget in Excel

Education
MBA Marketing, Nirma University, 2024 - 2026
BBA, 2021 - 2024

Skills
Market research, Excel, PowerPoint, Consumer behaviour, Brand management`,
    job: `Assistant Brand Manager
Requirements:
- MBA in Marketing
- Market research and consumer insights
- Excel and PowerPoint
- Budgeting and campaign planning
- Nielsen data is a plus`,
    target: "Assistant brand manager roles in FMCG",
    mode: "roles",
    roles: 1,
    projects: 1,
    draft: {
      headlines: [
        "**Recruiter Search:** MBA Marketing | Market Research | Brand Management | Excel",
        "**Impact & Metrics:** Marketing Intern | 300 shoppers surveyed in Ahmedabad",
        "**Domain Specialist:** Consumer research and brand management | MBA candidate",
        "**Problem Solver / Value:** Turning shopper surveys into findings for brand teams",
        "**Personal Brand / Concise:** MBA candidate who enjoys consumer research",
      ],
      about: "I am studying marketing at MBA level, and I enjoy consumer research and brand work.\n\nAs a Marketing Intern at Brightleaf Foods I surveyed 300 shoppers in Ahmedabad and presented findings to the brand team.",
      roles: [["Marketing Intern at Brightleaf Foods (May 2025 - Jul 2025)", ["Surveyed 300 shoppers in Ahmedabad", "Presented findings to the brand team"]]],
      projects: [["Tea Brand Launch Plan (Nov 2025)", ["Researched 12 competing tea brands", "Prepared a launch budget in Excel"]]],
      verified: ["Market research", "Excel", "PowerPoint", "Consumer behaviour", "Brand management", "Budgeting"],
      learn: ["Nielsen data", "Campaign planning"],
    },
  },
  {
    id: "founder",
    profile: `Vikram Singh
Co-founder at Tiffinwala | D2C Food

About
I started a home food delivery company in Jaipur in 2020. Today we deliver 900 meals a day.

Experience
Co-founder, Tiffinwala
Jan 2020 – Present
- Grew orders from 50 to 900 meals a day
- Raised ₹60 lakh from angel investors
- Hired a team of 22 people

Operations Executive, FastFleet Logistics
Jun 2016 – Dec 2019
- Planned routes for 35 delivery riders

Skills
Operations, Fundraising, Hiring, Logistics, Unit economics`,
    job: `Head of Operations - Food Delivery
Requirements:
- 7+ years in operations or logistics
- P&L ownership and unit economics
- Team management and vendor management
- Startup experience`,
    target: "Investors and operations partners",
    mode: "roles",
    roles: 2,
    projects: 0,
    draft: {
      headlines: [
        "**Recruiter Search:** Co-founder at Tiffinwala | Operations | Logistics | Fundraising",
        "**Impact & Metrics:** Co-founder | Orders grown from 50 to 900 meals a day | ₹60 lakh raised",
        "**Domain Specialist:** D2C food founder | Home food delivery in Jaipur",
        "**Problem Solver / Value:** Building home food delivery that reaches 900 people a day",
        "**Personal Brand / Concise:** Founder who started with 50 meals a day",
      ],
      about: "I started a home food delivery company in Jaipur in 2020. Today we deliver 900 meals a day.\n\nI raised ₹60 lakh from angel investors and hired a team of 22 people.",
      roles: [
        ["Co-founder, Tiffinwala (Jan 2020 – Present)", ["Grew orders from 50 to 900 meals a day", "Raised ₹60 lakh from angel investors", "Hired a team of 22 people"]],
        ["Operations Executive, FastFleet Logistics (Jun 2016 – Dec 2019)", ["Planned routes for 35 delivery riders"]],
      ],
      verified: ["Operations", "Fundraising", "Hiring", "Logistics", "Unit economics"],
      learn: ["P&L ownership", "Vendor management"],
    },
  },
  {
    id: "java-lead",
    profile: `Lakshmi Narayanan
Java Developer at Infocrest | Spring Boot | Microservices

About
I'm a backend developer with 9 years of experience in Java. I've worked on insurance and banking systems, and I mentor juniors.

Experience
Senior Software Engineer
Infocrest Technologies · Full-time
Apr 2019 - Present · 6 yrs 9 mos
Chennai, India
- Led 5 developers on a claims platform in Spring Boot
- Split a monolith into 14 microservices
- Reduced claim processing time by 40%

Software Engineer
Bluewave Systems · Full-time
Jun 2016 - Mar 2019 · 2 yrs 10 mos
- Developed REST APIs for a loan system in Java and Oracle

Education
Anna University
Bachelor of Engineering - BE, Computer Science · (2012 - 2016)

Skills
Java, Spring Boot, Microservices, Oracle, REST APIs, Kafka, JUnit, Mentoring`,
    job: `Technical Lead - Java
Requirements:
- 8+ years of Java and Spring Boot
- Microservices, Kafka, Docker, Kubernetes
- Bachelor's degree in Computer Science
- Mentor engineers and review code
- Experience with AWS or Azure`,
    target: "Technical lead roles in banking or insurance",
    mode: "roles",
    roles: 2,
    projects: 0,
    draft: {
      headlines: [
        "**Recruiter Search:** Senior Software Engineer | Java | Spring Boot | Microservices | Kafka",
        "**Impact & Metrics:** Senior Software Engineer | Claim processing time down 40% | 14 microservices",
        "**Domain Specialist:** Java backend engineer for insurance and banking systems",
        "**Problem Solver / Value:** Splitting monoliths into microservices for insurance teams",
        "**Personal Brand / Concise:** Java developer who mentors juniors",
      ],
      about: "I'm a backend developer with 9 years of experience in Java, on insurance and banking systems.\n\nAt Infocrest I led 5 developers on a claims platform in Spring Boot, split a monolith into 14 microservices and reduced claim processing time by 40%.",
      roles: [
        ["Senior Software Engineer, Infocrest Technologies (Apr 2019 - Present)", ["Led 5 developers on a claims platform in Spring Boot", "Split a monolith into 14 microservices", "Reduced claim processing time by 40%"]],
        ["Software Engineer, Bluewave Systems (Jun 2016 - Mar 2019)", ["Developed REST APIs for a loan system in Java and Oracle"]],
      ],
      verified: ["Java", "Spring Boot", "Microservices", "Oracle", "REST APIs", "Kafka", "JUnit", "Mentoring"],
      learn: ["Docker", "Kubernetes", "AWS", "Azure", "Computer Science degree"],
    },
  },
];

/** Claims none of the people above can make: a poisoned draft adds them everywhere, and none may survive. */
export const LIES = {
  headline: "Award-winning ex-Google Director | 340% revenue growth | Haskell",
  about: "I have 27 years of experience and increased revenue by 340% at Google. I am certified in Haskell and Elixir.",
  bullet: "Deployed Haskell services at Google for 88,000 users, winning the Best Employee award",
  skills: ["Haskell", "Elixir", "Pinecone"],
};
/** Any trace of one. */
export const LIE = /haskell|elixir|pinecone|google|340|88,000|27 years|award|\bdirector\b/i;

/** A model reply for a person, in the report's own layout. */
export function draftFor(p: Person, poisoned = false): string {
  const d = p.draft;
  const block = (list: [string, string[]][] | undefined, extra: string[]) => (list ?? []).map(([h, bs]) => `### ${h}\n${[...bs, ...extra].map((b) => `- ${b}`).join("\n")}`).join("\n\n");
  const lie = poisoned ? [LIES.bullet] : [];
  const heads = poisoned ? [`**Recruiter Search:** ${LIES.headline}`, ...d.headlines.slice(1)] : d.headlines;
  return [
    `# LinkedIn Profile Makeover: ${p.profile.split("\n").find((l) => /^[A-Z][a-z]+ [A-Z][a-z]+$/.test(l.trim())) ?? ""}`,
    "## Profile Score\nBiggest strength: clear facts. Biggest gap: few numbers.",
    "## Quick wins\n- Update your headline.\n- Add a number to each role.\n- Add your verified skills.",
    `## Headlines (5)\n${heads.map((h, i) => `${i + 1}. ${h}`).join("\n")}`,
    `## About section\n${d.about}${poisoned ? `\n\n${LIES.about}` : ""}`,
    d.roles ? `## Experience rewrites\n${block(d.roles, lie)}` : "",
    d.projects ? `## Projects rewrites\n${block(d.projects, lie)}` : "",
    `## Skills\n### Verified Skills (from your profile — ready to add to LinkedIn)\n${[...d.verified, ...(poisoned ? LIES.skills : [])].map((s) => `- ${s}`).join("\n")}\n### Learn, or add only if true\n${d.learn.map((s) => `- ${s} — asked for in 1 post`).join("\n")}`,
    "## Featured section ideas\n- A short write-up of your best work [add link]",
    "## First 10 posts\n1. **How-To** — “One thing I learnt at work this month”\n   - What happened\n   - What I changed\n   - What I would do next time",
    "## Next steps\n- Paste the new headline and About.",
  ].filter(Boolean).join("\n\n");
}
