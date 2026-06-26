const sourceText = document.querySelector("#sourceText");
const tokenEstimate = document.querySelector("#tokenEstimate");
const outputEstimate = document.querySelector("#outputEstimate");
const costEstimate = document.querySelector("#costEstimate");
const runCompare = document.querySelector("#runCompare");
const runFast = document.querySelector("#runFast");
const clearInput = document.querySelector("#clearInput");
const pasteCourseSelect = document.querySelector("#pasteCourseSelect");
const pasteCustomCourseWrap = document.querySelector("#pasteCustomCourseWrap");
const pasteCourseInput = document.querySelector("#pasteCourseInput");
const extractMessage = document.querySelector("#extractMessage");
const fastResults = document.querySelector("#fastResults");
const aiResults = document.querySelector("#aiResults");
const comparisonArea = document.querySelector("#comparisonArea");
const taskBoard = document.querySelector("#taskBoard");
const apiStatus = document.querySelector("#apiStatus");
const courseCount = document.querySelector("#courseCount");
const openCount = document.querySelector("#openCount");
const doneCount = document.querySelector("#doneCount");
const manualAddTask = document.querySelector("#manualAddTask");
const taskModal = document.querySelector("#taskModal");
const taskForm = document.querySelector("#taskForm");
const taskFormTitle = document.querySelector("#taskFormTitle");
const courseSelect = document.querySelector("#courseSelect");
const taskCourseInput = document.querySelector("#taskCourseInput");
const taskTitleInput = document.querySelector("#taskTitleInput");
const taskDateInput = document.querySelector("#taskDateInput");
const taskTimeInput = document.querySelector("#taskTimeInput");
const cancelTaskForm = document.querySelector("#cancelTaskForm");
const cancelTaskFormBottom = document.querySelector("#cancelTaskFormBottom");
const deleteCourseLabel = document.querySelector("#deleteCourseLabel");

const STORAGE_KEY = "academic-organizer-tasks";
const COURSE_LABELS_KEY = "academic-organizer-course-labels";
const CLIENT_ID_KEY = "academic-organizer-client-id";
const INPUT_PRICE_PER_MILLION = 0.2;
const OUTPUT_PRICE_PER_MILLION = 1.25;
const FALLBACK_COURSE = "No course set";
const OLD_FALLBACK_COURSE = "Unsorted Course";
const OLD_DEFAULT_COURSE = "INFO 4940";
const DEFAULT_COURSES = [FALLBACK_COURSE];
const PROTECTED_COURSES = [FALLBACK_COURSE];

let tasks = migrateCourseNames(loadJson(STORAGE_KEY, []));
let courseLabels = removeUnusedOldDefaults(migrateCourseNames(loadJson(COURSE_LABELS_KEY, DEFAULT_COURSES)), tasks);
let activeFilter = "all";
let latestFastItems = [];
let latestAiItems = [];
let editingTaskId = null;
let clientId = loadClientId();

function loadJson(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) || fallback;
  } catch {
    return fallback;
  }
}

function loadClientId() {
  const existing = localStorage.getItem(CLIENT_ID_KEY);
  if (existing) return existing;
  const created = crypto.randomUUID();
  localStorage.setItem(CLIENT_ID_KEY, created);
  return created;
}

function normalizeCourseName(course) {
  return !course || course === OLD_FALLBACK_COURSE ? FALLBACK_COURSE : course;
}

function migrateCourseNames(items) {
  return (items || []).map((item) => {
    if (typeof item === "string") return normalizeCourseName(item);
    return { ...item, course: normalizeCourseName(item.course) };
  });
}

function removeUnusedOldDefaults(labels, currentTasks) {
  const usedCourses = new Set((currentTasks || []).map((task) => task.course).filter(Boolean));
  return labels.filter((label) => label !== OLD_DEFAULT_COURSE || usedCourses.has(label));
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
}

function saveCourseLabels() {
  localStorage.setItem(COURSE_LABELS_KEY, JSON.stringify(courseLabels));
}

saveState();
saveCourseLabels();

function estimateUsage(text) {
  const inputTokens = Math.ceil((text || "").length / 4);
  const outputTokens = estimateOutputTokens(text, inputTokens);
  const cost = (inputTokens / 1000000) * INPUT_PRICE_PER_MILLION + (outputTokens / 1000000) * OUTPUT_PRICE_PER_MILLION;
  return { inputTokens, outputTokens, cost };
}

function estimateOutputTokens(text, inputTokens) {
  if (inputTokens === 0) return 0;

  const likelyTasks = (text.match(/\b(assignment|discussion|quiz|exam|project|journal|paper|reading|due by|deadline)\b/gi) || []).length;
  const lineCount = text.split(/\n+/).filter((line) => line.trim()).length;
  const taskGuess = Math.max(1, Math.min(30, likelyTasks || Math.ceil(lineCount / 8)));

  return Math.min(1200, Math.ceil(90 + taskGuess * 55 + inputTokens * 0.08));
}

function updateEstimate() {
  const { inputTokens, outputTokens, cost } = estimateUsage(sourceText.value);
  tokenEstimate.textContent = `${inputTokens.toLocaleString()} tokens`;
  outputEstimate.textContent = `${outputTokens.toLocaleString()} tokens`;
  costEstimate.textContent = `$${cost.toFixed(6)}`;
}

function detectCourse(text, lineIndex, lines) {
  const localWindow = lines.slice(Math.max(0, lineIndex - 4), lineIndex + 1).join(" ");
  const courseCode = localWindow.match(/\b[A-Z]{2,5}\s?\d{3,4}[A-Z]?\b/);
  if (courseCode) return courseCode[0].replace(/\s+/, " ");

  const courseLabel = localWindow.match(/(?:course|class)\s*:\s*([^.\n]+)/i);
  if (courseLabel) return courseLabel[1].trim().slice(0, 34);

  return FALLBACK_COURSE;
}

function detectDeadline(line) {
  const datePatterns = [
    /\bto do:\s*(\d{1,2}(?::\d{2})?\s*(?:am|pm))\b/i,
    /\bdue\s+by\s+(\d{1,2}(?::\d{2})?\s*(?:am|pm))\b/i,
    /\bby\s+(\d{1,2}(?::\d{2})?\s*(?:am|pm))\b/i,
    /\bat\s+(\d{1,2}(?::\d{2})?\s*(?:am|pm))\b/i,
    /\b(?:due|deadline|by|before|on)\s+((?:Mon|Tues|Tue|Wednes|Thurs|Fri|Satur|Sun)day(?:,\s*)?(?:[A-Z][a-z]+\s+\d{1,2})?(?:\s+at\s+[\d:]+\s*(?:AM|PM)?)?)/i,
    /\b(?:due|deadline|by|before|on)\s+([A-Z][a-z]+\s+\d{1,2}(?:st|nd|rd|th)?(?:\s+at\s+[\d:]+\s*(?:AM|PM)?)?)/i,
    /\b(?:due|deadline|by|before|on)\s+(\d{1,2}\/\d{1,2}(?:\/\d{2,4})?(?:\s+at\s+[\d:]+\s*(?:AM|PM)?)?)/i,
    /\b((?:Mon|Tues|Tue|Wednes|Thurs|Fri|Satur|Sun)day(?:,\s*)?[A-Z][a-z]+\s+\d{1,2})\b/i,
    /\b(\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)\b/
  ];

  for (const pattern of datePatterns) {
    const match = line.match(pattern);
    if (match) return cleanDeadline(match[1]);
  }

  return "No deadline found";
}

function detectDateLine(line) {
  const match = line.match(/\b(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)\s+[A-Z][a-z]{2}\s+\d{1,2},\s+\d{4}\b/);
  return match ? match[0] : null;
}

function isHeaderOrClassMeeting(line) {
  return (
    /^(course summary|date\s+details\s+due|date|details|due)$/i.test(line) ||
    /^calendar event\b/i.test(line) ||
    /^(?:\d{1,2}(?::\d{2})?\s*(?:am|pm)?|to\s+\d{1,2}(?::\d{2})?\s*(?:am|pm)?)$/i.test(line)
  );
}

function isDueOnlyLine(line) {
  return /^due\s+by\s+\d{1,2}(?::\d{2})?\s*(?:am|pm)$/i.test(line.trim());
}

function withCanvasDate(deadline, currentDate) {
  if (!currentDate || deadline === "No deadline found") return deadline;
  if (/\b(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)\s+[A-Z][a-z]{2}\s+\d{1,2},\s+\d{4}\b/.test(deadline)) return deadline;
  if (/^\d{1,2}(?::\d{2})?\s*(?:am|pm)$/i.test(deadline)) return `${currentDate}, ${deadline}`;
  return `${currentDate}, ${deadline}`;
}

function cleanDeadline(value) {
  return value.replace(/\s+/g, " ").replace(/[.;,]$/, "").trim();
}

function detectCategory(line) {
  if (/exam|midterm|final/i.test(line)) return "Exam";
  if (/quiz/i.test(line)) return "Quiz";
  if (/read|chapter|article/i.test(line)) return "Reading";
  if (/discussion|post|question/i.test(line)) return "Discussion";
  if (/project|proposal|presentation|slides/i.test(line)) return "Project";
  if (/lab|report/i.test(line)) return "Lab";
  if (/reflection|response/i.test(line)) return "Writing";
  return "Assignment";
}

function splitSentences(text) {
  return text
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);
}

function makeTitle(line) {
  let title = line
    .replace(/\t+(?:due by|to do:).*/i, "")
    .replace(/\s+(?:due by|to do:)\s+\d{1,2}(?::\d{2})?\s*(?:am|pm).*$/i, "")
    .replace(/^(assignment|discussion topic|quiz|page)\s+/i, "")
    .replace(/^(week\s+\d+\s*:\s*)/i, "")
    .replace(/\b(?:is|are)?\s*(?:now\s+)?due\b.*$/i, "")
    .replace(/\sdue\s+by\s+\d{1,2}(?::\d{2})?\s*(?:am|pm).*$/i, "")
    .replace(/\b(?:deadline|before)\b.*$/i, "")
    .replace(/\s+/g, " ")
    .trim();

  if (!title || title.length < 5) title = line.trim();
  title = title.replace(/\s+due$/i, "").replace(/[.;,]$/, "").trim();
  return title.charAt(0).toUpperCase() + title.slice(1);
}

function fastExtract(text, preferredCourse = "") {
  const isCanvasSummary = /course summary[\s\S]*date\s+details\s+due/i.test(text);
  const preferredCourseName = normalizeCourseName(preferredCourse || "");
  const lines = text
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);

  const keywords = /(assignment|quiz|exam|midterm|final|reading|read|chapter|project|proposal|discussion|post|lab|report|reflection|response|presentation|slides|checkpoint|due|deadline|to do:|complete|bring)/i;

  let currentDate = "";
  let currentCourse = preferredCourseName;
  const items = [];

  lines.forEach((rawLine, index) => {
    let line = rawLine;
    const detectedCourse = detectCourse(text, index, lines);
    if (!preferredCourseName && detectedCourse !== FALLBACK_COURSE) currentCourse = detectedCourse;

    const dateLine = detectDateLine(line);
    if (dateLine) {
      currentDate = dateLine;
      line = line.replace(dateLine, "").trim();
      if (!line) return;
    }

    if (isDueOnlyLine(line)) {
      const previous = items[items.length - 1];
      if (previous && previous.deadline === "No deadline found") {
        previous.deadline = withCanvasDate(detectDeadline(line), currentDate);
        previous.confidence = "High";
        previous.notes = `${previous.notes} ${line}`;
      }
      return;
    }

    if (isHeaderOrClassMeeting(line) || !keywords.test(line)) return;

    const nextLine = lines[index + 1] || "";
    const rawDeadline = detectDeadline(line);
    const deadline =
      rawDeadline === "No deadline found" && isDueOnlyLine(nextLine)
        ? withCanvasDate(detectDeadline(nextLine), currentDate)
        : withCanvasDate(rawDeadline, currentDate);

    if ((isCanvasSummary || !currentDate) && deadline === "No deadline found") return;

    items.push({
      id: crypto.randomUUID(),
      source: "Fast Extract",
      course: currentCourse || detectedCourse || FALLBACK_COURSE,
      title: makeTitle(line),
      deadline,
      category: detectCategory(line),
      confidence: /due|deadline|by|before|on|\d{1,2}\/\d{1,2}|\d{1,2}:\d{2}\s*(?:am|pm)/i.test(line) ? "High" : "Medium",
      notes: line
    });
  });

  return dedupeExtracted([...items, ...extractAnnouncementTasks(text, currentCourse || FALLBACK_COURSE)]);
}

function extractAnnouncementTasks(text, course) {
  if (/course summary[\s\S]*date\s+details\s+due/i.test(text)) return [];

  const items = [];
  const cleanText = text.replace(/\r/g, "");
  const readableCourse = normalizeCourseName(course);
  const inferredDeadline = inferStudyPlanDeadline(cleanText);

  const readings = extractBulletSection(cleanText, /^required readings?:?$/i);
  if (readings.length) {
    items.push(makeExtractedAnnouncementItem(readableCourse, `Read ${readings.join("; ")}`, "Reading", readings.join("; "), inferredDeadline));
  }

  const slideText = extractParagraphAfterHeader(cleanText, /^lecture slides?:?$/i);
  const slideSentence = splitSentences(slideText || cleanText).find((sentence) => /lecture slides?|ppt|presentations?|lectures?\s*1-3/i.test(sentence) && /\b(should\s+go over|go over|review|read|watch|look over|complete)\b/i.test(sentence));
  if (slideSentence) {
    items.push(makeExtractedAnnouncementItem(readableCourse, makeAnnouncementTitle(slideSentence), "Reading", slideSentence, inferredDeadline));
  }

  const discussionSentence = splitSentences(cleanText).find((sentence) => /\bplease\s+post\b/i.test(sentence) && /discussion/i.test(sentence));
  if (discussionSentence) {
    items.push(makeExtractedAnnouncementItem(readableCourse, makeAnnouncementTitle(discussionSentence), "Discussion", discussionSentence, inferredDeadline));
  }

  return items;
}

function inferStudyPlanDeadline(text) {
  const rangeMatch = text.match(/\bthis week\s*\(\s*(\d{1,2})\/(\d{1,2})\s*[–-]\s*(?:(\d{1,2})\/)?(\d{1,2})\s*\)/i);
  if (!rangeMatch) return "No deadline found";

  const [, startMonth, , endMonth, endDay] = rangeMatch;
  const month = Number(endMonth || startMonth);
  const day = Number(endDay);
  const yearMatch = text.match(/\bthis week\s*\([^)]*\b(20\d{2})\b[^)]*\)/i);
  const year = yearMatch ? Number(yearMatch[1]) : new Date().getFullYear();
  const dueDate = new Date(year, month - 1, day, 23, 59);

  return formatDeadlineDate(dueDate);
}

function formatDeadlineDate(date) {
  const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const displayHour = date.getHours() % 12 || 12;
  const displayMinute = String(date.getMinutes()).padStart(2, "0");
  const meridiem = date.getHours() >= 12 ? "pm" : "am";

  return `${weekdays[date.getDay()]} ${months[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}, ${displayHour}:${displayMinute}${meridiem}`;
}

function extractBulletSection(text, headerPattern) {
  const lines = text.split(/\n+/).map((line) => line.trim());
  const headerIndex = lines.findIndex((line) => headerPattern.test(line));
  if (headerIndex === -1) return [];

  const items = [];
  for (let index = headerIndex + 1; index < lines.length; index += 1) {
    const line = lines[index];
    if (!line) continue;
    if (/^[A-Z][A-Za-z\s#()/-]{2,45}:?$/.test(line) && !/^[•*\-]/.test(line)) break;
    if (/^[•*\-]/.test(line)) items.push(line.replace(/^[•*\-\s]+/, "").trim());
    else if (items.length) break;
  }
  return items;
}

function extractParagraphAfterHeader(text, headerPattern) {
  const lines = text.split(/\n+/).map((line) => line.trim());
  const headerIndex = lines.findIndex((line) => headerPattern.test(line));
  if (headerIndex === -1) return "";

  const collected = [];
  for (let index = headerIndex + 1; index < lines.length; index += 1) {
    const line = lines[index];
    if (!line) continue;
    if (/^[A-Z][A-Za-z\s#()/-]{2,45}:?$/.test(line)) break;
    collected.push(line);
  }
  return collected.join(" ");
}

function makeAnnouncementTitle(sentence) {
  return sentence
    .replace(/^[^\w"]+\s*/i, "")
    .replace(/^.*?\bplease\s+post\b/i, "Post")
    .replace(/^this week,\s*/i, "")
    .replace(/^to get to know one another,\s*/i, "")
    .replace(/^please\s+/i, "")
    .replace(/^you should\s+/i, "")
    .replace(/\s+/g, " ")
    .replace(/[.;,]$/, "")
    .trim()
    .replace(/^go over/i, "Review");
}

function makeExtractedAnnouncementItem(course, title, category, notes, deadline = "No deadline found") {
  return {
    id: crypto.randomUUID(),
    source: "Fast Extract",
    course,
    title,
    deadline,
    category,
    confidence: "Medium",
    notes
  };
}

function dedupeExtracted(items) {
  const seen = new Set();
  return items.filter((item) => {
    const key = `${item.course}|${item.title}|${item.deadline}`.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function normalizeExtractedItems(items, source) {
  return (items || []).map((item) => ({
    id: crypto.randomUUID(),
    source,
    course: normalizeCourseName(item.course),
    title: item.title || "Untitled task",
    deadline: item.deadline || "No deadline found",
    dueAt: parseDeadlineDate(item.deadline || "No deadline found")?.toISOString() || "",
    category: item.category || "Assignment",
    confidence: item.confidence || "Medium",
    notes: item.notes || ""
  }));
}

function renderResultList(container, items, source) {
  container.classList.toggle("empty-state", items.length === 0);
  if (!items.length) {
    container.textContent = source === "AI Extract" ? "No AI results yet." : "No likely tasks found.";
    return;
  }

  container.innerHTML = `
    <div class="result-table">
      <div class="result-row result-head">
        <span>Course</span>
        <span>Task</span>
        <span>Due date</span>
        <span></span>
      </div>
      ${items
    .map(
      (item) => `
        <article class="result-row ${source === "AI Extract" ? "ai" : ""}">
          <strong>${escapeHtml(item.course)}</strong>
          <strong class="result-task-name">${escapeHtml(item.title)}</strong>
          <span>${escapeHtml(item.deadline)}</span>
          <div class="result-actions">
            <button class="small-button" type="button" data-add-source="${source}" data-id="${item.id}">Add task</button>
          </div>
        </article>
      `
    )
    .join("")}
    </div>
  `;
}

function addExtractedTask(source, id) {
  const sourceItems = source === "AI Extract" ? latestAiItems : latestFastItems;
  const item = sourceItems.find((candidate) => candidate.id === id);
  if (!item) return;

  tasks.unshift({
    ...item,
    id: crypto.randomUUID(),
    dueAt: item.dueAt || parseDeadlineDate(item.deadline)?.toISOString() || "",
    done: false,
    createdAt: new Date().toISOString()
  });

  if (source === "AI Extract") {
    latestAiItems = latestAiItems.filter((candidate) => candidate.id !== id);
    renderResultList(aiResults, latestAiItems, "AI Extract");
  } else {
    latestFastItems = latestFastItems.filter((candidate) => candidate.id !== id);
    renderResultList(fastResults, latestFastItems, "Fast Extract");
  }

  saveState();
  renderAll();
}

function renderAll() {
  renderTasks();
  renderSummary();
}

function renderTasks() {
  const filtered = tasks.filter((task) => {
    if (activeFilter === "open") return !task.done;
    if (activeFilter === "done") return task.done;
    return true;
  });

  taskBoard.classList.toggle("empty-state", filtered.length === 0);
  if (!filtered.length) {
    taskBoard.textContent = "Accepted tasks will appear here.";
    return;
  }

  const buckets = getTimelineBuckets(filtered);

  taskBoard.innerHTML = buckets
    .map(
      (bucket) => `
        <section class="timeline-column ${bucket.key === "past" ? "past-due-column" : ""}">
          <div class="timeline-header">
            <h3>${escapeHtml(bucket.label)}</h3>
            <span class="chip">${bucket.tasks.length}</span>
          </div>
          <div class="timeline-tasks ${bucket.tasks.length ? "" : "empty-column"}">
            ${bucket.tasks.length ? bucket.tasks.map(renderTaskCard).join("") : "No tasks here."}
          </div>
        </section>
      `
    )
    .join("");
}

function getTimelineBuckets(items) {
  const buckets = [
    { key: "past", label: "Past Due", tasks: [] },
    { key: "today", label: "Today", tasks: [] },
    { key: "tomorrow", label: "Tomorrow", tasks: [] },
    { key: "week", label: "This Week", tasks: [] },
    { key: "later", label: "Later", tasks: [] }
  ];

  items
    .slice()
    .sort(compareTasksByDeadline)
    .forEach((task) => {
      buckets.find((bucket) => bucket.key === getTimelineBucket(task)).tasks.push(task);
    });

  return buckets;
}

function compareTasksByDeadline(first, second) {
  const firstDate = getTaskDueDate(first);
  const secondDate = getTaskDueDate(second);
  if (!firstDate && !secondDate) return first.title.localeCompare(second.title);
  if (!firstDate) return 1;
  if (!secondDate) return -1;
  return firstDate - secondDate;
}

function getTimelineBucket(task) {
  const dueDate = getTaskDueDate(task);
  if (!dueDate) return "later";

  if (isTaskPastDue(task)) return "past";

  const today = startOfDay(new Date());
  const tomorrow = addDays(today, 1);
  const endOfThisWeek = getEndOfThisWeek(today);
  const dueDay = startOfDay(dueDate);

  if (dueDay.getTime() === today.getTime()) return "today";
  if (dueDay.getTime() === tomorrow.getTime()) return "tomorrow";
  if (dueDay <= endOfThisWeek) return "week";
  return "later";
}

function isTaskPastDue(task) {
  if (task.done) return false;
  const dueDate = getTaskDueDate(task);
  return Boolean(dueDate && dueDate < new Date());
}

function getTaskDueDate(task) {
  if (task?.dueAt) {
    const savedDate = new Date(task.dueAt);
    if (!Number.isNaN(savedDate.getTime())) return savedDate;
  }

  return parseDeadlineDate(task?.deadline);
}

function parseDeadlineDate(deadline) {
  if (!deadline || deadline === "No deadline found") return null;

  const normalized = String(deadline)
    .replace(/\s+/g, " ")
    .trim();
  const shortDateMatch = normalized.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?(?:,\s*)?(?:\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm))?$/i);
  if (shortDateMatch) {
    const [, month, day, yearText, hour = "23", minute = "59", meridiem] = shortDateMatch;
    let year = yearText ? Number(yearText) : new Date().getFullYear();
    if (year < 100) year += 2000;
    let hours = Number(hour);
    if (meridiem) {
      if (meridiem.toLowerCase() === "pm" && hours !== 12) hours += 12;
      if (meridiem.toLowerCase() === "am" && hours === 12) hours = 0;
    }
    return new Date(year, Number(month) - 1, Number(day), hours, Number(minute));
  }

  const monthIndex = {
    jan: 0,
    feb: 1,
    mar: 2,
    apr: 3,
    may: 4,
    jun: 5,
    jul: 6,
    aug: 7,
    sep: 8,
    oct: 9,
    nov: 10,
    dec: 11
  };
  const canvasMatch = normalized.match(
    /^(?:Sun|Mon|Tue|Wed|Thu|Fri|Sat)\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+(\d{1,2}),\s+(\d{4}),?\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)$/i
  );

  if (canvasMatch) {
    const [, monthName, day, year, hour, minute = "0", meridiem] = canvasMatch;
    let hours = Number(hour);
    if (meridiem.toLowerCase() === "pm" && hours !== 12) hours += 12;
    if (meridiem.toLowerCase() === "am" && hours === 12) hours = 0;
    return new Date(Number(year), monthIndex[monthName.toLowerCase()], Number(day), hours, Number(minute));
  }

  const fallbackValue = normalized
    .replace(/,\s*(\d{1,2}(?::\d{2})?\s*(?:am|pm))$/i, " $1")
    .replace(/\s+/g, " ")
    .trim();
  const parsed = new Date(fallbackValue);

  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function startOfDay(date) {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

function addDays(date, days) {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + days);
  return copy;
}

function getEndOfThisWeek(today) {
  const daysUntilSunday = (7 - today.getDay()) % 7;
  return addDays(today, daysUntilSunday);
}

function renderTaskCard(task) {
  const overdue = isTaskPastDue(task);
  return `
    <article class="task-card ${task.done ? "done" : ""} ${overdue ? "overdue" : ""}">
      <div class="task-card-top">
        <span class="chip">${escapeHtml(task.course)}</span>
        <span class="status-dot ${task.done ? "done" : ""}">${task.done ? "Done" : "Open"}</span>
      </div>
      <p class="task-title">${escapeHtml(task.title)}</p>
      <p class="task-deadline"><span>${overdue ? "Past due" : "Due"}</span> ${escapeHtml(task.deadline)}</p>
      <div class="task-actions">
        <button class="small-button" type="button" data-toggle="${task.id}">${task.done ? "Reopen" : "Complete"}</button>
        <button class="small-button" type="button" data-edit="${task.id}">Edit</button>
        <button class="small-button" type="button" data-delete="${task.id}">Delete</button>
      </div>
    </article>
  `;
}

function renderSummary() {
  const open = tasks.filter((task) => !task.done);
  const done = tasks.filter((task) => task.done);
  const courses = new Set(tasks.map((task) => task.course));

  courseCount.textContent = courses.size;
  openCount.textContent = open.length;
  doneCount.textContent = done.length;
}

async function runFastExtraction() {
  comparisonArea.classList.remove("waiting");
  const preferredCourse = getPreferredPasteCourse();
  if (preferredCourse) rememberCourseLabel(preferredCourse);
  latestFastItems = fastExtract(sourceText.value, preferredCourse);
  renderResultList(fastResults, latestFastItems, "Fast Extract");
  saveState();
  renderSummary();
}

async function runAiExtraction() {
  aiResults.classList.add("empty-state");
  aiResults.textContent = "Asking AI to structure the pasted material...";

  const estimate = estimateUsage(sourceText.value);
  const response = await fetch("/api/extract", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      text: sourceText.value,
      estimate,
      clientId
    })
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || "AI extraction failed.");
  }

  latestAiItems = normalizeExtractedItems(data.tasks, "AI Extract");
  renderResultList(aiResults, latestAiItems, "AI Extract");
  saveState();
  renderSummary();
  return data.budget || null;
}

async function checkApiStatus() {
  try {
    const response = await fetch("/api/status");
    const data = await response.json();
    const providerName = data.provider === "gemini" ? "Gemini" : "AI";
    apiStatus.textContent = data.ready ? `${providerName} ready: ${data.model}` : `${providerName} key not set`;
    apiStatus.className = `status-pill ${data.ready ? "ready" : "missing"}`;
  } catch {
    apiStatus.textContent = "Open with npm start for AI";
    apiStatus.className = "status-pill missing";
  }
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function getDefaultCourse() {
  return tasks.find((task) => task.course)?.course || getAllCourseLabels().find((course) => course !== FALLBACK_COURSE) || DEFAULT_COURSES[0];
}

function openTaskEditor(task = null) {
  editingTaskId = task?.id || null;
  const dueDate = getTaskDueDate(task) || new Date();

  taskFormTitle.textContent = task ? "Edit task" : "Add task";
  hydrateCourseOptions(task?.course);
  taskCourseInput.value = task?.course || getDefaultCourse();
  taskTitleInput.value = task?.title || "";
  taskDateInput.value = toDateInputValue(dueDate);
  taskTimeInput.value = toTimeInputValue(dueDate);
  taskModal.classList.remove("hidden");
  taskModal.setAttribute("aria-hidden", "false");
  taskTitleInput.focus();
}

function closeTaskEditor() {
  editingTaskId = null;
  taskModal.classList.add("hidden");
  taskModal.setAttribute("aria-hidden", "true");
  taskForm.reset();
  taskTimeInput.value = "23:59";
}

function getAllCourseLabels() {
  return [...new Set([...courseLabels, ...tasks.map((task) => task.course).filter(Boolean), ...PROTECTED_COURSES])];
}

function rememberCourseLabel(course) {
  if (!course || courseLabels.includes(course)) return;
  courseLabels.push(course);
  saveCourseLabels();
  hydratePasteCourseOptions();
}

function hydrateCourseOptions(selectedCourse = "") {
  const courses = getAllCourseLabels();
  courseSelect.innerHTML = `
    ${courses.map((course) => `<option value="${escapeHtml(course)}">${escapeHtml(course)}</option>`).join("")}
    <option value="__custom__">Type a new label...</option>
  `;
  courseSelect.value = courses.includes(selectedCourse) ? selectedCourse : DEFAULT_COURSES[0];
  updateDeleteCourseLabelButton();
}

function hydratePasteCourseOptions() {
  const selected = pasteCourseSelect.value;
  const courses = getAllCourseLabels();
  pasteCourseSelect.innerHTML = `
    <option value="">Auto-detect course</option>
    ${courses.map((course) => `<option value="${escapeHtml(course)}">${escapeHtml(course)}</option>`).join("")}
    <option value="__custom__">Type a new label...</option>
  `;
  pasteCourseSelect.value = [...courses, "", "__custom__"].includes(selected) ? selected : "";
}

function getPreferredPasteCourse() {
  if (pasteCourseSelect.value === "__custom__") return normalizeCourseName(pasteCourseInput.value.trim());
  return normalizeCourseName(pasteCourseSelect.value);
}

function updateDeleteCourseLabelButton() {
  const selectedCourse = courseSelect.value;
  deleteCourseLabel.disabled = selectedCourse === "__custom__" || PROTECTED_COURSES.includes(selectedCourse);
}

function deleteSelectedCourseLabel() {
  const label = courseSelect.value;
  if (!label || label === "__custom__" || PROTECTED_COURSES.includes(label)) return;

  const tasksUsingLabel = tasks.filter((task) => task.course === label);
  if (tasksUsingLabel.length) {
    const confirmed = confirm(`Delete "${label}" and move ${tasksUsingLabel.length} task${tasksUsingLabel.length === 1 ? "" : "s"} to ${FALLBACK_COURSE}?`);
    if (!confirmed) return;
    tasksUsingLabel.forEach((task) => {
      task.course = FALLBACK_COURSE;
    });
    saveState();
  }

  courseLabels = courseLabels.filter((course) => course !== label);
  saveCourseLabels();
  taskCourseInput.value = FALLBACK_COURSE;
  hydrateCourseOptions(FALLBACK_COURSE);
  renderAll();
}

function toDateInputValue(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function toTimeInputValue(date) {
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${hours}:${minutes}`;
}

function getDeadlineDetailsFromInputs(dateValue, timeValue) {
  const [year, month, day] = dateValue.split("-").map(Number);
  const [hours = 23, minutes = 59] = (timeValue || "23:59").split(":").map(Number);
  const dueDate = new Date(year, month - 1, day, hours, minutes);
  return {
    deadline: formatDeadlineDate(dueDate),
    dueAt: dueDate.toISOString()
  };
}

function saveTaskFromForm() {
  const deadlineDetails = getDeadlineDetailsFromInputs(taskDateInput.value, taskTimeInput.value);
  const details = {
    course: taskCourseInput.value.trim() || FALLBACK_COURSE,
    title: taskTitleInput.value.trim() || "Untitled task",
    ...deadlineDetails
  };
  rememberCourseLabel(details.course);

  if (editingTaskId) {
    const task = tasks.find((item) => item.id === editingTaskId);
    if (task) {
      task.course = details.course;
      task.title = details.title;
      task.deadline = details.deadline;
      task.dueAt = details.dueAt;
    }
  } else {
    tasks.unshift({
      id: crypto.randomUUID(),
      source: "Manual",
      category: "Assignment",
      confidence: "High",
      notes: "",
      done: false,
      createdAt: new Date().toISOString(),
      ...details
    });
  }

  saveState();
  renderAll();
  closeTaskEditor();
}

document.addEventListener("click", async (event) => {
  const target = event.target;

  if (target.matches("[data-add-source]")) {
    addExtractedTask(target.dataset.addSource, target.dataset.id);
  }

  if (target.matches("[data-toggle]")) {
    const task = tasks.find((item) => item.id === target.dataset.toggle);
    if (task) {
      task.done = !task.done;
      saveState();
      renderAll();
    }
  }

  if (target.matches("[data-delete]")) {
    const task = tasks.find((item) => item.id === target.dataset.delete);
    tasks = tasks.filter((item) => item.id !== target.dataset.delete);
    saveState();
    renderAll();
  }

  if (target.matches("[data-edit]")) {
    const task = tasks.find((item) => item.id === target.dataset.edit);
    if (!task) return;
    openTaskEditor(task);
  }

  if (target.matches("[data-filter]")) {
    activeFilter = target.dataset.filter;
    document.querySelectorAll(".filter-button").forEach((button) => {
      button.classList.toggle("active", button.dataset.filter === activeFilter);
    });
    renderTasks();
  }
});

sourceText.addEventListener("input", updateEstimate);

clearInput.addEventListener("click", () => {
  sourceText.value = "";
  updateEstimate();
});

pasteCourseSelect.addEventListener("change", () => {
  const customSelected = pasteCourseSelect.value === "__custom__";
  pasteCustomCourseWrap.classList.toggle("hidden", !customSelected);
  if (customSelected) pasteCourseInput.focus();
});

courseSelect.addEventListener("change", () => {
  if (courseSelect.value !== "__custom__") {
    taskCourseInput.value = courseSelect.value;
    updateDeleteCourseLabelButton();
    return;
  }

  taskCourseInput.value = "";
  updateDeleteCourseLabelButton();
  taskCourseInput.focus();
});

taskCourseInput.addEventListener("input", () => {
  if (getAllCourseLabels().includes(taskCourseInput.value.trim())) {
    courseSelect.value = taskCourseInput.value.trim();
  } else {
    courseSelect.value = "__custom__";
  }
  updateDeleteCourseLabelButton();
});

deleteCourseLabel.addEventListener("click", deleteSelectedCourseLabel);

manualAddTask.addEventListener("click", () => openTaskEditor());
cancelTaskForm.addEventListener("click", closeTaskEditor);
cancelTaskFormBottom.addEventListener("click", closeTaskEditor);

taskModal.addEventListener("click", (event) => {
  if (event.target === taskModal) closeTaskEditor();
});

taskForm.addEventListener("submit", (event) => {
  event.preventDefault();
  saveTaskFromForm();
});

runFast.addEventListener("click", async () => {
  await runFastExtraction();
  aiResults.classList.add("empty-state");
  aiResults.textContent = "AI Extract was skipped.";
  extractMessage.textContent = "Fast Extract finished. Add any useful results to the task board.";
});

runCompare.addEventListener("click", async () => {
  await runFastExtraction();
  try {
    const budget = await runAiExtraction();
    if (budget?.callLimit) {
      extractMessage.textContent = `Comparison finished. Free AI calls used: ${budget.calls} / ${budget.callLimit}.`;
    } else {
      extractMessage.textContent = budget
        ? `Comparison finished. AI budget used: $${budget.spentUsd.toFixed(4)} / $${budget.limitUsd.toFixed(2)}.`
        : "Comparison finished. Choose the tasks that look most accurate.";
    }
  } catch (error) {
    aiResults.classList.add("empty-state");
    aiResults.textContent = error.message;
    extractMessage.textContent = "Fast Extract still worked. AI needs the local server and an API key.";
  }
});

updateEstimate();
hydratePasteCourseOptions();
renderAll();
checkApiStatus();
