# What is built in vs what needs installing

Built into this skill (works anywhere with Python 3):
- Interactive lesson decks: slides, navigation, progress, mcq, fill-in, matching, step reveal, flashcards with hard/medium/easy re-queueing — `assets/lesson-template.html` + `scripts/build_lesson.py`.

Native Claude abilities used by the skill: writing and checking content, web search/fetch (when the session has them) to find and verify videos, Artifacts to publish the deck.

Optional external tools (not part of this skill; only use them if actually installed in the session):
- **DeepTutor** (HKUDS, Apache-2.0) — a separate open-source learning platform with deep problem solving, quiz generation, research and math animations. Needs Python 3.11+, `pip install "deeptutor[full]"`, and its own LLM API key; operated through its `deeptutor-cli` skill. Check with `deeptutor --help` before relying on it.
- **Lumen** (the student's own web app) — flashcards with spaced repetition, quizzes, study plans and projects that persist across sessions.
