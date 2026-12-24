
import pickle
import time
import json
from pathlib import Path

from dotenv import load_dotenv
from google import genai

load_dotenv()

api_key = __import__("os").getenv("GEMINI_API_KEY")

if not api_key:
    raise ValueError("GEMINI_API_KEY not found in .env")

client = genai.Client(api_key=api_key)

EMBEDDING_MODEL = "gemini-embedding-001"


def get_chunk_key(chunk: dict) -> str:
    """
    Identify a chunk using its original text and document location.
    New metadata fields do not affect embedding reuse.
    """
    chunk_data = {
        "text": chunk.get("text", ""),
        "page": chunk.get("page"),
        "source": chunk.get("source"),
    }

    return json.dumps(
        chunk_data,
        sort_keys=True,
        ensure_ascii=False,
    )



def create_embeddings(
    chunks: list[dict],
    checkpoint_path: str | Path,
) -> list[dict]:
    """Create embeddings while reusing matching saved embeddings."""

    checkpoint_path = Path(checkpoint_path)
    checkpoint_path.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    saved_chunks = []

    # Load previously saved embeddings.
    if checkpoint_path.exists():
        try:
            with open(checkpoint_path, "rb") as file:
                saved_chunks = pickle.load(file)

            print(
                f"Loaded {len(saved_chunks)} saved chunks "
                "from checkpoint."
            )

        except (pickle.PickleError, EOFError, OSError) as error:
            print(f"Could not load checkpoint: {error}")
            saved_chunks = []

    # Index saved embeddings using their complete chunk metadata.
    saved_embeddings = {}

    for saved in saved_chunks:
        if "embedding" not in saved:
            continue

        key = get_chunk_key(saved)

        saved_embeddings.setdefault(key, []).append(
            saved["embedding"]
        )

    # Reuse matching embeddings.
    reused = 0
    pending = []

    for chunk in chunks:
        key = get_chunk_key(chunk)

        if saved_embeddings.get(key):
            chunk["embedding"] = saved_embeddings[key].pop(0)
            reused += 1
        else:
            chunk.pop("embedding", None)
            pending.append(chunk)

    print(f"Reused embeddings: {reused}")
    print(f"New embeddings required: {len(pending)}")

    batch_size = 20

    # Embed only records without an existing matching embedding.
    for start in range(0, len(pending), batch_size):
        batch = pending[start:start + batch_size]

        print(
            f"\nEmbedding batch "
            f"{start // batch_size + 1}: "
            f"{len(batch)} chunks"
        )

        result = client.models.embed_content(
            model=EMBEDDING_MODEL,
            contents=[chunk["text"] for chunk in batch],
        )

        for chunk, embedding in zip(batch, result.embeddings):
            chunk["embedding"] = embedding.values

        # Save all current chunks after each successful batch.
        with open(checkpoint_path, "wb") as file:
            pickle.dump(chunks, file)

        completed = sum(
            "embedding" in chunk
            for chunk in chunks
        )

        print(
            f"Embedded or reused {completed} "
            f"of {len(chunks)} chunks."
        )

        if start + batch_size < len(pending):
            time.sleep(30)

    # Save the final result, including when no new API calls were needed.
    with open(checkpoint_path, "wb") as file:
        pickle.dump(chunks, file)

    print("\nEmbedding process completed.")

    return chunks

