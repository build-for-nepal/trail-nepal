
from pathlib import Path
import pickle

from src.document_loader import load_document
from src.chunking import create_chunks
from src.embeddings import create_embeddings, get_chunk_key


def main():
    project_dir = Path(__file__).parent
    data_dir = project_dir / "data"
    output_path = data_dir / "embedded_chunks.pkl"

    # Find all PDFs in the data folder.
    pdf_files = sorted(data_dir.glob("*.pdf"))

    if not pdf_files:
        raise FileNotFoundError(
            f"No PDF files found in: {data_dir}"
        )

    all_pages = []

    # Load every PDF and preserve its filename.
    for pdf_path in pdf_files:
        pages = load_document(str(pdf_path))

        for page in pages:
            page["source"] = pdf_path.name

        all_pages.extend(pages)

        print(f"{pdf_path.name}: {len(pages)} pages loaded")

    print(f"Total pages loaded: {len(all_pages)}")

    # Generate the latest general and itinerary chunks.
    new_chunks = create_chunks(all_pages)

    new_itinerary_chunks = [
        chunk
        for chunk in new_chunks
        if chunk.get("type") == "itinerary_day"
    ]

    print(f"New itinerary records found: {len(new_itinerary_chunks)}")

    # Preserve the old knowledge base when a checkpoint exists.
    if output_path.exists():
        with open(output_path, "rb") as file:
            saved_chunks = pickle.load(file)

        print(f"Existing checkpoint records: {len(saved_chunks)}")

        # Keep all existing records and their embeddings.
        combined_chunks = list(saved_chunks)

        # Identify records already present in the checkpoint.
        existing_keys = {
            get_chunk_key(chunk)
            for chunk in saved_chunks
        }

        added = 0

        # Append only new itinerary records.
        for chunk in new_itinerary_chunks:
            key = get_chunk_key(chunk)

            if key not in existing_keys:
                combined_chunks.append(chunk)
                existing_keys.add(key)
                added += 1

        print(f"New itinerary records added: {added}")

    else:
        # First-time setup: use all generated chunks.
        combined_chunks = new_chunks

    print(f"Total records to process: {len(combined_chunks)}")

    # Reuse existing embeddings and embed only missing records.
    combined_chunks = create_embeddings(
        combined_chunks,
        checkpoint_path=output_path,
    )

    # Save the final combined knowledge base.
    with open(output_path, "wb") as file:
        pickle.dump(combined_chunks, file)

    print(f"\nEmbeddings saved to: {output_path}")
    print(f"Total saved records: {len(combined_chunks)}")


if __name__ == "__main__":
    main()

