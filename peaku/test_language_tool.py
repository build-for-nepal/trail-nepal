from src.spelling_correction import tool

sentences = [
    "Tell me about Langtang Valley.",
    "I want to trek in Manaslu.",
]

for sentence in sentences:
    print("\nSentence:", sentence)

    matches = tool.check(sentence)

    for match in matches:
        print("Flagged text:", match.matched_text)
        print("Rule ID:", match.rule_id)
        print("Message:", match.message)
        print("Suggestions:", match.replacements)