
from pathlib import Path
import re
from pypdf import PdfReader


def load_document(file_path: str) -> list[dict]:
    """
    Extract text from a PDF while preserving page numbers
    and meaningful line breaks.
    """
    path = Path(file_path)

    if not path.exists():
        raise FileNotFoundError(f"PDF not found: {path}")

    reader = PdfReader(path)
    pages = []

    for page_number, page in enumerate(reader.pages, start=1):
        text = page.extract_text(extraction_mode="layout") or ""

        lines = []

        for line in text.splitlines():
            cleaned_line = re.sub(r"[ \t]+", " ", line).strip()

            if cleaned_line:
                lines.append(cleaned_line)

        cleaned_text = "\n".join(lines)

        if cleaned_text:
            pages.append({
                "page": page_number,
                "text": cleaned_text,
            })

    return pages


if __name__ == "__main__":

    project_dir = Path(__file__).parent.parent
    pdf_path = project_dir / "data" / "Trails Nepal Document.pdf"

    reader = PdfReader(pdf_path)

    for page_number in [140, 141]:

        page = reader.pages[page_number - 1]

        text = page.extract_text(extraction_mode="layout") or ""

        print("\n" + "=" * 70)
        print(f"PAGE {page_number}")
        print("=" * 70)

        print(text)

