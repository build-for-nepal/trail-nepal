
import json
import pickle
import re
from pathlib import Path


# --------------------------------------------------
# 1. LOAD EXISTING KNOWLEDGE BASE
# --------------------------------------------------

DATA_PATH = Path("data/embedded_chunks.pkl")
OUTPUT_PATH = Path("data/experience_catalogue.json")

if not DATA_PATH.exists():
    raise FileNotFoundError(
        f"Knowledge base not found: {DATA_PATH}"
    )

with open(DATA_PATH, "rb") as file:
    chunks = pickle.load(file)

print(f"Total chunks loaded: {len(chunks)}")


# --------------------------------------------------
# 2. PREPARE CATALOGUE
# --------------------------------------------------

catalogue = {}


# --------------------------------------------------
# 3. DEFINE EXTRACTION PATTERNS
# --------------------------------------------------

# Matches:
# Trip Highlight Title Nagarkot → Changunarayan Region ...
# Trip Highlights Title Pottery Making in Bhaktapur Region ...

trip_pattern = re.compile(
    r"Trip Highlights?\s+Title\s+(.+?)\s+Region\b",
    re.IGNORECASE
)

# Matches lines such as:
# Trek: Mardi Himal Trek
# Trek: Manaslu Circuit Trek

trek_pattern = re.compile(
    r"^\s*Trek:\s*(.+?)\s*$",
    re.IGNORECASE | re.MULTILINE
)

# Matches explicitly labelled experience types.

type_pattern = re.compile(
    r"Experience Type\s+(.+?)\s+Description\b",
    re.IGNORECASE
)


# --------------------------------------------------
# 4. EXTRACT EXPERIENCE INFORMATION
# --------------------------------------------------

for index, chunk in enumerate(chunks):

    raw_text = chunk.get("text", "")

    # Normalize spaces for Trip Highlight extraction.
    clean_text = re.sub(r"\s+", " ", raw_text)

    names = []

    # Extract Trip Highlight titles.
    names.extend(
        trip_pattern.findall(clean_text)
    )

    # Extract Trek labels using original line breaks.
    names.extend(
        trek_pattern.findall(raw_text)
    )

    # Extract explicitly labelled experience types.
    types = type_pattern.findall(clean_text)

    for name in names:

        name = name.strip()

        if not name:
            continue

        # Create a new entry only if the experience
        # has not already been discovered.
        if name not in catalogue:

            catalogue[name] = {
                "experience_type": [],
                "source": chunk.get("source"),
                "pages": [],
                "chunks": []
            }

        # Store page references without duplicates.
        page = chunk.get("page")

        if page is not None:
            if page not in catalogue[name]["pages"]:
                catalogue[name]["pages"].append(page)

        # Store chunk indexes without duplicates.
        if index not in catalogue[name]["chunks"]:
            catalogue[name]["chunks"].append(index)

        # Store explicitly labelled experience types.
        for experience_type in types:

            experience_type = experience_type.strip()

            if experience_type not in catalogue[name]["experience_type"]:
                catalogue[name]["experience_type"].append(
                    experience_type
                )


# --------------------------------------------------
# 5. SORT REFERENCES
# --------------------------------------------------

for details in catalogue.values():

    details["pages"].sort()
    details["chunks"].sort()


# --------------------------------------------------
# 6. SAVE CATALOGUE AS JSON
# --------------------------------------------------

OUTPUT_PATH.parent.mkdir(
    parents=True,
    exist_ok=True
)

with open(
    OUTPUT_PATH,
    "w",
    encoding="utf-8"
) as file:

    json.dump(
        catalogue,
        file,
        indent=4,
        ensure_ascii=False
    )


# --------------------------------------------------
# 7. DISPLAY RESULTS
# --------------------------------------------------

print("\n========== EXPERIENCE CATALOGUE ==========\n")

for name, details in sorted(catalogue.items()):

    print(f"Name: {name}")
    print(f"Experience type: {details['experience_type']}")
    print(f"Pages: {details['pages']}")
    print(f"Chunks found: {len(details['chunks'])}")
    print("-" * 55)


print("\n========== EXTRACTION SUMMARY ==========")

print(f"Total unique experiences: {len(catalogue)}")

print(f"Catalogue saved to: {OUTPUT_PATH}")

