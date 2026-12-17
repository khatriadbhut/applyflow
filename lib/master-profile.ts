import type { Profile } from "./types";
// Server-only bootstrap profile. This is sample data; replace it with your own background.
// Project catalogue: data/project-catalog.json.
export const masterProfile: Profile = {
  "name": "Example Candidate",
  "email": "candidate@example.com",
  "phone": "+1 555 0100",
  "location": "Example City",
  "headline": "Software engineering student",
  "summary": "Sample profile. Replace it with your own background from the intake screen.",
  "github": "https://github.com/example",
  "linkedin": "https://www.linkedin.com/in/example",
  "website": "https://example.com",
  "education": "B.Tech, Computer Science — Example University | 2023–2027 | CGPA: 8.0/10",
  "skills": [
    "Python",
    "TypeScript",
    "JavaScript",
    "SQL",
    "React",
    "Node.js",
    "PostgreSQL",
    "Docker",
    "AWS",
    "Git"
  ],
  "experience": [
    {
      "name": "Example Company — Software Engineer Intern",
      "period": "Jun 2026 – Aug 2026",
      "url": "",
      "bullets": [
        "Built a REST API in Node.js and PostgreSQL for an internal reporting tool.",
        "Added integration tests that run on every pull request."
      ]
    }
  ],
  "projects": [
    {
      "name": "Data Pipeline",
      "period": "2026",
      "url": "https://github.com/example/data-pipeline",
      "bullets": [
        "Built a Python and SQL pipeline that loads public data into a reporting database."
      ]
    },
    {
      "name": "Web App",
      "period": "2026",
      "url": "https://github.com/example/web-app",
      "bullets": [
        "Built a React and Node.js app for planning events, with login and a calendar view."
      ]
    },
    {
      "name": "Chat Assistant",
      "period": "2025",
      "url": "",
      "bullets": [
        "Built a small assistant that answers questions over a document collection using retrieval and an LLM."
      ]
    }
  ],
  "achievements": [
    "Finalist, Example University hackathon (2025): built a campus lost-and-found app in 24 hours."
  ],
  "leadership": [
    "Lead, Example University coding club: ran weekly workshops for 40+ students."
  ],
  "source": "Sample profile (replace with your own)"
};
