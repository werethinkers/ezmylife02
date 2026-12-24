/*
 * Invented job posts laid out the way a LinkedIn import delivers them: one long block with the headings and bullets run
 * together ("coding standards andComplete tasks"), a company introduction before the job, and equal-opportunity, security
 * and contact text after it. The companies are made up. `skills` is what a recruiter would say the post really asks for.
 */
export interface MessyPost {
  id: string;
  text: string;
  skills: string[];
}

export const MESSY_POSTS: MessyPost[] = [
  {
    id: "senior-full-stack",
    text: `Senior Software Engineer — Northwind Industrial
Pune, Maharashtra, India · Hybrid · Full time · Mid senior level

Hello Innovator! We help our people stay relevant and resilient in a constantly changing world. We look for people who search for creative ways to grow and learn, and who want to make a real impact. Does that sound like you? Then you would be a great addition to our vibrant team. We are looking for a Senior Software Engineer. You'll make a difference by: Designing and developing high-performance software with strong modular design and clear component boundaries.Building frontend applications using React, TypeScript and design systems.Developing backend services and REST APIs in Node.js.Analyzing system bottlenecks to optimize latency, throughput and resource utilization.Following secure coding standards andComplete assigned tasks with a quality-first mindset.Participating in code reviews, unit testing and integration testing.Troubleshooting complex distributed systems and preventing regressions. Your success is grounded in: Bachelor's degree in Computer Science or a related field.6+ years of experience in software development with React, TypeScript and Node.js.Hands-on experience with PostgreSQL, Docker, Kubernetes and Azure.Good knowledge of CI/CD, Git and test automation.Experience with observability platforms e.g. Splunk or Grafana.Strong problem solving and open communication skills. Create a better tomorrow with us! This role is based in Pune, where you will work with teams impacting entire cities, countries - and the shape of things to come. We are Northwind. A collection of over 312,000 minds building the future, one day at a time, in over 200 countries. We are dedicated to equality and welcome applications that reflect the diversity of the communities we work in. All employment decisions are based on qualifications, merit and business need. Bring your curiosity and imagination and help us shape tomorrow. Find out more about careers at: www.northwind.example.com/careers`,
    skills: ["React", "TypeScript", "Node.js", "REST APIs", "PostgreSQL", "Docker", "Kubernetes", "Azure", "CI/CD", "Git", "Test automation", "Splunk", "Grafana", "Code review", "Unit testing", "Integration testing", "Secure coding", "Design systems", "Distributed systems", "Computer Science degree", "Problem solving", "Communication"],
  },
  {
    id: "lead-platform-payments",
    text: `Lead Software Engineer — Harbor Payments
Bengaluru, Karnataka, India · On site · Full time · Associate

Our Purpose We power economies and empower people in 200+ countries and territories worldwide. Together with our customers, we are helping build a sustainable economy where everyone can prosper. Our technology and innovation, partnerships and networks combine to deliver a unique set of products and services that help people, businesses and governments realize their greatest potential. Title And Summary Lead Software Engineer Overview The Platform team builds internal developer platforms used by all engineers. We are driven by the belief that craftsmanship and operational excellence unlock opportunity. Role • Take ownership of large-scale distributed services in Java and Spring Boot • Lead rigorous code reviews and enforce architecture and secure coding patterns • Proactively identify scalability challenges and raise risks • Own incident resolution, root cause analysis and postmortem activities • Influence technical direction and mentor engineers across teams • Embed automated testing, load testing and monitoring in every service All About You • Strong experience with Java, Spring Boot, Microservices and Kafka • Infrastructure as Code (Terraform, CloudFormation) • Experience with AWS or Azure, Docker and Kubernetes • Knowledge of system design, data models and capacity planning • Observability platforms (e.g. Splunk, Datadog) • Comfortable with Agile and debugging production systems • Excellent communication and stakeholder management Corporate Security Responsibility All activities involving access to company assets, information and networks come with an inherent risk to the organization and, therefore, it is expected that every person working for, or on behalf of, Harbor is responsible for information security and must: Abide by security policies and practices; Ensure the confidentiality and integrity of the information being accessed; Report any suspected information security violation or breach; and Complete all periodic mandatory security trainings in accordance with guidelines. Harbor is an equal opportunity employer.`,
    skills: ["Java", "Spring Boot", "Microservices", "Kafka", "Terraform", "CloudFormation", "Infrastructure as code", "AWS", "Azure", "Docker", "Kubernetes", "System design", "Data modelling", "Capacity planning", "Splunk", "Datadog", "Agile", "Communication", "Stakeholder management", "Code review", "Secure coding", "Distributed systems", "Incident management", "Root cause analysis", "Load testing", "Test automation", "Mentoring", "Production", "Payments"],
  },
  {
    id: "erp-consultant",
    text: `D365 F&O Technical Consultant — Brightpath Consulting
Remote, India · Remote · Full time · Mid senior level

Who we are Since 1906, Brightpath has been a respected partner to mid-sized companies. Our reputation is built on innovative thinking, functional consulting and a customer-focused workplace. We turn data to insights and strengthen brand equity for clients. Job Description Provides functional and technical leadership on Microsoft Dynamics 365 Finance projects. Consults with internal and external customers to translate business needs into workflow diagrams and low-level design artifacts. Demonstrates deep knowledge of ERP. Demonstrates negotiating skills. Supports events as needed, including Wednesdays in the office. Expands market share through implementation of strategic goals. Basic Qualifications: 5+ years of experience with Dynamics 365 Finance and Operations. X++ and SQL Server. Power BI and Azure DevOps. Experience with functional testing and data migration. Ability to work with a sense of urgency and adapt to changing priorities. Preferred Qualifications: Microsoft certification in Dynamics 365. Knowledge of Waterfall and Agile delivery. Compensation: The salary range for this role depends on location, experience and other factors. Benefits include health insurance, paid time off, promotion and transfer opportunities. Brightpath is an Equal Opportunity Employer. We do not discriminate on the basis of race, color, religion, sex, age, national origin, handicap, sexual orientation, gender identity, genetic information, or status as a qualified disabled veteran, recently separated veteran or other protected veteran. If you need help with the application, contact us at jobs@brightpath.example.com.`,
    skills: ["Dynamics 365", "X++", "SQL Server", "Power BI", "Azure DevOps", "Functional testing", "Data migration", "Waterfall", "Agile", "ERP", "Leadership", "Negotiation"],
  },
  {
    id: "icu-nurse",
    text: `Staff Nurse ICU — Sunrise Care Hospitals
Chennai, Tamil Nadu, India · On site · Full time · Entry level

About Sunrise Sunrise Care Hospitals is one of the fastest growing healthcare networks in South India, founded in 1998, with 14 hospitals and over 6,000 employees. We believe in treating every patient like family and in giving our people room to grow. Key Responsibilities: Monitor vital signs and record patient charts accurately.Administer medication and IV fluids as prescribed.Assist doctors during emergency procedures.Maintain infection control standards in the ward.Coordinate shift handovers with the nursing team. Required Skills and Qualifications: B.Sc Nursing or GNM with valid state nursing council registration.2-4 years of experience in critical care or ICU.Knowledge of ventilator management, triage and patient monitoring.BLS and ACLS certification.Good communication in Tamil and English. What We Offer: Free accommodation, night shift allowance, health insurance, paid leave and annual bonus. Equal Opportunity Sunrise Care Hospitals is an equal opportunity employer and does not discriminate on the basis of religion, caste, gender, age or disability. To apply, write to careers@sunrisecare.example.in.`,
    skills: ["Communication", "B.Sc Nursing", "Critical care", "ICU", "Ventilator management", "Triage", "Patient monitoring", "BLS", "ACLS certification", "Tamil", "English", "GNM"],
  },
  {
    id: "d2c-marketing",
    text: `Digital Marketing Manager — Fernleaf Foods
Mumbai, India · Hybrid · Full time · Mid senior level

Fernleaf is a homegrown snacks brand loved by over 2 million families. Started from a small kitchen, today we ship across 40 cities. What you'll do • Plan and run paid campaigns on Google Ads and Meta Ads • Own the content calendar and email marketing • Work with designers on creatives • Track ROAS, CAC and conversion rates in Google Analytics • Manage a monthly budget of 20 lakh What you'll need • 5+ years in performance marketing for a D2C brand • Hands-on with HubSpot, SEO and marketing automation • Experience in influencer marketing • Strong analytical skills and copywriting • MBA in Marketing preferred Perks • Flexible hours • Snacks, obviously • Annual offsite Life at Fernleaf We work hard, laugh often and celebrate every win. Our values are honesty, craft and curiosity. Follow us on Instagram.`,
    skills: ["Performance marketing", "Google Analytics", "Email marketing", "SEM", "HubSpot", "Budgeting", "SEO", "ROAS", "CAC", "D2C brand", "Marketing automation", "Influencer marketing", "Analytical", "Copywriting", "MBA in Marketing"],
  },
  {
    id: "data-engineer",
    text: `Data Engineer — Quill Analytics
Hyderabad, Telangana, India · Remote · Contract · Associate

Job Title: Data EngineerExperience: 4-7 yearsLocation: Hyderabad / RemoteWe are hiring a data engineer to join our growing analytics practice and support global clients across retail and banking.Responsibilities:Design and maintain ETL pipelines in PySpark and Databricks.Build data models in Snowflake and dbt.Schedule jobs with Airflow.Work closely with analysts and business teams.Ensure data quality and data governance.Requirements:Strong SQL and Python skills.Experience with AWS services like S3, Glue and Redshift.Understanding of data warehousing and dimensional modelling.Exposure to Kafka is a plus.Excellent communication skills and ability to work independently.Interested candidates can share their CV with notice period, current CTC and expected CTC.`,
    skills: ["AWS", "Communication", "Airflow", "Data modelling", "Kafka", "Snowflake", "Databricks", "Redshift", "PySpark", "Banking", "Python", "SQL", "dbt", "ETL", "S3", "Glue", "Data warehousing", "Dimensional modelling"],
  },
  {
    id: "backend-with-lines",
    text: `Backend Developer — Tidepool Travel
Gurugram, Haryana, India · Hybrid · Full time · Mid senior level

About Tidepool
Tidepool is India's favourite travel app for small towns. Founded in 2014, we now serve 20 million travellers in 12 countries, and we are backed by leading investors. Our teams are small, curious and close to the customer.

What you will be doing
- Build and maintain booking and pricing services in Go and Python
- Design REST and gRPC APIs used by the mobile apps
- Improve the reliability of our payment and refund flows
- Write design documents and review code
- Be on call one week in six

What we're looking for
- 3+ years of backend development experience
- Strong knowledge of Go or Python
- Experience with PostgreSQL, Redis and Kafka
- Comfortable with AWS, Docker and Kubernetes
- Understanding of distributed systems and caching
- Clear written communication

Good to have
- Experience in travel or e-commerce
- Knowledge of Terraform and Prometheus

What's in it for you
- Travel credits every quarter
- Health insurance for you and your parents
- Five day work week and flexible hours
- Learning budget of ₹50,000 a year

Our hiring process
A short call, a take-home task, two technical rounds and a chat with the founders.

Tidepool Travel is an equal opportunity employer. We celebrate diversity and do not discriminate on the basis of race, religion, colour, national origin, gender, sexual orientation, age, marital status or disability status. Please let us know if you need any accommodation during the interview process and our recruiting team will be happy to help you out.`,
    skills: ["Code review", "AWS", "Distributed systems", "Communication", "Kafka", "PostgreSQL", "Kubernetes", "Prometheus", "E-commerce", "Terraform", "Payments", "Python", "Docker", "Go", "Redis", "gRPC", "APIs", "REST", "Backend development", "Caching", "Travel"],
  },
  {
    id: "accountant-numbered",
    text: `Senior Accountant — Meridian Textiles Pvt Ltd
Surat, Gujarat, India · On site · Full time · Associate

Meridian Textiles is a leading exporter of home furnishings with clients in Europe and the Middle East. Job Summary We are seeking a detail-oriented Senior Accountant to manage day-to-day accounting and statutory compliance. Roles & Responsibilities: 1. Maintain books of accounts in Tally Prime and SAP. 2. Prepare GST returns, TDS returns and e-way bills. 3. Handle bank reconciliation, accounts payable and accounts receivable. 4. Support statutory audit and internal audit. 5. Prepare monthly MIS reports and cash flow statements. Qualifications: B.Com or M.Com, CA Inter preferred. 4 to 6 years of experience in a manufacturing or export company. Advanced Excel skills including VLOOKUP and pivot tables. Sound knowledge of Income Tax and GST laws. Compensation and Benefits: Salary as per industry standards, provident fund, gratuity and Diwali bonus. Working days Monday to Saturday. Immediate joiners preferred. Contact HR at 0261-555-0100.`,
    skills: ["Bank reconciliation", "Accounts receivable", "Accounts payable", "Excel", "Compliance", "Accounting", "MIS reporting", "Cash flow", "Taxation", "Audit", "Tally", "GST", "TDS", "SAP", "CA Inter", "Manufacturing", "Export company", "VLOOKUP", "Pivot tables", "B.Com or M.Com"],
  },
];

/** A full-stack developer's profile, for scoring the posts above. */
export const DEVELOPER = `Rohan Desai
Software Developer at Cedar Labs | React | Node.js | TypeScript

About
I build web products end to end. I like clear code and quick feedback from users.

Experience
Software Developer at Cedar Labs (Jan 2020 - Present)
- Built a booking platform in React, TypeScript and Node.js for 40 hotels
- Designed REST APIs and PostgreSQL schemas used by 3 teams
- Set up Docker and GitHub Actions, cutting release time from 2 days to 3 hours
- Wrote unit tests and reviewed code for 4 developers

Education
B.Tech in Computer Science, 2015 - 2019

Skills
React, TypeScript, JavaScript, Node.js, PostgreSQL, Docker, Git, REST APIs, CI/CD, Azure, Agile`;
