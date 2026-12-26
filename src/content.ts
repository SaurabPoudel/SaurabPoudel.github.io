export type PortfolioPage = "home" | "work" | "projects" | "skills" | "contact";

export const portfolioContent = {
  title: "Saurab Poudel — Portfolio",
  name: "Saurab Poudel",
  eyebrow: "Electronics · Systems · AI",
  intro:
    "Final-year Electronics, Communication and Information Engineering student at Pulchowk Campus. I build backend systems in Go and Rust and am moving into AI engineering. My interests include systems engineering, AI, cloud, and telecommunications.",
  pageNames: {
    home: "Home",
    work: "Work",
    projects: "Projects",
    skills: "Skills",
    contact: "Contact",
  } satisfies Record<PortfolioPage, string>,
  pageTitles: {
    home: "Selected projects",
    work: "Work",
    projects: "Projects",
    skills: "Skills",
    contact: "Contact",
  } satisfies Record<PortfolioPage, string>,
  homeLabel: "Open GitHub repository",
  work: [
    {
      role: "Backend intern",
      organization: "Fuji Tech Nepal Private Limited",
      period: "Current · Joined December 1",
    },
    {
      role: "Frontend intern",
      organization: "YantraCore",
    },
  ],
  projects: [
    {
      name: "Distributed load balancer",
      url: "https://github.com/SaurabPoudel/load-balancer",
      technologies: ["Rust", "Tokio"],
    },
    {
      name: "Distributed LSM-tree key-value store",
      url: "https://github.com/SaurabPoudel/kv-store",
      technologies: ["Go"],
    },
    {
      name: "Smart parking microservice",
      url: "https://github.com/SaurabPoudel/smartparking",
      technologies: ["Go", "Kafka", "gRPC"],
    },
    {
      name: "Cloud-native AI coding harness",
      url: "https://github.com/SaurabPoudel/cloud-native-ai-coding-harness",
      technologies: ["TypeScript", "Docker"],
    },
  ],
  resume: {
    heading: "Resume",
    downloadLabel: "Download resume (PDF)",
    fileName: "Saurab_Poudel_Resume.pdf",
  },
  skills: [
    { level: "Expert", words: ["Go", "React"] },
    { level: "Proficient", words: ["Rust", "Python", "TypeScript", "C#", "AWS"] },
    { level: "Familiar", words: ["Verilog", "C", "C++"] },
  ],
  contact: [
    {
      label: "GitHub",
      url: "https://github.com/SaurabPoudel",
      display: "github.com/SaurabPoudel",
      newTab: true,
    },
    {
      label: "Email",
      url: "mailto:poudelsaurab20@gmail.com",
      display: "poudelsaurab20@gmail.com",
    },
    {
      label: "LinkedIn",
      url: "https://www.linkedin.com/in/saurab-poudel/",
      display: "linkedin.com/in/saurab-poudel",
      newTab: true,
    },
  ],
  controls: {
    modeGroup: "Portfolio display mode",
    visual: "Visual",
    plainText: "Plain text",
    navigation: "Portfolio pages",
    plainPortfolio: "Portfolio in plain text",
    visualUnavailable:
      "The visual portrait is unavailable. The complete portfolio is available in plain text.",
    devPanel: "Particle controls",
    devToggle: "Tune particles",
    particleCount: "Particle count",
    particleSize: "Particle size",
    contrast: "Portrait contrast",
    springStrength: "Spring strength",
    devOnly: "Development controls",
  },
};
