# Academic Organizer

Academic Organizer is a student-built web app that turns messy class information into clear tasks. It is designed for college students who need to track assignments, readings, announcements, and deadlines across multiple courses.

## Project Overview

Students often receive academic information from many places: Canvas calendars, syllabi, professor emails, announcements, and weekly study plans. Academic Organizer lets a student paste that text, extract possible tasks, review them, and save only the items that matter.

The app includes two extraction paths:

- **Fast Extract:** a free rule-based extractor that runs in the browser.
- **AI Extract:** an optional Gemini-powered extractor through a tiny backend, used for messier text where rules may miss context.

## Features

- Paste any syllabus section, email, Canvas announcement, or study plan.
- Choose a course label before extraction, or let the app detect one.
- Compare the free rule-based result with the optional AI result.
- Review extracted tasks before saving them.
- Save tasks with course label, task name, due date, and due time.
- Edit course label, task name, due date, and due time.
- Manually add tasks.
- Delete custom course labels.
- View saved tasks in a deadline timeline: Past Due, Today, Tomorrow, This Week, and Later.
- Mark tasks complete, reopen them, or delete them.
- Store tasks in the browser with `localStorage`.

## Why This Project Uses Both Rules And AI

The rule-based extractor is free, fast, and private because it runs locally in the browser. It works well for structured Canvas calendar text.

The AI extractor is better for prose-style materials, such as weekly study plans or professor announcements. For example, it can turn a paragraph like "this week, read these papers and post an introduction" into separate student tasks.

The goal is not to use AI for everything. The app lets the student compare both approaches and decide which extracted tasks are accurate.

## Setup

Install dependencies:

```bash
npm install
```

Start the local app:

```bash
npm start
```

Open the local URL shown in the terminal, usually:

```text
http://127.0.0.1:3000
```

## Optional Gemini AI Setup

Fast Extract works without any API key. AI Extract is optional.

To enable AI Extract:

1. Create a Gemini API key in Google AI Studio.
2. Copy `.env.example` to `.env`.
3. Add your key:

```env
AI_PROVIDER=gemini
GEMINI_API_KEY=your_gemini_key_here
GEMINI_MODEL=gemini-2.5-flash
AI_FREE_CALL_LIMIT_PER_CLIENT=25
PORT=3000
```

The API key stays on the backend and is never exposed in the browser.

## Cost And Safety Notes

- Fast Extract is always free.
- Gemini free-tier requests are controlled by Google's quota limits.
- The app also includes a local per-browser AI call cap with `AI_FREE_CALL_LIMIT_PER_CLIENT`.
- If billing is not enabled for the Gemini project, paid usage should be blocked instead of charged.
- Do not paste sensitive student records or private personal data into AI Extract.

## Demo Flow

1. Paste class material into the text box.
2. Select a course label if the pasted text does not clearly include one.
3. Click **Extract Free**.
4. Optionally click **Compare With AI**.
5. Add the best extracted tasks.
6. Edit one due date or course label to show the task board is interactive.
7. Use the timeline view to show what is due today, tomorrow, this week, and later.

## Built By

Built by Layla Liu as an Academic Organizer project for INFO 4940.
