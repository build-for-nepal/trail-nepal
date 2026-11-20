
import pickle

with open("data/embedded_chunks.pkl", "rb") as file:
    chunks = pickle.load(file)

print("\n========== TREK-RELATED CHUNKS ==========\n")

keywords = [
    "trek highlight",
    "trek overview",
    "mardi",
    "everest base camp",
    "annapurna base camp",
    "manaslu",
    "poon hill",
]

for i, chunk in enumerate(chunks):
    text = chunk.get("text", "").lower()

    if any(keyword in text for keyword in keywords):
        print(f"\nChunk number: {i}")
        print("Source:", chunk.get("source"))
        print("Page:", chunk.get("page"))
        print("Text:")
        print(chunk.get("text", "")[:1000])
        print("\n" + "=" * 65)
