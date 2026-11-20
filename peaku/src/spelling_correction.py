
import json
import language_tool_python

from src.answer_generation import client, CHAT_MODEL


# Initialize LanguageTool once.
tool = language_tool_python.LanguageTool("en-US")


# Valid trekking and geographical names.
KNOWN_TREKKING_TERMS = {
    "Everest",
    "Annapurna",
    "Langtang",
    "Manaslu",
    "Makalu",
    "Kanchenjunga",
    "Dhaulagiri",
    "Gokyo",
    "Lobuche",
    "Phakding",
    "Namche",
    "Lukla",
    "Pokhara",
    "Kathmandu",
}


def correct_spelling(text: str) -> str:

    # Step 1: Handle empty input.
    if not text or not text.strip():
        return text

    # Step 2: Detect possible spelling mistakes.
    # Ignore valid trekking and geographical names.
    matches = [
        match
        for match in tool.check(text)
        if match.matched_text not in KNOWN_TREKKING_TERMS
    ]

    # No detected issues: return the original message.
    if not matches:
        return text

    # Step 3: Collect detected errors and suggestions.
    issues = []

    for match in matches:
        issues.append({
            "word": match.matched_text,
            "suggestions": match.replacements[:8],
        })

    # Step 4: Ask Gemini to understand the context.
    prompt = f"""
You are a spelling correction component.

Correct only genuine spelling and typing mistakes.

Rules:
- Understand the complete sentence.
- Use context to choose the correct spelling.
- Preserve the original meaning.
- Do not rewrite or answer the question.
- Preserve capitalization and punctuation.
- Do not change valid place names or trekking terms.
- If uncertain, leave the wording unchanged.
- Return ONLY the corrected message.
- Do not add quotation marks around the corrected message.

Possible spelling errors:
{json.dumps(issues)}

Original message:
{json.dumps(text)}

Corrected message:
"""

    # Step 5: Generate the correction using Gemini.
    try:
        response = client.models.generate_content(
            model=CHAT_MODEL,
            contents=prompt,
            config={
                "max_output_tokens": 256,
            },
        )

        if response.text and response.text.strip():

            corrected_text = response.text.strip()

            # Remove surrounding quotation marks if Gemini adds them.
            if (
                len(corrected_text) >= 2
                and corrected_text[0] == corrected_text[-1]
                and corrected_text[0] in ('"', "'")
            ):
                corrected_text = corrected_text[1:-1].strip()

            return corrected_text

    except Exception as error:
        print("Spelling correction failed:", error)

    # Step 6: Preserve the original if Gemini fails.
    return text

