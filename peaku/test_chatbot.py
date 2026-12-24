import pickle
from pathlib import Path

from src.spelling_correction import correct_spelling

from src.retrieval import (
    retrieve_chunks,
    retrieve_safety_chunks,
    retrieve_packing_chunks,
)

from src.answer_generation import generate_answer
from src.request_guard import check_request

from src.trivia.trivia_engine import (
    load_questions,
    get_available_categories,
    start_quiz,
    get_current_question,
    submit_answer,
    next_question,
    get_quiz_summary,
)


# ------------------------------------------
# MODE IDENTIFIERS
# ------------------------------------------

MODE_MAIN_MENU = "main_menu"
MODE_EXPLORE_TREKS = "explore_treks"
MODE_SAFETY = "safety_emergencies"
MODE_PACKING = "packing_essentials"
MODE_TRIVIA = "play_trivia"
MODE_GENERAL = "general"


# ------------------------------------------
# MAIN MENU
# ------------------------------------------

def show_main_menu():

    print("\n" + "=" * 55)
    print("🏔️  PEAKU | Your Trails Nepal Companion")
    print("=" * 55)

    print("""
Namaste! 🙏 I'm Peaku, your trekking companion from Trails Nepal.

Whether you're just beginning to dream about the Himalayas
or already planning your next adventure, I'd love to help
you find the right trail.

What would you like help with today?

1. Explore Treks
2. Safety & Emergencies
3. Packing Essentials
4. Play Trivia

You can also type a question directly.

Type a number to select a mode.
""")


# ------------------------------------------
# EXPLORE TREKS WELCOME
# ------------------------------------------

def show_explore_welcome():

    print("\n" + "=" * 55)
    print("🏔️  PEAKU | EXPLORE TREKS")
    print("=" * 55)

    print("""
Welcome to Explore Treks! 🏔️

Which trek would you like to explore?

You can ask me about destinations like Mardi Himal,
Annapurna Base Camp, Everest Base Camp and many more!

I can help you explore routes, difficulty, duration,
itineraries, highlights and more.

You can also ask about safety or packing whenever you like.

Type 'menu' to return to the main menu.
""")


# ------------------------------------------
# SAFETY & EMERGENCIES WELCOME
# ------------------------------------------

def show_safety_welcome():

    print("\n" + "=" * 55)
    print("❤️  PEAKU | SAFETY & EMERGENCIES")
    print("=" * 55)

    print("""
Welcome to Safety & Emergencies!

Your safety matters when exploring the mountains.

You can ask me about:

- Altitude sickness and its symptoms
- Acclimatization
- Trekking safety precautions
- Emergency rescue information
- Emergency contacts available in our resources

I'll help you understand the safety information
provided by Trails Nepal.

You can also ask about treks or packing whenever you like.

Type 'menu' to return to the main menu.
""")


# ------------------------------------------
# PACKING ESSENTIALS WELCOME
# ------------------------------------------

def show_packing_welcome():

    print("\n" + "=" * 55)
    print("🎒  PEAKU | PACKING ESSENTIALS")
    print("=" * 55)

    print("""
Welcome to Packing Essentials! 🎒

Let's get you ready for your trekking adventure!

You can ask me about:

- Essential trekking equipment
- Clothing and footwear
- Personal items
- Items that are good to have
- The complete trekking packing list

I'll help you understand what to pack using
the Trails Nepal packing guide.

You can also ask about treks or safety whenever you like.

Type 'menu' to return to the main menu.
""")


# ------------------------------------------
# EXPLORE TREKS HANDLER
# ------------------------------------------

def handle_explore_treks(
    question: str,
    chunks: list[dict],
    conversation_history: list[dict] | None = None,
) -> str:

    relevant_chunks = retrieve_chunks(
        question,
        chunks,
        top_k=15,
        conversation_history=conversation_history,
    )

    answer = generate_answer(
        question,
        relevant_chunks,
        conversation_history,
        mode=MODE_EXPLORE_TREKS,
    )

    return answer


# ------------------------------------------
# SAFETY & EMERGENCIES HANDLER
# ------------------------------------------

def handle_safety(
    question: str,
    chunks: list[dict],
    conversation_history: list[dict] | None = None,
) -> str:

    relevant_chunks = retrieve_safety_chunks(
        question,
        chunks,
        top_k=8,
        conversation_history=conversation_history,
    )

    answer = generate_answer(
        question,
        relevant_chunks,
        conversation_history,
        mode=MODE_SAFETY,
    )

    return answer


# ------------------------------------------
# PACKING ESSENTIALS HANDLER
# ------------------------------------------

def handle_packing(
    question: str,
    chunks: list[dict],
    conversation_history: list[dict] | None = None,
) -> str:

    relevant_chunks = retrieve_packing_chunks(
        question,
        chunks,
    )

    answer = generate_answer(
        question,
        relevant_chunks,
        conversation_history,
        mode=MODE_PACKING,
    )

    return answer


# ------------------------------------------
# GENERAL QUESTION HANDLER
# ------------------------------------------

def handle_general(
    question: str,
    chunks: list[dict],
    conversation_history: list[dict] | None = None,
) -> str:

    relevant_chunks = retrieve_chunks(
        question,
        chunks,
        top_k=10,
        conversation_history=conversation_history,
    )

    answer = generate_answer(
        question,
        relevant_chunks,
        conversation_history,
        mode=MODE_GENERAL,
    )

    return answer


# ------------------------------------------
# TRIVIA MODE HANDLER
# ------------------------------------------

def run_trivia_mode():

    print("\n" + "=" * 55)
    print("🏔️  PEAKU | PLAY TRIVIA")
    print("=" * 55)

    print("\nWelcome to Peaku Trivia! 🎯")
    print("Get ready for 10 random questions from all categories!")
    print("\nLet's see how well you know the Himalayas!")

    # Load all prepared trivia questions.
    questions = load_questions()

    # Automatically create a mixed quiz of 10 questions.
    session = start_quiz(
        questions=questions,
        num_questions=10,
    )

    print("\n" + "=" * 55)
    print("LET'S BEGIN!")
    print("=" * 55)

    print("\nInstructions:")
    print("- Each quiz contains 10 random questions.")
    print("- Questions are selected from all categories.")
    print("- Choose A, B, C, or D to answer.")
    print("- Type 'menu' anytime to return to the main menu.")

    # Run the quiz.
    while not session["completed"]:

        question = get_current_question(session)

        print("\n" + "-" * 55)

        print(
            f"Question {question['question_number']}"
            f"/{question['total_questions']}"
        )

        print(f"Category: {question['category']}")

        print("\n" + question["question"])

        # Display all four options.
        for option, option_text in question["options"].items():
            print(f"{option}) {option_text}")

        # Get the user's answer.
        while True:

            answer = input(
                "\nYour answer (A/B/C/D): "
            ).strip().upper()

            if answer == "MENU":
                print("\nReturning to the main menu...")
                return

            if answer in ["A", "B", "C", "D"]:
                break

            print("Please enter A, B, C, or D.")

        # Check the submitted answer.
        feedback = submit_answer(
            session,
            answer,
        )

        if feedback["is_correct"]:
            print("\nCorrect! Well done! 🎉")
        else:
            print("\nNot quite! Keep learning! ❤️")

        print(
            "\nCorrect answer:",
            feedback["correct_answer"],
            "-",
            feedback["correct_answer_text"],
        )

        print("\n💡 Cool Fact:", feedback["explanation"])

        print(
            "\nCurrent score:",
            f"{feedback['current_score']}/"
            f"{feedback['question_number']}",
        )

        # Move to the next question.
        next_question(session)

    # Generate final quiz results.
    summary = get_quiz_summary(session)

    print("\n" + "=" * 55)
    print("QUIZ COMPLETED!")
    print("=" * 55)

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

    print("\nThanks for playing Peaku Trivia! 🏔️")


# ------------------------------------------
# REQUEST REJECTION RESPONSES
# ------------------------------------------

def get_rejection_response(reason: str) -> str:

    """Return a friendly response for unsupported questions."""

    if reason == "unsupported_task":

        return (
            "I can help you with Trails Nepal trekking information, "
            "but I can't create emails, songs, stories, or other "
            "written content. ❤️"
        )

    return (
        "I'm Peaku, your Trails Nepal trekking companion! 🏔️\n\n"
        "I can help you explore treks, itineraries, costs, "
        "packing essentials, trekking safety and emergencies."
    )


# ------------------------------------------
# MAIN APPLICATION
# ------------------------------------------

def main():

    # Load the existing embedded knowledge base.
    project_dir = Path(__file__).parent
    chunks_path = project_dir / "data" / "embedded_chunks.pkl"

    with open(chunks_path, "rb") as file:
        chunks = pickle.load(file)

    # One shared history across all RAG modes.
    conversation_history = []

    active_mode = MODE_MAIN_MENU

    show_main_menu()

    while True:

        question = input("\nYou: ").strip()

        if not question:
            continue

        # ----------------------------------
        # EXIT CHATBOT
        # ----------------------------------

        if question.lower() == "exit":

            print(
                "\nPeaku: It was lovely chatting with you! "
                "Take care and happy trekking! 🏔️\n"
            )

            break

        # ----------------------------------
        # MAIN MENU ROUTING
        # ----------------------------------

        if active_mode == MODE_MAIN_MENU:

            if question == "1":

                active_mode = MODE_EXPLORE_TREKS
                show_explore_welcome()
                continue

            elif question == "2":

                active_mode = MODE_SAFETY
                show_safety_welcome()
                continue

            elif question == "3":

                active_mode = MODE_PACKING
                show_packing_welcome()
                continue

            elif question == "4":

                active_mode = MODE_TRIVIA

                try:
                    run_trivia_mode()

                except Exception as error:

                    print(
                        "\nPeaku: Sorry, something went wrong "
                        "while starting Trivia. ❤️"
                    )

                    print(f"Error: {error}")

                active_mode = MODE_MAIN_MENU
                show_main_menu()
                continue

        # ----------------------------------
        # RETURN TO MAIN MENU
        # ----------------------------------

        if question.lower() in ["menu", "back"]:

            active_mode = MODE_MAIN_MENU

            show_main_menu()
            continue

          # SPELLING CORRECTION
        question = correct_spelling(question)

        # ----------------------------------
        # REQUEST GUARD
        # ----------------------------------

        request_result = check_request(
            question,
            chunks,
            conversation_history,
        )

        # ----------------------------------
        # HANDLE REJECTED REQUESTS
        # ----------------------------------

        if not request_result["allowed"]:

            answer = get_rejection_response(
                request_result["reason"]
            )

            print(f"\nPeaku: {answer}\n")

            conversation_history.append({
                "role": "user",
                "content": question,
            })

            conversation_history.append({
                "role": "assistant",
                "content": answer,
            })

            continue

        # ----------------------------------
        # USE THE MODE DETECTED BY THE GUARD
        # ----------------------------------

        question_mode = request_result["mode"]

        # ----------------------------------
        # PROCESS QUESTION USING ITS TOPIC
        # ----------------------------------

        try:

            if question_mode == MODE_EXPLORE_TREKS:

                answer = handle_explore_treks(
                    question,
                    chunks,
                    conversation_history,
                )

            elif question_mode == MODE_SAFETY:

                answer = handle_safety(
                    question,
                    chunks,
                    conversation_history,
                )

            elif question_mode == MODE_PACKING:

                answer = handle_packing(
                    question,
                    chunks,
                    conversation_history,
                )

            else:

                answer = handle_general(
                    question,
                    chunks,
                    conversation_history,
                )

            print(f"\nPeaku: {answer}\n")

            # Save the conversation for future follow-ups.
            conversation_history.append({
                "role": "user",
                "content": question,
            })

            conversation_history.append({
                "role": "assistant",
                "content": answer,
            })

        except Exception as error:

            print(
                "\nPeaku: I'm having a little trouble "
                "finding that information. Please try again. ❤️"
            )

            print(f"Error: {error}")


# ------------------------------------------
# RUN APPLICATION
# ------------------------------------------

if __name__ == "__main__":
    main()
    