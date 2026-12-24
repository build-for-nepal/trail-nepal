
from src.trivia.trivia_engine import (
    load_questions,
    get_available_categories,
    start_quiz,
    get_current_question,
    submit_answer,
    next_question,
    get_quiz_summary,
)


def main():

    # 1. Load trivia questions
    questions = load_questions()

    print("\n" + "=" * 50)
    print("WELCOME TO PEAKU TRIVIA!")
    print("=" * 50)

    print(f"\nTotal questions available: {len(questions)}")

    # 2. Display available categories
    categories = get_available_categories(questions)

    print("\nAVAILABLE CATEGORIES")

    print("\nTrek Categories:")

    for index, category in enumerate(categories["trek"], start=1):
        print(f"{index}. {category}")

    print("\nGeneral Knowledge Categories:")

    for index, category in enumerate(categories["topic"], start=1):
        print(f"{index}. {category}")

    # 3. Ask the user how many questions they want
    while True:
        try:
            num_questions = int(
                input("\nHow many questions would you like? ")
            )

            if num_questions < 1:
                print("Please enter at least 1 question.")
                continue

            break

        except ValueError:
            print("Please enter a valid number.")

    # 4. Start a mixed quiz
    session = start_quiz(
        questions=questions,
        num_questions=num_questions,
    )

    print("\n" + "=" * 50)
    print("QUIZ STARTED!")
    print("=" * 50)

    # 5. Run the quiz
    while not session["completed"]:

        question = get_current_question(session)

        print("\n" + "-" * 50)

        print(
            f"Question {question['question_number']}"
            f"/{question['total_questions']}"
        )

        print(f"Category: {question['category']}")

        print("\n" + question["question"])

        # Display all four options
        for option, option_text in question["options"].items():
            print(f"{option}) {option_text}")

        # Get a valid answer from the user
        while True:

            selected_answer = input(
                "\nYour answer (A/B/C/D): "
            ).strip().upper()

            if selected_answer in ["A", "B", "C", "D"]:
                break

            print(
                "Invalid choice. "
                "Please enter A, B, C, or D."
            )

        # 6. Check the selected answer
        feedback = submit_answer(
            session,
            selected_answer,
        )

        if feedback["is_correct"]:
            print("\nCorrect! Well done!")
        else:
            print("\nNot quite! Keep learning!")

        print(
            "\nCorrect answer:",
            feedback["correct_answer"],
            "-",
            feedback["correct_answer_text"],
        )

        print("\nCool Fact:", feedback["explanation"])

        print(
            "\nCurrent score:",
            f"{feedback['current_score']}/"
            f"{question['question_number']}",
        )

        # 7. Move to the next question
        next_question(session)

    # 8. Display final quiz results
    summary = get_quiz_summary(session)

    print("\n" + "=" * 50)
    print("QUIZ COMPLETED!")
    print("=" * 50)

    print(
        f"\nCorrect answers: "
        f"{summary['correct_answers']}"
    )

    print(
        f"Incorrect answers: "
        f"{summary['incorrect_answers']}"
    )

    print(
        f"Total questions: "
        f"{summary['total_questions']}"
    )

    print(
        f"Final score: "
        f"{summary['percentage']}%"
    )

    print("\nThanks for playing Peaku Trivia!")
    print("=" * 50)


if __name__ == "__main__":
    main()

