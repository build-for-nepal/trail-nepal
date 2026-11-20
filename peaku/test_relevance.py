import pickle
from pathlib import Path
import numpy as np

from src.retrieval import (
    get_query_embedding,
    cosine_similarity,
)

# Load existing embedded knowledge base.
project_dir = Path(__file__).parent
chunks_path = project_dir / "data" / "embedded_chunks.pkl"

with open(chunks_path, "rb") as file:
    chunks = pickle.load(file)


test_questions = [
    "Tell me about Manaslu",
    "What is the cost of Everest Base Camp?",
    "What should I pack for trekking?",
    "What are the symptoms of altitude sickness?",
    "What is Nepal?",
    "What is Python?",
    "Write a trekking song",
    "Write me an email",
    "Write an email to a trekking agency",
    "Explain programming languages",
]


for question in test_questions:

    print("\n" + "=" * 65)
    print(f"QUESTION: {question}")
    print("=" * 65)

    query_embedding = get_query_embedding(question)

    scores = []

    for chunk in chunks:

        embedding = chunk.get("embedding")

        if embedding is None:
            continue

        similarity = cosine_similarity(
            query_embedding,
            np.array(embedding, dtype=float),
        )

        scores.append((similarity, chunk))

    scores.sort(
        key=lambda item: item[0],
        reverse=True,
    )

    print("\nTOP 3 RETRIEVED CHUNKS:\n")

    for score, chunk in scores[:3]:

        print(f"Similarity: {score:.4f}")
        print(f"Source: {chunk.get('source')}")
        print(f"Trek: {chunk.get('trek')}")
        print(f"Page: {chunk.get('page')}")

        print(
            "Text:",
            chunk.get("text", "")[:250].replace("\n", " ")
        )

        print("-" * 50)
        