
from pathlib import Path
import re

from src.document_loader import load_document


def split_text_into_sections(text: str) -> list[str]:
    """Split text using paragraph boundaries."""
    return [
        paragraph.strip()
        for paragraph in text.split("\n")
        if paragraph.strip()
    ]


def create_general_chunks(
    pages: list[dict],
    chunk_size: int = 1200,
    overlap: int = 200,
) -> list[dict]:
    """Create general-purpose overlapping chunks."""
    if chunk_size <= 0:
        raise ValueError("chunk_size must be greater than 0.")

    if overlap < 0 or overlap >= chunk_size:
        raise ValueError(
            "overlap must be non-negative and smaller than chunk_size."
        )

    chunks = []

    for page in pages:
        text = page.get("text", "").strip()

        if not text:
            continue

        page_number = page["page"]
        source = page.get("source", "Trails Nepal Document.pdf")

        paragraphs = split_text_into_sections(text)
        current_paragraphs = []
        current_length = 0

        def save_chunk(paragraph_list):
            chunk_text = "\n".join(paragraph_list).strip()

            if chunk_text:
                chunks.append({
                    "text": chunk_text,
                    "page": page_number,
                    "pages": [page_number],
                    "source": source,
                    "type": "general",
                })

        for paragraph in paragraphs:
            paragraph_length = len(paragraph)

            if paragraph_length > chunk_size:
                if current_paragraphs:
                    save_chunk(current_paragraphs)
                    current_paragraphs = []
                    current_length = 0

                start = 0

                while start < paragraph_length:
                    end = start + chunk_size
                    piece = paragraph[start:end].strip()

                    if piece:
                        save_chunk([piece])

                    if end >= paragraph_length:
                        break

                    start = end - overlap

                continue

            if current_paragraphs and (
                current_length + paragraph_length + 1 > chunk_size
            ):
                save_chunk(current_paragraphs)

                overlap_paragraphs = []
                overlap_length = 0

                for previous in reversed(current_paragraphs):
                    previous_length = len(previous) + 1

                    if overlap_length + previous_length > overlap:
                        break

                    overlap_paragraphs.insert(0, previous)
                    overlap_length += previous_length

                current_paragraphs = overlap_paragraphs
                current_length = overlap_length

            current_paragraphs.append(paragraph)
            current_length += paragraph_length + 1

        if current_paragraphs:
            save_chunk(current_paragraphs)

    return chunks


def find_trek_titles(pages: list[dict]) -> list[dict]:
    """Find trek sections from their Trek Highlight and Title fields."""
    trek_sections = []
    pages_by_source = {}

    for page in pages:
        source = page.get("source", "Trails Nepal Document.pdf")
        pages_by_source.setdefault(source, []).append(page)

    for source, source_pages in pages_by_source.items():
        source_pages.sort(key=lambda page: page["page"])

        for page_index, page in enumerate(source_pages):
            lines = page.get("text", "").splitlines()

            for line_index, line in enumerate(lines):
                if line.strip().lower() != "trek highlight":
                    continue

                for following_line in lines[line_index + 1:line_index + 8]:
                    match = re.match(
                        r"^\s*Title\s+(.+?)\s*$",
                        following_line,
                        re.IGNORECASE,
                    )

                    if match:
                        trek_sections.append({
                            "trek": match.group(1).strip(),
                            "source": source,
                            "start_page_index": page_index,
                        })
                        break

    return trek_sections


def create_itinerary_day_chunks(pages: list[dict]) -> list[dict]:
    """Extract each trek itinerary day, including text across pages."""
    day_chunks = []
    pages_by_source = {}

    for page in pages:
        source = page.get("source", "Trails Nepal Document.pdf")
        pages_by_source.setdefault(source, []).append(page)

    for source, source_pages in pages_by_source.items():
        source_pages.sort(key=lambda page: page["page"])

        trek_sections = find_trek_titles(source_pages)

        for section_index, section in enumerate(trek_sections):
            start_index = section["start_page_index"]

            if section_index + 1 < len(trek_sections):
                end_index = trek_sections[
                    section_index + 1
                ]["start_page_index"]
            else:
                end_index = len(source_pages)

            section_pages = source_pages[start_index:end_index]

            itinerary_lines = []
            inside_itinerary = False
            itinerary_finished = False

            for page in section_pages:
                for line in page.get("text", "").splitlines():
                    cleaned_line = line.strip()

                    if not inside_itinerary:
                        if cleaned_line.lower() == "trek itinerary":
                            inside_itinerary = True
                        continue

                    if cleaned_line.lower() == "when should i go?":
                        itinerary_finished = True
                        break

                    itinerary_lines.append({
                        "page": page["page"],
                        "text": cleaned_line,
                    })

                if itinerary_finished:
                    break

            current_day = None
            current_lines = []

            def save_day():
                if current_day is None or not current_lines:
                    return

                day_text = "\n".join(
                    item["text"]
                    for item in current_lines
                    if item["text"]
                ).strip()

                if not day_text:
                    return

                page_numbers = sorted({
                    item["page"] for item in current_lines
                })

                day_chunks.append({
                    "text": f"Trek: {section['trek']}\n{day_text}",
                    "type": "itinerary_day",
                    "trek": section["trek"],
                    "day": current_day["number"],
                    "route": current_day["heading"],
                    "source": source,
                    "page": page_numbers[0],
                    "pages": page_numbers,
                })

            for item in itinerary_lines:
                line = item["text"]

                match = re.match(
                    r"^Day\s+0*(\d+)\s*[·.–-]\s*(.+)$",
                    line,
                    re.IGNORECASE,
                )

                if match:
                    save_day()

                    current_day = {
                        "number": int(match.group(1)),
                        "heading": line,
                    }

                    current_lines = [item]

                elif current_day is not None:
                    current_lines.append(item)

            save_day()

    return day_chunks


def create_chunks(
    pages: list[dict],
    chunk_size: int = 1200,
    overlap: int = 200,
) -> list[dict]:
    """Create general chunks and structured itinerary-day chunks."""
    general_chunks = create_general_chunks(
        pages,
        chunk_size,
        overlap,
    )

    itinerary_chunks = create_itinerary_day_chunks(pages)

    all_chunks = general_chunks + itinerary_chunks

    print(f"General chunks created: {len(general_chunks)}")
    print(f"Itinerary day chunks created: {len(itinerary_chunks)}")

    return all_chunks


if __name__ == "__main__":
    project_dir = Path(__file__).parent.parent
    data_dir = project_dir / "data"
    pdf_files = sorted(data_dir.glob("*.pdf"))

    all_pages = []

    for pdf_path in pdf_files:
        pages = load_document(str(pdf_path))

        for page in pages:
            page["source"] = pdf_path.name

        all_pages.extend(pages)

    chunks = create_chunks(all_pages)

    print(f"\nTotal pages: {len(all_pages)}")
    print(f"Total chunks: {len(chunks)}")
