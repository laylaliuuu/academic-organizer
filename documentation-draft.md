# Academic Organizer Documentation Draft

## App Idea Submission

My app is called **Academic Organizer**. It is designed for college students who need to manage information from multiple classes in one place. Students can paste messy academic text, such as syllabus sections, professor emails, or Canvas announcements, and the app extracts possible assignments, deadlines, readings, quizzes, projects, and course updates.

The app has a dashboard layout. A user pastes academic material, chooses a course label if needed, then chooses either **Fast Extract** or **Compare With AI**. Fast Extract uses a free rule-based parser, while Compare With AI can also use a Gemini backend if an API key is set up. The two extraction results appear side by side so the user can compare them and choose which tasks to add. Saved tasks are organized in a deadline timeline and can be edited, completed, deleted, or filtered.

The app requires a browser for the free version. The optional AI feature requires a tiny local Node backend and a Gemini API key stored in a `.env` file so the key is not exposed in the browser.

## Finished App Description

Academic Organizer turns pasted academic materials into a structured task board. It estimates the token count for each paste, then lets students compare a free rule-based extraction result against an optional AI extraction result. This makes the app useful even without AI, while also showing how AI can help with messy or less predictable wording.

The saved organizer uses course labels and a timeline with Past Due, Today, Tomorrow, This Week, and Later columns. The main interaction is simple: paste text, extract possible tasks, review the suggestions, and add the useful ones to the board.

## Reflection Draft

The application does what I originally intended because it helps students turn unstructured academic information into clear tasks. One feature I would add with more time is a calendar export so deadlines could be added directly to Google Calendar or Apple Calendar.

My workflow was to start with the basic version first: a rule-based extractor that could run for free and work reliably. Then I planned an optional AI backend after thinking through cost, free-tier limits, and API key safety. I prompted Codex to help compare approaches, estimate token use, design the app structure, and build the project in a way that would still work if the AI feature was not set up.

One important tradeoff was that calling an AI API directly from the browser would expose the API key, so the app needed a tiny backend for AI extraction. Another tradeoff was accuracy versus reliability: AI may understand messy text better, but the free rule-based extractor is easier to demo and does not depend on setup. What surprised me was how useful the comparison mode became as part of the app itself, because it lets users see when the free method is enough and when AI adds value.
