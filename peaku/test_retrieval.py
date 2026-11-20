import pickle
from pathlib import Path

from src.retrieval import retrieve_chunks

project_dir = Path(__file__).parent
chunks_path = project_dir / "data" / "embedded_chunks.pkl"

with open(chunks_path, "rb") as file:
    chunks = pickle.load(file)

question = "What information does the document provide about trek duration, difficulty, and altitude?"

results = retrieve_chunks(question, chunks, top_k=3)

print(f"\nQuestion: {question}\n")

for i, chunk in enumerate(results, start=1):
    print(f"Result {i} | PDF page {chunk['page']}")
    print(chunk["text"][:500])
    print("-" * 40)