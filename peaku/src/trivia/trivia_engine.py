import json
import random
import re
from pathlib import Path


PROJECT_ROOT = Path(__file__).resolve().parents[2]
QUESTIONS_PATH = PROJECT_ROOT / "data" / "trivia_questions.json"

# Any emoji or symbol. Explanation text never contains these, so the
# first one marks the start of a PDF section label such as "🥾 Trek",
# "🌤 Seasons & Safety", or "🎨 Area & Culture".
EMOJI_PATTERN = re.compile(
    r"[\U0001F000-\U0001FAFF\u2600-\u27BF\uFE0F]"
)

# Marks where the next question begins inside an explanation:
# an option bullet, the "Correct Option" label, the "Cool Fact" label,
# or a number followed by a capital letter (for example "3. What is ...").
NEXT_QUESTION_PATTERN = re.compile(
    r"\s+(?:●|Correct\s+Option|Cool\s+Fact|\d{1,3}\.\s+[A-Z])"
)


def clean_explanation(text: str) -> str:
    """
    Keep only the explanation itself.

    Cuts the text at the start of the next question, then at the first
    emoji, which begins any PDF section label.
    """

    next_question = NEXT_QUESTION_PATTERN.search(text)

    if next_question:
        text = text[:next_question.start()]

    emoji = EMOJI_PATTERN.search(text)

    if emoji:
        text = text[:emoji.start()]

    return text.strip()


def load_questions() -> list[dict]:
    """Load the prepared trivia questions from JSON and clean them."""

    if not QUESTIONS_PATH.exists():
        raise FileNotFoundError(
            f"Trivia dataset not found: {QUESTIONS_PATH}"
        )

    with QUESTIONS_PATH.open("r", encoding="utf-8") as file:
        questions = json.load(file)

    if not questions:
        raise ValueError("The trivia dataset is empty.")

    for question in questions:
        question["explanation"] = clean_explanation(question["explanation"])

    return questions


def get_available_categories(questions: list[dict]) -> dict:
    """Return the available categories grouped by category type."""

    categories = {
        "trek": set(),
        "topic": set(),
    }

    for question in questions:
        category_type = question["category_type"]
        category_name = question["category"]

        if category_type in categories:
            categories[category_type].add(category_name)

    return {
        category_type: sorted(names)
        for category_type, names in categories.items()
    }


def start_quiz(
    questions: list[dict],
    num_questions: int = 5,
    category: str | None = None,
) -> dict:
    """
    Start a new quiz.

    If a category is provided, questions are selected only
    from that category. Otherwise, questions are mixed.
    """

    available_questions = questions

    if category:
        available_questions = [
            question
            for question in questions
            if question["category"].lower() == category.lower()
        ]

        if not available_questions:
            raise ValueError(f"Category not found: {category}")

    if num_questions < 1:
        raise ValueError("A quiz must contain at least one question.")

    if not available_questions:
        raise ValueError("No questions are available.")

    selected_questions = random.sample(
        available_questions,
        min(num_questions, len(available_questions)),
    )

    return {
        "questions": selected_questions,
        "current_index": 0,
        "score": 0,
        "answered": False,
        "results": [],
        "completed": False,
    }


def get_current_question(session: dict) -> dict | None:
    """
    Return the current question without revealing its answer.

    This is important when connecting the engine to a frontend.
    """

    if session["completed"]:
        return None

    question = session["questions"][session["current_index"]]

    return {
        "question_id": question["id"],
        "question_number": session["current_index"] + 1,
        "total_questions": len(session["questions"]),
        "category": question["category"],
        "question": question["question"],
        "options": question["options"],
    }


def submit_answer(session: dict, selected_option: str) -> dict:
    """Check an answer and return feedback."""

    if session["completed"]:
        raise ValueError("This quiz has already finished.")

    if session["answered"]:
        raise ValueError(
            "You have already answered this question."
        )

    selected_option = selected_option.strip().upper()

    if selected_option not in ["A", "B", "C", "D"]:
        raise ValueError("Please select A, B, C, or D.")

    question = session["questions"][session["current_index"]]

    if selected_option not in question["options"]:
        raise ValueError("The selected option does not exist.")

    correct_answer = question["correct_answer"]
    is_correct = selected_option == correct_answer

    if is_correct:
        session["score"] += 1

    session["answered"] = True

    result = {
        "question_id": question["id"],
        "selected_answer": selected_option,
        "correct_answer": correct_answer,
        "is_correct": is_correct,
    }

    session["results"].append(result)

    return {
        "is_correct": is_correct,
        "selected_answer": selected_option,
        "correct_answer": correct_answer,
        "correct_answer_text": question["options"][correct_answer],
        "explanation": question["explanation"],
        "current_score": session["score"],
        "question_number": session["current_index"] + 1,
    }


def next_question(session: dict) -> dict | None:
    """Move to the next question."""

    if session["completed"]:
        return None

    if not session["answered"]:
        raise ValueError(
            "Answer the current question before continuing."
        )

    session["current_index"] += 1

    if session["current_index"] >= len(session["questions"]):
        session["completed"] = True
        return None

    session["answered"] = False

    return get_current_question(session)


def get_quiz_summary(session: dict) -> dict:
    """Return the final quiz results."""

    if not session["completed"]:
        raise ValueError("The quiz is not finished yet.")

    total = len(session["questions"])
    score = session["score"]

    percentage = round((score / total) * 100, 2)

    return {
        "total_questions": total,
        "correct_answers": score,
        "incorrect_answers": total - score,
        "percentage": percentage,
        "results": session["results"],
    }