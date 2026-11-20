
import pickle
from pathlib import Path

from src.retrieval import find_exact_treks

project_dir = Path(__file__).parent
chunks_path = project_dir / "data" / "embedded_chunks.pkl"

with open(chunks_path, "rb") as file:
    chunks = pickle.load(file)

itinerary_chunks = [
    chunk for chunk in chunks
    if chunk.get("type") == "itinerary_day"
]

trek_names = sorted({
    chunk.get("trek")
    for chunk in itinerary_chunks
    if chunk.get("trek")
})

print("Total itinerary chunks:", len(itinerary_chunks))
print("\nTrek names found in metadata:")

for name in trek_names:
    print("-", name)

question = "What is the cost of Everest Base Camp?"

print("\nExact trek matching test:")
print(find_exact_treks(question, itinerary_chunks))

