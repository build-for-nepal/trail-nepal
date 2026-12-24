
import json
import pickle

with open("data/embedded_chunks.pkl", "rb") as file:
    chunks = pickle.load(file)

with open("data/experience_catalogue.json", "r", encoding="utf-8") as file:
    catalogue = json.load(file)

name = "Mardi Himal Trek"

if name not in catalogue:
    print("Experience not found.")
    exit()

start_index = min(catalogue[name]["chunks"])

print(f"\nInspecting chunks for: {name}\n")

for index in range(start_index, min(start_index + 12, len(chunks))):

    chunk = chunks[index]

    print("\n" + "=" * 65)
    print(f"CHUNK INDEX: {index}")
    print(f"PAGE: {chunk.get('page')}")
    print(chunk.get("text", "")[:700])

