from pathlib import PurePath

MAX_DOCUMENT_BYTES = 1_048_576
MAX_EXTRACTED_CHARACTERS = 1_000_000
ALLOWED_EXTENSIONS = {".txt", ".md"}


def sanitize_filename(filename: str) -> str:
    """Keep only a safe filename, regardless of client OS path separators."""
    name = str(filename or "").replace("\\", "/").rsplit("/", 1)[-1]
    name = "".join(char for char in name if char.isprintable()).strip()

    if not name or name in {".", ".."}:
        raise ValueError("A valid filename is required.")

    return name


def extract_text(filename: str, content: bytes) -> str:
    """Extract bounded UTF-8 text from a TXT or Markdown document."""
    filename = sanitize_filename(filename)
    extension = PurePath(filename).suffix.lower()

    if extension not in ALLOWED_EXTENSIONS:
        raise ValueError("Only .txt and .md files are supported.")

    if not content or len(content) > MAX_DOCUMENT_BYTES:
        raise ValueError("File must be between 1 byte and 1 MB.")

    try:
        text = content.decode("utf-8-sig")
    except UnicodeDecodeError:
        raise ValueError("File must contain valid UTF-8 text.") from None

    if "\x00" in text:
        raise ValueError("Binary-like content is not supported.")

    if len(text) > MAX_EXTRACTED_CHARACTERS:
        raise ValueError("Extracted text exceeds the character limit.")

    if not text.strip():
        raise ValueError("Document is empty.")

    return text
