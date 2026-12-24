from src.spelling_correction import correct_spelling


test_sentences = [
    # Genuine spelling mistakes
    "Tell me about everst base camp",
    "What shud I pack for trekking?",
    "I want to visit annapurna",
    "What is the wheather like in Nepal?",

    # Already correct sentences
    "Tell me about Everest Base Camp.",
    "What should I pack for trekking?",
    "How difficult is the Annapurna Circuit?",

    # Trekking terminology
    "Tell me about Langtang Valley.",
    "I want to trek in Manaslu.",

    # Empty input
    "",
    "   ",
]


for sentence in test_sentences:

    corrected = correct_spelling(sentence)

    print("\nOriginal:  ", repr(sentence))
    print("Corrected: ", repr(corrected))
    