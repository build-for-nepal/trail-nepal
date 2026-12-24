from src.retrieval import (
    retrieve_chunks,
    retrieve_safety_chunks,
    retrieve_packing_chunks,
)
from src.spelling_correction import correct_spelling
from src.request_guard import check_request

from src.answer_generation import generate_answer

# ------------------------------------------
# MODE IDENTIFIERS
# ------------------------------------------

MODE_EXPLORE_TREKS = "explore_treks"
MODE_SAFETY = "safety_emergencies"
MODE_PACKING = "packing_essentials"
MODE_GENERAL = "general"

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

def process_chat_message(
    question: str,
    chunks: list[dict],
    conversation_history: list[dict] | None = None,
) -> dict:

    # Start with an empty conversation if no history is provided.
    if conversation_history is None:
        conversation_history = []

    # Correct spelling mistakes before processing the question.
    corrected_question = correct_spelling(question)

    # Check whether the question is supported by our chatbot.
    request_result = check_request(
        corrected_question,
        chunks,
        conversation_history,
    )

    # Handle questions that are outside the chatbot's scope.
    if not request_result["allowed"]:
        answer = get_rejection_response(request_result["reason"])
        mode = None

    else:
        # Identify which chatbot mode should handle the question.
        mode = request_result["mode"]

        if mode == MODE_EXPLORE_TREKS:
            answer = handle_explore_treks(
                corrected_question,
                chunks,
                conversation_history,
            )

        elif mode == MODE_SAFETY:
            answer = handle_safety(
                corrected_question,
                chunks,
                conversation_history,
            )

        elif mode == MODE_PACKING:
            answer = handle_packing(
                corrected_question,
                chunks,
                conversation_history,
            )

        else:
            answer = handle_general(
                corrected_question,
                chunks,
                conversation_history,
            )

    # Save the question and answer to the conversation history.
    conversation_history.append({
        "role": "user",
        "content": corrected_question,
    })

    conversation_history.append({
        "role": "assistant",
        "content": answer,
    })

    # Return the result in a structured format.
    return {
        "answer": answer,
        "mode": mode,
        "corrected_question": corrected_question,
        "allowed": request_result["allowed"],
        "conversation_history": conversation_history,
    }




