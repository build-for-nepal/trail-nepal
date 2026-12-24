import pickle

from src.chat_service import process_chat_message


def main():

    # Load the existing knowledge base.
    with open("data/embedded_chunks.pkl", "rb") as file:
        chunks = pickle.load(file)

    # Start a new conversation.
    conversation_history = []

    # Send a question to the chatbot.
    result = process_chat_message(
        "Tell me about Everest Base Camp trek",
        chunks,
        conversation_history,
    )

    # Display the chatbot response.
    print("\n--- CHATBOT RESPONSE ---")
    print(result["answer"])

    print("\n--- PROCESSING DETAILS ---")
    print("Mode:", result["mode"])
    print("Allowed:", result["allowed"])
    print("Corrected question:", result["corrected_question"])

    print("\n--- CONVERSATION HISTORY ---")
    print(result["conversation_history"])


if __name__ == "__main__":
    main()
    