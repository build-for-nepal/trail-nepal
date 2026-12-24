import json
import re
from pathlib import Path

from pypdf import PdfReader


# Project paths
PROJECT_ROOT = Path(__file__).resolve().parents[2]
PDF_PATH = PROJECT_ROOT / "data" / "Trivia.pdf"
OUTPUT_PATH = PROJECT_ROOT / "data" / "trivia_questions.json"


def extract_pdf_text(pdf_path: Path) -> str:
    """
    Read all pages of the PDF and combine their extracted text.

    Whitespace is normalized so words split across PDF lines
    become easier to process.
    """

    reader = PdfReader(str(pdf_path))

    page_texts = []

    for page in reader.pages:
        raw_text = page.extract_text() or ""

        # Replace multiple spaces, tabs, and newlines with one space.
        clean_text = re.sub(r"\s+", " ", raw_text).strip()

        page_texts.append(clean_text)

    return " ".join(page_texts)


def clean_trek_name(name: str) -> str:
    """
    Remove the '— 20 Trivia Questions' suffix from a trek heading.
    """

    return re.sub(
        r"\s*[—–-]\s*\d+\s*Trivia\s+Questions\s*$",
        "",
        name,
        flags=re.IGNORECASE,
    ).strip()


def extract_categories(text: str) -> list[dict]:
    """
    Find category headings and remember their positions.

    The PDF contains two category styles:
    1. Trek categories ending with 'Place'. The icon before the number
       is optional, because text extraction does not always keep it.
       The name cannot contain '?' or '●', so question text is never
       mistaken for a trek heading.
    2. General knowledge categories beginning with 'Category'.
    """

    categories = []

    # Trek headings, such as "1. Everest Base Camp (EBC) 📍 Place"
    # or "🏔 5. Tilicho Lake Trail — 20 Trivia Questions 📍 Place".
    trek_pattern = re.compile(
        r"(?:[^\x00-\x7F]+\s*)?\d+\.\s*([^📍?●]{3,120}?)\s*📍\s*Place"
    )

    for match in trek_pattern.finditer(text):
        categories.append({
            "position": match.start(),
            "name": clean_trek_name(match.group(1)),
            "type": "trek",
        })

    # General knowledge headings, such as Category 1: Trekking & Safety.
    topic_pattern = re.compile(
        r"Category\s+\d+\s*:\s*(.*?)\s+(?=\d+\.\s+)",
        re.IGNORECASE,
    )

    for match in topic_pattern.finditer(text):
        categories.append({
            "position": match.start(),
            "name": match.group(1).strip(),
            "type": "topic",
        })

    categories.sort(key=lambda item: item["position"])

    return categories


def find_question_start(text: str, option_start: int):
    """
    Find the numbered question immediately before its A option.

    We search backwards because the PDF repeats question numbers
    in different sections.
    """

    matches = list(
        re.finditer(r"(?<!\d)(\d{1,3})\.\s+", text[:option_start])
    )

    if not matches:
        return None

    return matches[-1]


def get_category(
    question_position: int,
    categories: list[dict],
) -> dict:
    """
    Find the most recent category heading before a question.
    """

    current_category = {
        "name": "Uncategorized",
        "type": "general",
    }

    for category in categories:
        if category["position"] > question_position:
            break

        current_category = {
            "name": category["name"],
            "type": category["type"],
        }

    return current_category


def parse_questions(text: str) -> list[dict]:
    """
    Extract questions, options, correct answers, and explanations.
    """

    categories = extract_categories(text)

    answer_markers = list(
        re.finditer(r"Correct\s+Option\s*:", text, re.IGNORECASE)
    )

    questions = []
    errors = []

    # Option labels in the PDF.
    option_pattern = re.compile(r"●\s*([A-D])\)\s*")

    # Explanation marker.
    fact_pattern = re.compile(r"Cool\s+Fact\s*:", re.IGNORECASE)

    for index, answer_marker in enumerate(answer_markers):

        # Find the A option belonging to this question.
        previous_a_options = list(
            re.finditer(
                r"●\s*A\)\s*",
                text[:answer_marker.start()],
            )
        )

        if not previous_a_options:
            errors.append(f"Record {index + 1}: Missing option A.")
            continue

        a_marker = previous_a_options[-1]

        # Find the question number before option A.
        question_start = find_question_start(
            text,
            a_marker.start(),
        )

        if question_start is None:
            errors.append(f"Record {index + 1}: Missing question heading.")
            continue

        # Extract question text.
        question_text = text[
            question_start.end():a_marker.start()
        ].strip()

        # Find all four option markers.
        option_matches = list(
            option_pattern.finditer(
                text,
                a_marker.start(),
                answer_marker.start(),
            )
        )

        if len(option_matches) != 4:
            errors.append(
                f"Record {index + 1}: Expected 4 options, "
                f"found {len(option_matches)}."
            )
            continue

        options = {}

        for option_index, option_match in enumerate(option_matches):

            option_end = (
                option_matches[option_index + 1].start()
                if option_index + 1 < len(option_matches)
                else answer_marker.start()
            )

            option_text = text[
                option_match.end():option_end
            ].strip()

            options[option_match.group(1)] = option_text

        # Extract the correct answer.
        after_answer_marker = text[answer_marker.end():]

        correct_match = re.match(
            r"\s*([A-D])\)\s*",
            after_answer_marker,
        )

        if not correct_match:
            errors.append(
                f"Record {index + 1}: Invalid correct answer."
            )
            continue

        correct_answer = correct_match.group(1)

        # Find the explanation marker after the correct answer.
        fact_match = fact_pattern.search(
            text,
            answer_marker.end(),
        )

        if not fact_match:
            errors.append(
                f"Record {index + 1}: Missing Cool Fact."
            )
            continue

        # Determine where this explanation ends.
        next_question_start = (
            find_question_start(
                text,
                answer_markers[index + 1].start(),
            )
            if index + 1 < len(answer_markers)
            else None
        )

        end_position = (
            next_question_start.start()
            if next_question_start
            else len(text)
        )

        # A new category can appear between two questions.
        next_category_positions = [
            category["position"]
            for category in categories
            if fact_match.end()
            < category["position"]
            < end_position
        ]

        if next_category_positions:
            end_position = min(next_category_positions)

        explanation = text[
            fact_match.end():end_position
        ].strip()

        # Remove trailing section labels extracted from the PDF.
        explanation = re.sub(
            r"\s*🥾\s*Trek\s*$",
            "",
            explanation,
        ).strip()

        category = get_category(
            question_start.start(),
            categories,
        )

        # Basic validation.
        if not question_text:
            errors.append(f"Record {index + 1}: Empty question.")
            continue

        if any(not value for value in options.values()):
            errors.append(
                f"Record {index + 1}: One or more options are empty."
            )
            continue

        if correct_answer not in options:
            errors.append(
                f"Record {index + 1}: Correct answer is not an option."
            )
            continue

        if not explanation:
            errors.append(
                f"Record {index + 1}: Empty explanation."
            )
            continue

        questions.append({
            "id": len(questions) + 1,
            "original_number": int(question_start.group(1)),
            "category": category["name"],
            "category_type": category["type"],
            "question": question_text,
            "options": options,
            "correct_answer": correct_answer,
            "explanation": explanation,
        })

    if errors:
        print("\nPARSING ERRORS:")
        for error in errors:
            print("-", error)

    return questions


def print_heading_debug(text: str) -> None:
    """
    Print every trek heading found, so missing treks can be spotted.
    """

    categories = extract_categories(text)

    print("\n--- HEADINGS FOUND ---")

    for category in categories:
        if category["type"] == "trek":
            print(f"TREK: {category['name']}")


def save_questions(questions: list[dict]) -> None:
    """
    Save extracted questions as a JSON file.
    """

    OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)

    with OUTPUT_PATH.open("w", encoding="utf-8") as file:
        json.dump(
            questions,
            file,
            indent=4,
            ensure_ascii=False,
        )

    print(f"\nSaved questions to: {OUTPUT_PATH}")


def main():
    print("Reading Trivia PDF...")

    if not PDF_PATH.exists():
        raise FileNotFoundError(
            f"Trivia PDF not found: {PDF_PATH}"
        )

    text = extract_pdf_text(PDF_PATH)

    print("PDF text extracted successfully.")

    total_answers = len(
        re.findall(r"Correct\s+Option\s*:", text, re.IGNORECASE)
    )

    print(f"Answer markers found: {total_answers}")

    print_heading_debug(text)

    questions = parse_questions(text)

    print("\n--- VALIDATION SUMMARY ---")
    print(f"Answer markers: {total_answers}")
    print(f"Successfully parsed: {len(questions)}")
    print(f"Unparsed records: {total_answers - len(questions)}")

    # Show category distribution.
    category_counts = {}

    for question in questions:
        category = question["category"]
        category_counts[category] = (
            category_counts.get(category, 0) + 1
        )

    print("\n--- CATEGORY DISTRIBUTION ---")

    for category, count in category_counts.items():
        print(f"{category}: {count}")

    if len(questions) != total_answers:
        print(
            "\nWARNING: Not all records were parsed. "
            "Review the errors before using this dataset."
        )

    save_questions(questions)


if __name__ == "__main__":
    main()
    