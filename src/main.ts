import photoUrl from "../photo.png?url";
import resumeUrl from "../Saurab_Poudel_Resume.pdf?url";
import { ParticleEngine } from "./particle-engine";
import { portfolioContent, type PortfolioPage } from "./content";
import "./style.css";

function requireElement<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`Required page element not found: ${selector}`);
  return element;
}

function createElement<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = "",
  text = "",
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}

const portfolio = requireElement<HTMLDivElement>("#portfolio");
const canvas = requireElement<HTMLCanvasElement>("#portrait");
const homeProjectLayer = requireElement<HTMLDivElement>("#home-project-layer");
const identity = requireElement<HTMLElement>("#identity");
const eyebrow = requireElement<HTMLElement>("#eyebrow");
const name = requireElement<HTMLElement>("#name");
const intro = requireElement<HTMLElement>("#intro");
const modeSwitch = requireElement<HTMLDivElement>("#mode-switch");
const visualContent = requireElement<HTMLElement>("#visual-content");
const pageNavigation = requireElement<HTMLElement>("#page-navigation");
const plainContent = requireElement<HTMLElement>("#plain-content");
const renderError = requireElement<HTMLElement>("#render-error");
const devControls = requireElement<HTMLElement>("#dev-controls");
const pageKeys: PortfolioPage[] = ["home", "work", "projects", "skills", "contact"];

document.title = portfolioContent.title;
modeSwitch.setAttribute("aria-label", portfolioContent.controls.modeGroup);
pageNavigation.setAttribute("aria-label", portfolioContent.controls.navigation);
plainContent.setAttribute("aria-label", portfolioContent.controls.plainPortfolio);
eyebrow.textContent = portfolioContent.eyebrow;
name.textContent = portfolioContent.name;
intro.textContent = portfolioContent.intro;

let currentPage: PortfolioPage = "home";
let activeProject = 0;
let projectTimer = 0;
let visualUnavailable = false;
let engineReady = false;
let engine: ParticleEngine | undefined;

function createModeButton(mode: "visual" | "plainText", label: string): HTMLButtonElement {
  const button = createElement("button", "mode-button", label);
  button.type = "button";
  button.dataset.mode = mode;
  button.setAttribute("aria-pressed", String(mode === "visual"));
  modeSwitch.append(button);
  return button;
}

const visualModeButton = createModeButton("visual", portfolioContent.controls.visual);
const plainModeButton = createModeButton("plainText", portfolioContent.controls.plainText);

function updateNavigation(): void {
  pageNavigation.replaceChildren();
  for (const page of pageKeys) {
    const link = createElement("a", "navigation-link", portfolioContent.pageNames[page]);
    link.href = `#${page}`;
    link.dataset.page = page;
    if (page === currentPage) link.setAttribute("aria-current", "page");
    pageNavigation.append(link);
  }
}

function appendProjectTechnologies(container: HTMLElement, projectIndex: number): void {
  const technologies = createElement("span", "project-technologies");
  for (const technology of portfolioContent.projects[projectIndex].technologies) {
    technologies.append(createElement("span", "technology", technology));
  }
  container.append(technologies);
}

function createProjectLink(projectIndex: number, className: string): HTMLAnchorElement {
  const project = portfolioContent.projects[projectIndex];
  const link = createElement("a", className, project.name);
  link.href = project.url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  return link;
}

function createResumeLink(className: string): HTMLAnchorElement {
  const link = createElement("a", className, portfolioContent.resume.downloadLabel);
  link.href = resumeUrl;
  link.download = portfolioContent.resume.fileName;
  return link;
}

function createVisualPage(page: PortfolioPage): HTMLElement {
  const section = createElement("section", `visual-page page-${page}`);
  section.id = `visual-${page}`;
  section.setAttribute("aria-labelledby", `${page}-heading`);
  const heading = createElement("h2", "page-heading", portfolioContent.pageTitles[page]);
  heading.id = `${page}-heading`;
  section.append(heading);

  if (page === "home") {
    heading.classList.add("visually-hidden");
  } else if (page === "work") {
    const workList = createElement("div", "work-list page-copy");
    for (const experience of portfolioContent.work) {
      const details = createElement("article", "work-item");
      details.append(createElement("h3", "work-role", experience.role));
      details.append(createElement("p", "work-organization", experience.organization));
      if (experience.period) {
        details.append(createElement("p", "work-period", experience.period));
      }
      workList.append(details);
    }
    section.append(workList);
  } else if (page === "projects") {
    const list = createElement("div", "project-list page-copy");
    portfolioContent.projects.forEach((_, index) => {
      const item = createElement("div", "project-item");
      item.dataset.projectIndex = String(index);
      item.dataset.selected = String(index === activeProject);
      item.append(createProjectLink(index, "project-name"));
      appendProjectTechnologies(item, index);
      list.append(item);
    });
    section.append(list);
  } else if (page === "skills") {
    const groups = createElement("div", "skill-groups page-copy");
    for (const group of portfolioContent.skills) {
      const skillGroup = createElement("section", "skill-group");
      skillGroup.append(createElement("h3", "skill-level", group.level));
      const list = createElement("ul", "skill-list");
      for (const word of group.words) list.append(createElement("li", "skill-word", word));
      skillGroup.append(list);
      groups.append(skillGroup);
    }
    section.append(groups);
  } else {
    const details = createElement("div", "contact-copy page-copy");
    const links = createElement("div", "contact-links");
    for (const contact of portfolioContent.contact) {
      const link = createElement("a", "contact-link", contact.display);
      link.href = contact.url;
      if (contact.newTab) {
        link.target = "_blank";
        link.rel = "noopener noreferrer";
      }
      link.setAttribute("aria-label", contact.label);
      links.append(link);
    }
    const resumeSection = createElement("section", "resume-section");
    resumeSection.append(createElement("h3", "resume-heading", portfolioContent.resume.heading));
    resumeSection.append(createResumeLink("contact-link"));
    details.append(links, resumeSection);
    section.append(details);
  }
  return section;
}

function renderHomeLabels(): void {
  homeProjectLayer.replaceChildren();
  portfolioContent.projects.forEach((project, index) => {
    const link = createProjectLink(index, "home-label");
    link.dataset.cluster = String(index);
    link.setAttribute("aria-label", `${portfolioContent.homeLabel}: ${project.name}`);
    homeProjectLayer.append(link);
  });
}

function renderVisualPage(): void {
  visualContent.replaceChildren(createVisualPage(currentPage));
  homeProjectLayer.hidden =
    currentPage !== "home" || portfolio.classList.contains("plain-mode");
  updateNavigation();
  positionPageContent();
}

function positionPageContent(): void {
  const page = visualContent.querySelector<HTMLElement>(".visual-page");
  const heading = page?.querySelector<HTMLElement>(".page-heading");
  const copy = page?.querySelector<HTMLElement>(".page-copy");
  if (!heading || !copy) return;

  if (window.matchMedia("(max-width: 700px)").matches) {
    heading.style.removeProperty("top");
    copy.style.removeProperty("top");
    return;
  }

  const top = Math.max(window.innerHeight * 0.5, identity.getBoundingClientRect().bottom + 24);
  heading.style.top = `${top}px`;
  copy.style.top = `${top + heading.getBoundingClientRect().height + 12}px`;
}

function appendPlainWork(parent: HTMLElement): void {
  const section = createElement("section", "plain-section");
  section.append(createElement("h2", "", portfolioContent.pageNames.work));
  const list = createElement("ul", "plain-list");
  for (const experience of portfolioContent.work) {
    const item = createElement("li");
    item.append(createElement("strong", "", experience.role));
    item.append(createElement("span", "", ` — ${experience.organization}`));
    if (experience.period) {
      item.append(createElement("span", "", ` (${experience.period})`));
    }
    list.append(item);
  }
  section.append(list);
  parent.append(section);
}

function appendPlainProjects(parent: HTMLElement): void {
  const section = createElement("section", "plain-section");
  section.append(createElement("h2", "", portfolioContent.pageNames.projects));
  const list = createElement("ol", "plain-list");
  portfolioContent.projects.forEach((project, index) => {
    const item = createElement("li");
    item.append(createProjectLink(index, ""));
    item.append(createElement("span", "", ` — ${project.technologies.join(", ")}`));
    list.append(item);
  });
  section.append(list);
  parent.append(section);
}

function appendPlainSkills(parent: HTMLElement): void {
  const section = createElement("section", "plain-section");
  section.append(createElement("h2", "", portfolioContent.pageNames.skills));
  for (const group of portfolioContent.skills) {
    const paragraph = createElement("p");
    paragraph.append(createElement("strong", "", `${group.level}: `));
    paragraph.append(document.createTextNode(group.words.join(", ")));
    section.append(paragraph);
  }
  parent.append(section);
}

function buildPlainPortfolio(): void {
  const article = createElement("article", "plain-article");
  article.append(createElement("p", "eyebrow", portfolioContent.eyebrow));
  article.append(createElement("h1", "", portfolioContent.name));
  article.append(createElement("p", "plain-intro", portfolioContent.intro));
  appendPlainWork(article);
  appendPlainProjects(article);
  appendPlainSkills(article);

  const contact = createElement("section", "plain-section");
  contact.append(createElement("h2", "", portfolioContent.pageNames.contact));
  for (const item of portfolioContent.contact) {
    const link = createElement("a", "plain-contact-link", item.display);
    link.href = item.url;
    if (item.newTab) {
      link.target = "_blank";
      link.rel = "noopener noreferrer";
    }
    link.setAttribute("aria-label", item.label);
    contact.append(link, document.createTextNode(" "));
  }
  article.append(contact);
  const resumeSection = createElement("section", "plain-section");
  resumeSection.append(createElement("h2", "", portfolioContent.resume.heading));
  resumeSection.append(createResumeLink("plain-contact-link"));
  article.append(resumeSection);
  plainContent.replaceChildren(article);
}

function setMode(mode: "visual" | "plainText"): void {
  const plainMode = mode === "plainText";
  portfolio.classList.toggle("plain-mode", plainMode);
  identity.hidden = plainMode;
  visualContent.hidden = plainMode;
  pageNavigation.hidden = plainMode;
  plainContent.hidden = !plainMode;
  canvas.hidden = plainMode || visualUnavailable;
  homeProjectLayer.hidden = plainMode || currentPage !== "home";
  visualModeButton.setAttribute("aria-pressed", String(!plainMode));
  plainModeButton.setAttribute("aria-pressed", String(plainMode));
  visualModeButton.disabled = visualUnavailable;
  engine?.setActive(!plainMode);
  if (plainMode) {
    stopProjectCycle();
  } else {
    window.dispatchEvent(new Event("resize"));
    morphCurrentPage();
    startProjectCycle();
  }
}

function pageFromHash(): PortfolioPage {
  const requested = window.location.hash.slice(1);
  return pageKeys.find((page) => page === requested) ?? "home";
}

function stopProjectCycle(): void {
  window.clearInterval(projectTimer);
  projectTimer = 0;
}

function startProjectCycle(): void {
  stopProjectCycle();
  if (currentPage !== "projects" || portfolio.classList.contains("plain-mode")) return;
  projectTimer = window.setInterval(() => {
    activeProject = (activeProject + 1) % portfolioContent.projects.length;
    updateProjectSelection();
    morphCurrentPage();
  }, 3_200);
}

function updateProjectSelection(): void {
  const projectItems = visualContent.querySelectorAll<HTMLElement>("[data-project-index]");
  for (const item of projectItems) {
    item.dataset.selected = String(Number(item.dataset.projectIndex) === activeProject);
  }
}

function morphCurrentPage(): void {
  if (!engineReady || !engine || portfolio.classList.contains("plain-mode")) return;

  if (currentPage === "home") {
    engine.morphTo(engine.createHomeTargets(), 0.75, true);
  } else if (currentPage === "work") {
    engine.morphTo(getCachedShape("work", createWorkShape), 1.05);
  } else if (currentPage === "projects") {
    const project = portfolioContent.projects[activeProject];
    engine.morphTo(
      getCachedShape(`project-${activeProject}`, () => createTextShape(project.name)),
      1.45,
    );
  } else if (currentPage === "skills") {
    engine.morphTo(getCachedShape("skills", createSkillsShape), 1.4);
  } else {
    engine.morphTo(getCachedShape("contact", createEnvelopeShape), 1.2);
  }
}

function navigateTo(page: PortfolioPage): void {
  const changed = currentPage !== page;
  currentPage = page;
  renderVisualPage();
  if (window.matchMedia("(max-width: 700px)").matches) {
    const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "auto"
      : "smooth";
    if (page === "home") {
      window.scrollTo({ top: 0, behavior });
    } else {
      visualContent.scrollIntoView({ behavior, block: "end" });
    }
  }
  if (changed) morphCurrentPage();

  startProjectCycle();
}

function selectProject(index: number): void {
  if (!Number.isInteger(index) || index < 0 || index >= portfolioContent.projects.length) return;
  activeProject = index;
  updateProjectSelection();
  if (currentPage === "projects") morphCurrentPage();
}

function makeMask(
  width: number,
  height: number,
  draw: (context: CanvasRenderingContext2D) => void,
): HTMLCanvasElement {
  const mask = document.createElement("canvas");
  mask.width = width;
  mask.height = height;
  const context = mask.getContext("2d");
  if (!context) throw new Error("Could not create a particle target canvas.");
  context.fillStyle = "#102A43";
  context.strokeStyle = "#102A43";
  draw(context);
  return mask;
}

function sampleMask(
  mask: HTMLCanvasElement,
  count: number,
  worldWidth: number,
  worldHeight: number,
  scatter = 0,
  sampleStep = 2,
): Float32Array {
  const context = mask.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Could not read a particle target canvas.");
  const { data } = context.getImageData(0, 0, mask.width, mask.height);
  const step = sampleStep;
  let candidateCount = 0;
  for (let y = 0; y < mask.height; y += step) {
    for (let x = 0; x < mask.width; x += step) {
      if (data[(y * mask.width + x) * 4 + 3] > 24) candidateCount += 1;
    }
  }
  if (candidateCount === 0) throw new Error("A page shape did not contain any sampleable pixels.");

  const candidates = new Uint32Array(candidateCount);
  let candidateIndex = 0;
  for (let y = 0; y < mask.height; y += step) {
    for (let x = 0; x < mask.width; x += step) {
      if (data[(y * mask.width + x) * 4 + 3] > 24) {
        candidates[candidateIndex] = y * mask.width + x;
        candidateIndex += 1;
      }
    }
  }

  const positions = new Float32Array(count * 3);
  for (let index = 0; index < count; index += 1) {
    const pixelIndex = candidates[Math.floor(Math.random() * candidates.length)];
    const x = pixelIndex % mask.width;
    const y = Math.floor(pixelIndex / mask.width);
    const offset = index * 3;
    positions[offset] =
      ((x + 0.5) / mask.width - 0.5) * worldWidth + (Math.random() * 2 - 1) * scatter;
    positions[offset + 1] =
      (0.5 - (y + 0.5) / mask.height) * worldHeight + (Math.random() * 2 - 1) * scatter;
  }
  return positions;
}

const shapeCache = new Map<string, Float32Array>();

function getCachedShape(key: string, createShape: () => Float32Array): Float32Array {
  const cached = shapeCache.get(key);
  if (cached) return cached;
  const shape = createShape();
  shapeCache.set(key, shape);
  return shape;
}

function createTextShape(text: string): Float32Array {
  const width = 1_800;
  const height = 800;
  const mask = makeMask(width, height, (context) => {
    const fontSize = Math.min(124, Math.max(76, Math.floor(3_400 / text.length)));
    context.font = `700 ${fontSize}px "Bricolage Grotesque", sans-serif`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(text, width / 2, height / 2, width - 80);
  });
  return sampleMask(mask, engine?.maxParticles ?? 25_000, 1.4, 0.58);
}

function createWorkShape(): Float32Array {
  const width = 1_400;
  const height = 1_640;
  const mask = makeMask(width, height, (context) => {
    context.lineWidth = 26;
    context.beginPath();
    context.moveTo(width / 2, 150);
    context.bezierCurveTo(width / 2 - 150, 480, width / 2 + 150, 1_050, width / 2, 1_490);
    context.stroke();
    context.beginPath();
    context.arc(width / 2, 820, 86, 0, Math.PI * 2);
    context.fill();
  });
  return sampleMask(mask, engine?.maxParticles ?? 25_000, 1.02, 0.9, 0, 1);
}

function createSkillsShape(): Float32Array {
  const width = 1_200;
  const height = 1_200;
  const targets = new Float32Array((engine?.maxParticles ?? 25_000) * 3);
  const maxParticles = engine?.maxParticles ?? 25_000;
  const groupCount = portfolioContent.skills.length;
  const baseCount = Math.floor(maxParticles / groupCount);

  portfolioContent.skills.forEach((group, index) => {
    const count = baseCount + (index < maxParticles % groupCount ? 1 : 0);
    const lineGroups =
      group.words.length > 4
        ? [group.words.slice(0, 3), group.words.slice(3)]
        : [group.words];
    const rowYs = [[205], [440, 650], [995]][index] ?? [600];
    const fontSize = [130, 84, 116][index] ?? 72;
    const scatter = [0.002, 0.018, 0.055][index] ?? 0.02;
    const mask = makeMask(width, height, (context) => {
      context.font = `700 ${fontSize}px "Bricolage Grotesque", sans-serif`;
      context.textAlign = "center";
      context.textBaseline = "middle";
      lineGroups.forEach((words, lineIndex) => {
        context.fillText(words.join("   "), width / 2, rowYs[lineIndex] ?? rowYs[0], width - 50);
      });
    });
    const groupTargets = sampleMask(mask, count, 1.45, 1.45, scatter, 1);
    for (let particle = 0; particle < count; particle += 1) {
      const targetIndex = particle * groupCount + index;
      const sourceOffset = particle * 3;
      const targetOffset = targetIndex * 3;
      targets.set(groupTargets.subarray(sourceOffset, sourceOffset + 3), targetOffset);
    }
  });
  return targets;
}

function createEnvelopeShape(): Float32Array {
  const width = 1_600;
  const height = 1_050;
  const mask = makeMask(width, height, (context) => {
    const left = 150;
    const right = width - 150;
    const top = 155;
    const bottom = height - 155;
    context.lineWidth = 24;
    context.strokeRect(left, top, right - left, bottom - top);
    context.beginPath();
    context.moveTo(left, top);
    context.lineTo(width / 2, height / 2 + 70);
    context.lineTo(right, top);
    context.stroke();
    context.beginPath();
    context.moveTo(left, bottom);
    context.lineTo(width / 2, height / 2 - 5);
    context.lineTo(right, bottom);
    context.stroke();
  });
  return sampleMask(mask, engine?.maxParticles ?? 25_000, 1.2, 0.74);
}

function renderPageFromHash(): void {
  navigateTo(pageFromHash());
}

function configureDevelopmentControls(): void {
  if (!import.meta.env.DEV) return;
  devControls.hidden = false;
  devControls.setAttribute("aria-label", portfolioContent.controls.devPanel);
  const toggle = createElement("button", "dev-controls-toggle", portfolioContent.controls.devToggle);
  toggle.type = "button";
  toggle.setAttribute("aria-expanded", "false");
  const body = createElement("div", "dev-controls-body");
  body.hidden = true;
  body.append(createElement("h2", "dev-controls-title", portfolioContent.controls.devOnly));
  toggle.addEventListener("click", () => {
    body.hidden = !body.hidden;
    toggle.setAttribute("aria-expanded", String(!body.hidden));
  });
  devControls.append(toggle, body);

  const settings = [
    {
      key: "particleCount",
      label: portfolioContent.controls.particleCount,
      min: 2_000,
      max: 25_000,
      step: 500,
      value: window.matchMedia("(max-width: 700px)").matches ? 8_000 : 25_000,
    },
    {
      key: "particleSize",
      label: portfolioContent.controls.particleSize,
      min: 0.5,
      max: 2.5,
      step: 0.1,
      value: 1,
    },
    {
      key: "contrast",
      label: portfolioContent.controls.contrast,
      min: 0.4,
      max: 2.2,
      step: 0.1,
      value: 1,
    },
    {
      key: "springStrength",
      label: portfolioContent.controls.springStrength,
      min: 2,
      max: 12,
      step: 0.5,
      value: 7,
    },
  ] as const;

  for (const setting of settings) {
    const field = createElement("label", "dev-control");
    const title = createElement("span", "dev-control-label", setting.label);
    const input = createElement("input");
    input.type = "range";
    input.min = String(setting.min);
    input.max = String(setting.max);
    input.step = String(setting.step);
    input.value = String(setting.value);
    input.dataset.setting = setting.key;
    input.setAttribute("aria-label", setting.label);
    const output = createElement("output", "dev-control-value", String(setting.value));
    input.addEventListener("input", () => {
      const value = Number(input.value);
      output.value = String(value);
      output.textContent = String(value);
      if (!engine) return;
      if (setting.key === "particleCount") engine.setParticleCount(value);
      if (setting.key === "particleSize") engine.setParticleSize(value);
      if (setting.key === "contrast") engine.setContrast(value);
      if (setting.key === "springStrength") engine.setSpringStrength(value);
    });
    field.append(title, input, output);
    body.append(field);
  }
}

function createPlainStatus(): void {
  renderError.textContent = portfolioContent.controls.visualUnavailable;
  renderError.hidden = false;
  plainContent.prepend(renderError);
}

function initializeMode(): void {
  visualModeButton.addEventListener("click", () => setMode("visual"));
  plainModeButton.addEventListener("click", () => setMode("plainText"));
  setMode("visual");
}

function initializePageInteractions(): void {
  const handlePointerOver = (event: PointerEvent): void => {
    if (!(event.target instanceof Element)) return;
    const label = event.target.closest<HTMLElement>("[data-cluster]");
    if (label) engine?.highlightCluster(Number(label.dataset.cluster));

    const projectButton = event.target.closest<HTMLElement>("[data-project-index]");
    if (
      projectButton &&
      !(event.relatedTarget instanceof Node && projectButton.contains(event.relatedTarget))
    ) {
      stopProjectCycle();
      selectProject(Number(projectButton.dataset.projectIndex));
    }
  };
  const handlePointerOut = (event: PointerEvent): void => {
    if (!(event.target instanceof Element)) return;
    const label = event.target.closest<HTMLElement>("[data-cluster]");
    if (label) engine?.highlightCluster(-1);
    const projectButton = event.target.closest<HTMLElement>("[data-project-index]");
    if (
      projectButton &&
      !(event.relatedTarget instanceof Node && projectButton.contains(event.relatedTarget))
    ) {
      if (currentPage === "projects") startProjectCycle();
    }
  };
  visualContent.addEventListener("pointerover", handlePointerOver);
  visualContent.addEventListener("pointerout", handlePointerOut);
  homeProjectLayer.addEventListener("pointerover", handlePointerOver);
  homeProjectLayer.addEventListener("pointerout", handlePointerOut);
  visualContent.addEventListener("focusin", (event) => {
    if (!(event.target instanceof Element)) return;
    const label = event.target.closest<HTMLElement>("[data-cluster]");
    if (label) engine?.highlightCluster(Number(label.dataset.cluster));
    const projectButton = event.target.closest<HTMLElement>("[data-project-index]");
    if (projectButton) {
      stopProjectCycle();
      selectProject(Number(projectButton.dataset.projectIndex));
    }
  });
  visualContent.addEventListener("focusout", (event) => {
    if (!(event.target instanceof Element)) return;
    if (event.target.closest("[data-cluster]")) engine?.highlightCluster(-1);
    if (event.target.closest("[data-project-index]") && currentPage === "projects") {
      startProjectCycle();
    }
  });
  homeProjectLayer.addEventListener("focusin", (event) => {
    if (event.target instanceof Element) {
      const label = event.target.closest<HTMLElement>("[data-cluster]");
      if (label) engine?.highlightCluster(Number(label.dataset.cluster));
    }
  });
  homeProjectLayer.addEventListener("focusout", () => engine?.highlightCluster(-1));
  window.addEventListener("hashchange", renderPageFromHash);
}

function configureEngine(): void {
  engine = new ParticleEngine(canvas, {
    onFailure: () => {
      visualUnavailable = true;
      createPlainStatus();
      setMode("plainText");
    },
  });
  if (visualUnavailable) return;

  void engine.loadPortrait(photoUrl).then(async (loaded) => {
    if (!loaded || !engine) return;
    await document.fonts.ready;
    positionPageContent();
    engineReady = true;
    morphCurrentPage();
  });
}

function initialize(): void {
  buildPlainPortfolio();
  configureDevelopmentControls();
  renderHomeLabels();
  renderVisualPage();
  initializeMode();
  initializePageInteractions();
  if (!window.location.hash) window.history.replaceState(null, "", "#home");
  else navigateTo(pageFromHash());
  configureEngine();
}

let resizeTimer = 0;
window.addEventListener("resize", () => {
  window.clearTimeout(resizeTimer);
  resizeTimer = window.setTimeout(() => {
    positionPageContent();
    if (currentPage === "home") morphCurrentPage();
  }, 120);
});

initialize();
