import pickle

with open("data/embedded_chunks.pkl", "rb") as file:
    chunks = pickle.load(file)

for index, chunk in enumerate(chunks):
    text = chunk.get("text", "")

    if "Trip Highlight" in text:
        print("\n" + "=" * 70)
        print("CHUNK:", index)
        print("PAGE:", chunk.get("page"))
        print("SOURCE:", chunk.get("source"))
        print(text[:1200])
        