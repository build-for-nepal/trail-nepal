import pickle
from pathlib import Path
from collections import Counter

chunks_path = Path("data/embedded_chunks.pkl")

with open(chunks_path, "rb") as file:
    chunks = pickle.load(file)


safety_keywords = [
    "altitude sickness",
    "acute mountain sickness",
    "acclimatization",
    "acclimatisation",
    "AMS",
    "HACE",
    "HAPE",
    "hypoxia",
    "emergency",
    "rescue",
    "evacuation",
    "first aid",
    "helicopter",
    "oxygen",
    "medical assistance",
    "safety",
    "health risk",
    "symptoms",
    "dehydration",
    "hypothermia",
    "frostbite",
    "avalanche",
    "landslide",
    "storm",
    "thunderstorm",
    "trekking guide",
]

matched_chunks = []

for chunk in chunks:

    if chunk.get("source") != "Trails Nepal Document.pdf":
        continue

    content = chunk.get("text", "")
    content_lower = content.lower()

    matched_keywords = [
        keyword
        for keyword in safety_keywords
        if keyword.lower() in content_lower
    ]

    if matched_keywords:
        matched_chunks.append(
            (chunk, matched_keywords)
        )


print("Safety-related chunks found:", len(matched_chunks))

print("\nKeyword frequency:")

keyword_counts = Counter(
    keyword
    for _, keywords in matched_chunks
    for keyword in keywords
)

for keyword, count in keyword_counts.most_common():
    print(f"{keyword}: {count}")


print("\n========== MATCHED CONTENT ==========\n")

for chunk, keywords in matched_chunks:

    print("Page:", chunk.get("page"))
    print("Matched keywords:", ", ".join(keywords))
    print("Content:")
    print(chunk.get("text", "")[:1200])
    print("-" * 60)