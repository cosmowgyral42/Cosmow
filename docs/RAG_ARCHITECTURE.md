# COSMOW — RAG Architecture

## 1. Overview

COSMOW implements Retrieval-Augmented Generation (RAG) using PostgreSQL, pgvector, Gemini embeddings and OpenRouter.

The pipeline has two stages:
1. Document ingestion and indexing.
2. Query embedding, retrieval and answer generation.

## 2. Document Ingestion

1. An authenticated user uploads a TXT or Markdown file.
2. The API validates the extension and limits upload size to 1 MB.
3. The extraction service sanitizes the filename and decodes UTF-8 text.
4. Empty, binary-like and invalid UTF-8 content is rejected.
5. Text is split into overlapping chunks.
6. The document and its chunks are stored in PostgreSQL.
7. The document initially receives the uploaded status.

## 3. Chunking

Implementation: `app/services/chunking.py`

- Default chunk size: 1000 characters.
- Default overlap: 150 characters.
- Empty chunks are excluded.
- Invalid chunk configurations are rejected.
- Chunk indexes preserve document order.

Chunking currently uses fixed character boundaries, not semantic boundaries.

## 4. Embedding Generation

Implementation: `app/ai/embeddings.py`

Provider: Gemini Embedding API.

Document embeddings use `RETRIEVAL_DOCUMENT`.
Query embeddings use `RETRIEVAL_QUERY`.

The provider validates:
- API configuration.
- Non-empty input.
- HTTP failures and rate limits.
- Vector dimensions.
- Finite numerical values.

No automatic provider fallback or retry is performed.

## 5. Vector Storage

Implementation: `app/models/document_chunk.py`

The `document_chunks` table stores:
- Document relationship.
- Chunk index.
- Original chunk content.
- Character count.
- JSON embedding (legacy-compatible storage).
- Native pgvector embedding.

The native vector column is `vector(768)`.

The JSON and pgvector columns are both maintained by the current embedding service.

Embedding dimensions are fixed at 768 to match the PostgreSQL pgvector column.

## 6. Retrieval

Implementation: `app/services/retrieval_service.py`

1. Validate the user's question and requested result limit.
2. Generate a query embedding.
3. Calculate cosine distance against stored pgvector embeddings.
4. Restrict results to the authenticated user's indexed documents.
5. Order results by ascending cosine distance.
6. Apply the configured minimum similarity threshold.
7. Return matching chunks and source metadata.

Default top-k: 5.
Allowed top-k: 1–10.
Default minimum similarity: 0.70.

## 7. Answer Generation

Implementation: `app/api/rag.py`

1. Retrieve relevant document chunks.
2. Assemble document excerpts into context.
3. Treat retrieved excerpts and user questions as untrusted data.
4. Instruct the LLM to use retrieved evidence and avoid invented facts.
5. Generate the response through OpenRouter.
6. Return the answer with document IDs, chunk IDs, titles and similarity scores.

AI usage quotas and provider failures are handled through the AI service.

## 8. Complete Data Flow

### Ingestion

Upload
-> File Validation
-> UTF-8 Extraction
-> Text Chunking
-> PostgreSQL Document and Chunk Storage
-> Gemini Document Embedding
-> JSON and pgvector Storage
-> Indexed Document

### Query

Authenticated Question
-> Gemini Query Embedding
-> PostgreSQL pgvector Cosine Search
-> User-scoped Top-K Retrieval
-> Similarity Filtering
-> Context Assembly
-> OpenRouter Generation
-> Answer and Sources

## 9. Security and Reliability

- Document operations are scoped to the authenticated user.
- Retrieval filters by document ownership.
- Only indexed documents participate in retrieval.
- File size and input validation are enforced.
- Invalid embeddings are rejected.
- Database writes use transaction rollback on failure.
- Provider errors are exposed through safe API messages.
- AI quotas protect provider usage.
- No automatic paid provider fallback is configured.

## 10. Known Architectural Constraints

- Supported upload formats are TXT and Markdown.
- Chunking uses fixed character boundaries.
- pgvector storage is fixed at 768 dimensions.
- Embedding configuration must match the database vector dimension.
- Legacy JSON embedding storage remains active.
- Retrieval applies top-k before the similarity threshold.
- No separate reranking stage is currently implemented.

## 11. Relevant Implementation Files

- `app/services/document_extraction.py`
- `app/services/document_service.py`
- `app/services/chunking.py`
- `app/ai/embeddings.py`
- `app/services/document_embedding_service.py`
- `app/models/document.py`
- `app/models/document_chunk.py`
- `app/services/retrieval_service.py`
- `app/api/documents.py`
- `app/api/rag.py`
- `app/services/ai_service.py`