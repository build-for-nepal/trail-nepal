
import re

from src.retrieval import detect_question_mode


# Requests Peaku must not perform, even when they mention trekking.
BLOCKED_OUTPUTS = [
    "email",
    "e-mail",
    "letter",
    "song",
    "poem",
    "poetry",
    "story",
    "fiction",
    "caption",
    "social media post",
    "essay",
    "speech",
    "homework",
    "assignment",
    "programming code",
    "source code",
    "script",
]

WRITING_ACTIONS = [
    "write",
    "draft",
    "compose",
    "generate",
    "create",
    "make",
]

# These phrases help identify requests such as:
# "Can you help me with an email?"
# "I need an email for a trekking agency."
WRITING_REQUEST_PHRASES = [
    "help me with",
    "help me write",
    "help me draft",
    "can you write",
    "could you write",
    "can you create",
    "could you create",
    "i need an",
    "i need a",
    "please write",
    "please draft",
]

# A new message matching one of these patterns may depend on
# the immediately preceding user request.
FOLLOW_UP_PATTERNS = [
    r"^(and\s+)?what about\b",
    r"^(and\s+)?how about\b",
    r"^(and\s+)?what is its\b",
    r"^(and\s+)?what are its\b",
    r"^(and\s+)?tell me more\b",
    r"^(and\s+)?explain more\b",
    r"^(and\s+)?make it\b",
    r"^(and\s+)?change it\b",
    r"^(and\s+)?shorten it\b",
    r"^(and\s+)?expand it\b",
    r"^(and\s+)?do that\b",
    r"^(and\s+)?write it\b",
    r"^(and\s+)?make that\b",
    r"^(and\s+)?please do\b",
    r"^(yes|okay|ok|sure|please)\b",
    r"^(it|that|this)\b",
     r"^(and\s+)?(the\s+)?day[\s-]+to[\s-]+day\s+(cost|costs|expense|expenses|breakdown)\b",
    r"^(and\s+)?(the\s+)?daily\s+(cost|costs|expense|expenses|breakdown)\b",
    r"^(and\s+)?(the\s+)?cost\s+breakdown\b",
    r"^(and\s+)?(the\s+)?costs?\s+by\s+day\b",
    r"^(and\s+)?(the\s+)?per[\s-]?day\s+costs?\b",
]


def get_last_user_message(conversation_history=None):
    """Return only the most recent previous user message."""

    if not conversation_history:
        return ""

    for message in reversed(conversation_history):
        if message.get("role") == "user":
            return message.get("content", "")

    return ""


def is_follow_up_message(question):
    """Check whether the current message depends on earlier context."""

    normalized = question.lower().strip()

    return any(
        re.search(pattern, normalized)
        for pattern in FOLLOW_UP_PATTERNS
    )


def contains_blocked_writing_request(text):
    """Detect requests to create unsupported written content."""

    normalized = text.lower().strip()

    has_blocked_output = any(
        re.search(
            rf"\b{re.escape(output)}\b",
            normalized,
        )
        for output in BLOCKED_OUTPUTS
    )

    if not has_blocked_output:
        return False

    has_writing_action = any(
        re.search(
            rf"\b{re.escape(action)}\b",
            normalized,
        )
        for action in WRITING_ACTIONS
    )

    has_writing_phrase = any(
        phrase in normalized
        for phrase in WRITING_REQUEST_PHRASES
    )

    return has_writing_action or has_writing_phrase


def is_blocked_request(question, conversation_history=None):
    """
    Reject unsupported writing requests.

    Old requests only affect the current message when it appears
    to be a follow-up to the immediately preceding user request.
    """

    # First check the current message on its own.
    if contains_blocked_writing_request(question):
        return True

    # Do not carry old writing requests into a new question.
    if not is_follow_up_message(question):
        return False

    previous_user_message = get_last_user_message(
        conversation_history
    )

    # Only inherit the previous request if it was itself blocked.
    return contains_blocked_writing_request(
        previous_user_message
    )


def check_request(question, chunks, conversation_history=None):
    """
    Decide whether Peaku should handle a request.

    Returns:
        allowed: Whether the request is within Peaku's purpose.
        mode: The appropriate mode for routing.
        reason: Why the request was accepted or rejected.
    """

    # 1. Reject unsupported writing requests.
    if is_blocked_request(question, conversation_history):
        return {
            "allowed": False,
            "mode": None,
            "reason": "unsupported_task",
        }

    # 2. Use previous context only for likely follow-up questions.
    question_for_classification = question

    if is_follow_up_message(question):
        previous_user_message = get_last_user_message(
            conversation_history
        )

        if previous_user_message:
            question_for_classification = (
                f"{previous_user_message} {question}"
            )
    # 3. Detect the actual topic.
    # Do not use active_mode to make unrelated requests acceptable.
    detected_mode = detect_question_mode(
        question_for_classification,
        chunks,
        active_mode=None,
    )

    # 4. Reject questions outside Peaku's purpose.
    if detected_mode == "general":
        return {
            "allowed": False,
            "mode": None,
            "reason": "outside_scope",
        }

    return {
        "allowed": True,
        "mode": detected_mode,
        "reason": "in_scope",
    }
