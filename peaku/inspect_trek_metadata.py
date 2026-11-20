
import pickle
from collections import Counter

FILE_PATH = "data/embedded_chunks.pkl"

with open(FILE_PATH, "rb") as file:
    chunks = pickle.load(file)

print("\n========== KNOWLEDGE BASE INSPECTION ==========")

print("Data type:", type(chunks))
print("Total chunks:", len(chunks))

if not isinstance(chunks, list):
    print("Expected a list of chunks. Let's inspect the structure:")
    print(chunks.keys() if isinstance(chunks, dict) else chunks)
    raise SystemExit

if not chunks:
    print("No chunks found.")
    raise SystemExit

print("\n========== FIRST CHUNK STRUCTURE ==========")

first_chunk = chunks[0]

if isinstance(first_chunk, dict):
    print("Available fields:", list(first_chunk.keys()))

    metadata = first_chunk.get("metadata", {})
    print("\nFirst chunk metadata:")
    print(metadata)

else:
    print("First chunk type:", type(first_chunk))
    print("First chunk:", str(first_chunk)[:500])


print("\n========== TREK NAMES IN METADATA ==========")

trek_names = set()

for chunk in chunks:
    if not isinstance(chunk, dict):
        continue

    metadata = chunk.get("metadata", {})

    if not isinstance(metadata, dict):
        continue

    trek = metadata.get("trek")

    if trek:
        trek_names.add(trek)

for name in sorted(trek_names):
    print("-", name)

print("\nTotal unique trek names:", len(trek_names))


print("\n========== CHUNKS PER TREK ==========")

trek_counts = Counter()

for chunk in chunks:
    if not isinstance(chunk, dict):
        continue

    metadata = chunk.get("metadata", {})

    if isinstance(metadata, dict):
        trek = metadata.get("trek")

        if trek:
            trek_counts[trek] += 1

for trek, count in trek_counts.most_common():
    print(f"{trek}: {count} chunks")

print("\n========== INSPECTION COMPLETE ==========")
