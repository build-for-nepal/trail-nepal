import os
import re
import json
import unicodedata
from pathlib import Path

import numpy as np
from dotenv import load_dotenv
from google import genai


# ============================================================
# 1. ENVIRONMENT AND CONFIGURATION
# ============================================================

load_dotenv()

api_key = os.getenv("GEMINI_API_KEY")

if not api_key:
    raise ValueError("GEMINI_API_KEY not found in .env")

client = genai.Client(api_key=api_key)

EMBEDDING_MODEL = "gemini-embedding-001"
CHAT_MODEL = "gemini-3.5-flash-lite"

PROJECT_ROOT = Path(__file__).resolve().parent.parent

CATALOGUE_PATH = (
    PROJECT_ROOT / "data" / "experience_catalogue.json"
)


# ============================================================
# 2. LOAD EXPERIENCE CATALOGUE
# ============================================================

if not CATALOGUE_PATH.exists():
    raise FileNotFoundError(
        f"Experience catalogue not found: {CATALOGUE_PATH}"
    )

with open(CATALOGUE_PATH, "r", encoding="utf-8") as file:
    EXPERIENCE_CATALOGUE = json.load(file)

if not isinstance(EXPERIENCE_CATALOGUE, dict):
    raise ValueError(
        "experience_catalogue.json must contain a JSON object."
    )


# ============================================================
# 3. QUESTION REWRITING
# ============================================================

def rewrite_question(
    question: str,
    conversation_history: list[dict] | None = None,
) -> str:
    """Rewrite a follow-up as a standalone search query."""

    if not conversation_history:
        return question

    history = "\n".join(
        f"{message['role']}: {message['content']}"
        for message in conversation_history[-6:]
    )

    prompt = f"""
Rewrite the latest user message as a standalone search query
for a trekking information database.

Use conversation history to resolve follow-up references.
Preserve all experience names and requested facts.
Do not answer the question.
If the latest message is already clear, keep its meaning unchanged.

Conversation:
{history}

Latest user message:
{question}

Standalone search query:
"""

    try:
        response = client.models.generate_content(
            model=CHAT_MODEL,
            contents=prompt,
        )

        if response.text:
            return response.text.strip()

    except Exception:
        pass

    return question


# ============================================================
# 4. EMBEDDINGS AND SIMILARITY
# ============================================================

def get_query_embedding(question: str) -> np.ndarray:
    """Create an embedding for the search query."""

    response = client.models.embed_content(
        model=EMBEDDING_MODEL,
        contents=question,
    )

    return np.array(
        response.embeddings[0].values,
        dtype=float,
    )


def cosine_similarity(
    vector_a: np.ndarray,
    vector_b: np.ndarray,
) -> float:
    """Calculate cosine similarity between two vectors."""

    denominator = (
        np.linalg.norm(vector_a) * np.linalg.norm(vector_b)
    )

    if denominator == 0:
        return 0.0

    return float(np.dot(vector_a, vector_b) / denominator)


# ============================================================
# 5. TEXT NORMALIZATION
# ============================================================

def normalize_text(text: str) -> str:
    """Normalize text for comparing experience names."""

    text = unicodedata.normalize("NFKC", text.lower())
    text = re.sub(r"[^\w\s]", " ", text)

    return " ".join(text.split())

# ============================================================
# 6. EXPERIENCE ALIAS GENERATION
# ============================================================

GENERIC_EXPERIENCE_WORDS = {
    "trek",
    "treks",
    "trekking",
    "tour",
    "tours",
    "valley",
    "hill",
    "lake",
    "national",
    "park",
    "making",
    "experience",
    "experiences",
}


def build_experience_aliases():
    """
    Automatically create searchable names from catalogue titles.

    Example:
        Mardi Himal Trek
        -> mardi himal trek
        -> mardi himal
        -> mardi

    Ambiguous aliases are handled during matching.
    """

    alias_map = {}

    for official_name in EXPERIENCE_CATALOGUE:

        normalized_name = normalize_text(official_name)

        base_name = re.sub(
            r"\b(trek|treks|tour|tours)\b",
            " ",
            normalized_name,
        )

        base_name = " ".join(base_name.split())

        possible_aliases = {
            normalized_name,
            base_name,
        }

        # Add distinctive individual words.
        for word in base_name.split():

            if (
                len(word) >= 4
                and word not in GENERIC_EXPERIENCE_WORDS
            ):
                possible_aliases.add(word)

        for alias in possible_aliases:

            if alias:
                alias_map.setdefault(alias, set()).add(
                    official_name
                )

    # Add commonly used aliases for EBC Trek.
    if "EBC Trek" in EXPERIENCE_CATALOGUE:

        ebc_aliases = [
            "everest",
            "everest base camp",
            "everest base camp trek",
            "ebc",
            "ebc trek",
        ]

        for alias in ebc_aliases:

            normalized_alias = normalize_text(alias)

            alias_map.setdefault(
                normalized_alias,
                set(),
            ).add("EBC Trek")

    return alias_map


EXPERIENCE_ALIASES = build_experience_aliases()



# ============================================================
# 7. EXPERIENCE NAME DETECTION
# ============================================================

def find_experiences_in_question(
    question: str,
) -> list[str]:
    """
    Find catalogue experiences mentioned in a question.

    Only uniquely identifiable aliases are accepted.
    """

    normalized_question = normalize_text(question)

    matches = set()

    # Check longer aliases before shorter aliases.
    sorted_aliases = sorted(
        EXPERIENCE_ALIASES.items(),
        key=lambda item: len(item[0]),
        reverse=True,
    )

    for alias, official_names in sorted_aliases:

        if not alias:
            continue

        # Ignore aliases shared by multiple experiences.
        if len(official_names) != 1:
            continue

        pattern = (
            r"(?<!\w)"
            + re.escape(alias)
            + r"(?!\w)"
        )

        if re.search(pattern, normalized_question):
            matches.update(official_names)

    return sorted(matches)


def find_trek_names_in_question(
    question: str,
    trek_names: set[str] | None = None,
) -> list[str]:
    """
    Compatibility wrapper for older code.

    Experience recognition now comes from the catalogue.
    """

    return find_experiences_in_question(question)


def find_exact_treks(
    question: str,
    itinerary_chunks: list[dict] | None = None,
) -> list[str]:
    """Find experiences using catalogue-based recognition."""

    return find_experiences_in_question(question)


# ============================================================
# 8. QUESTION MODE DETECTION
# ============================================================

def detect_question_mode(
    question: str,
    chunks: list[dict],
    active_mode: str | None = None,
) -> str:
    """
    Identify the topic of the user's actual question.

    Returns:
        explore_treks
        safety_emergencies
        packing_essentials
        general
    """

    question = normalize_text(question)

    # --------------------------------------------------------
    # 1. SAFETY AND EMERGENCY DETECTION
    # --------------------------------------------------------

    safety_keywords = [
        "safety",
        "altitude sickness",
        "altitude illness",
        "acclimatization",
        "acclimatisation",
        "ams",
        "hace",
        "hape",
        "symptoms",
        "emergency",
        "rescue",
        "helicopter",
        "hospital",
        "first aid",
        "injury",
        "thunderstorm",
        "lightning",
        "untreated water",
        "lost",
        "separated from the group",
        "sick",
        "sickness",
        "safety",
    ]

    if any(
        keyword in question
        for keyword in safety_keywords
    ):
        return "safety_emergencies"

    # --------------------------------------------------------
    # 2. PACKING DETECTION
    # --------------------------------------------------------

    packing_keywords = [
        "packing",
        "pack",
        "packing list",
        "checklist",
        "what to bring",
        "what should i bring",
        "what should i carry",
        "what should i take",
        "gear",
        "equipment",
        "backpack",
        "sleeping bag",
        "trekking boots",
        "clothing",
        "clothes",
        "essentials",
        "good to have",
        "packing essentials",
    ]

    if any(
        keyword in question
        for keyword in packing_keywords
    ):
        return "packing_essentials"

    # --------------------------------------------------------
    # 3. EXPERIENCE DETECTION USING THE CATALOGUE
    # --------------------------------------------------------

    if find_experiences_in_question(question):
        return "explore_treks"

    # --------------------------------------------------------
    # 4. GENERAL TREKKING QUESTIONS
    # --------------------------------------------------------

    trek_keywords = [
        "trek",
        "trekking",
        "itinerary",
        "route",
        "destination",
        "difficulty",
        "duration",
        "how many days",
        "distance",
        "daily cost",
        "daily costs",
        "total cost",
        "cost breakdown",
        "cost per day",
        "cost of",
        "how much does",
        "how much will",
        "accommodation",
        "transportation",
        "best time to visit",
        "best season",
        "elevation",
        "day to day cost",
        "day-to-day cost",
        "day to day costs",
        "day-to-day costs",
        "daily expenses",
        "costs by day",
        "expenses by day",
        "per-day cost",
        "per day cost",
    ]

    if any(
        keyword in question
        for keyword in trek_keywords
    ):
        return "explore_treks"

    # --------------------------------------------------------
    # 5. ACTIVE MODE AS A DEFAULT
    # --------------------------------------------------------

    if active_mode in {
        "explore_treks",
        "safety_emergencies",
        "packing_essentials",
    }:
        return active_mode

    return "general"


# ============================================================
# 9. ITINERARY QUESTION DETECTION
# ============================================================

def is_complete_itinerary_question(
    question: str,
) -> bool:
    """Detect requests needing complete itinerary information."""

    question = question.lower()

    keywords = [
        "day by day",
        "day-by-day",
        "each day",
        "every day",
        "all days",
        "daily cost",
        "daily costs",
        "complete cost",
        "complete costs",
        "all costs",
        "cost breakdown",
        "breakdown of cost",
        "total cost per day",
        "cost per day",
        "accommodation cost",
        "accommodation costs",
        "accommodation breakdown",
        "meal cost",
        "meal costs",
        "transport cost",
        "transport costs",
        "trek cost",
        "trekking cost",
        "full itinerary",
        "complete itinerary",
        "day to day cost",
        "day-to-day cost",
        "day to day costs",
        "day-to-day costs",
        "daily expenses",
        "expenses by day",
        "costs by day",
    ]

    return any(
        keyword in question
        for keyword in keywords
    )


# ============================================================
# 10. EXPERIENCE CHUNK RETRIEVAL
# ============================================================

def retrieve_experience_chunks(
    question: str,
    chunks: list[dict],
) -> list[dict]:
    """
    Retrieve chunks belonging to experiences identified
    through experience_catalogue.json.

    The catalogue stores the original chunk indices.
    """

    experience_names = find_experiences_in_question(
        question
    )

    if not experience_names:
        return []

    selected_indices = set()

    for experience_name in experience_names:

        details = EXPERIENCE_CATALOGUE.get(
            experience_name,
            {},
        )

        chunk_indices = details.get("chunks", [])

        for index in chunk_indices:

            if (
                isinstance(index, int)
                and 0 <= index < len(chunks)
            ):
                selected_indices.add(index)

    return [
        chunks[index]
        for index in sorted(selected_indices)
    ]


# ============================================================
# 11. ITINERARY RETRIEVAL
# ============================================================

def retrieve_itinerary_chunks(
    question: str,
    chunks: list[dict],
) -> list[dict]:
    """
    Retrieve all chunks belonging to a named experience.

    Uses catalogue indices instead of relying on chunk metadata.
    """

    return retrieve_experience_chunks(
        question,
        chunks,
    )


# ============================================================
# 12. GENERAL SEMANTIC RETRIEVAL
# ============================================================

def retrieve_chunks(
    question: str,
    chunks: list[dict],
    top_k: int = 3,
    conversation_history: list[dict] | None = None,
) -> list[dict]:
    """
    Retrieve experience-specific information using the catalogue.

    For unrelated or general questions, use semantic retrieval.
    """

    if not chunks or top_k <= 0:
        return []

    search_question = rewrite_question(
        question,
        conversation_history,
    )

    # --------------------------------------------------------
    # 1. DIRECT EXPERIENCE RETRIEVAL
    # --------------------------------------------------------

    experience_chunks = retrieve_experience_chunks(
        search_question,
        chunks,
    )

    if experience_chunks:
        return experience_chunks

    # --------------------------------------------------------
    # 2. COMPLETE ITINERARY RETRIEVAL
    # --------------------------------------------------------

    if is_complete_itinerary_question(search_question):

        itinerary_chunks = retrieve_itinerary_chunks(
            search_question,
            chunks,
        )

        if itinerary_chunks:
            return itinerary_chunks

    # --------------------------------------------------------
    # 3. NORMAL SEMANTIC RETRIEVAL
    # --------------------------------------------------------

    query_embedding = get_query_embedding(
        search_question
    )

    scored_candidates = []

    for chunk in chunks:

        embedding = chunk.get("embedding")

        if embedding is None:
            continue

        similarity = cosine_similarity(
            query_embedding,
            np.array(embedding, dtype=float),
        )

        scored_candidates.append(
            (similarity, chunk)
        )

    scored_candidates.sort(
        key=lambda item: item[0],
        reverse=True,
    )

    return [
        chunk
        for _, chunk in scored_candidates[:top_k]
    ]


# ============================================================
# 13. SAFETY RETRIEVAL
# ============================================================

def retrieve_safety_chunks(
    question: str,
    chunks: list[dict],
    top_k: int = 8,
    conversation_history: list[dict] | None = None,
) -> list[dict]:
    """
    Retrieve information related to trekking safety
    and emergencies.
    """

    if not chunks or top_k <= 0:
        return []

    search_question = rewrite_question(
        question,
        conversation_history,
    )

    safety_pages = {
        187, 212, 230, 244,
        270, 271, 272, 273,
    }

    safety_keywords = [
        "altitude sickness",
        "altitude illness",
        "altitude & safety",
        "acclimatization",
        "acclimatisation",
        "high altitude",
        "hace",
        "hape",
        "altitude symptoms",
        "emergency rescue",
        "emergency contact",
        "helicopter rescue",
        "hospital",
        "first aid",
        "untreated water",
        "thunderstorm",
        "lightning",
        "separated from the group",
        "pack animals",
    ]

    safety_candidates = []

    for chunk in chunks:

        if chunk.get("source") != "Trails Nepal Document.pdf":
            continue

        text = chunk.get("text", "").lower()

        contains_safety_keyword = any(
            keyword in text
            for keyword in safety_keywords
        )

        try:
            page = int(chunk.get("page", -1))
        except (TypeError, ValueError):
            page = -1

        is_known_safety_page = page in safety_pages

        if contains_safety_keyword or is_known_safety_page:
            safety_candidates.append(chunk)

    if not safety_candidates:
        return []

    query_embedding = get_query_embedding(
        search_question
    )

    scored_candidates = []

    for chunk in safety_candidates:

        embedding = chunk.get("embedding")

        if embedding is None:
            continue

        similarity = cosine_similarity(
            query_embedding,
            np.array(embedding, dtype=float),
        )

        scored_candidates.append(
            (similarity, chunk)
        )

    scored_candidates.sort(
        key=lambda item: item[0],
        reverse=True,
    )

    return [
        chunk
        for _, chunk in scored_candidates[:top_k]
    ]


# ============================================================
# 14. PACKING RETRIEVAL
# ============================================================

def retrieve_packing_chunks(
    question: str,
    chunks: list[dict],
) -> list[dict]:
    """
    Retrieve all chunks from the dedicated trekking
    packing PDF.
    """

    packing_chunks = [
        chunk
        for chunk in chunks
        if chunk.get("source") == "Trekking Packing List.pdf"
    ]

    packing_chunks.sort(
        key=lambda chunk: chunk.get("page", 0)
    )

    return packing_chunks