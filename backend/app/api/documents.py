from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from pydantic import BaseModel, ConfigDict
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.ai.embeddings import EmbeddingError
from app.api.auth_dependencies import get_current_user
from app.api.dependencies import get_db
from app.models.document import Document
from app.models.document_chunk import DocumentChunk
from app.models.user import User
from app.services.document_service import (
    ALLOWED_EXTENSIONS,
    MAX_DOCUMENT_BYTES,
    create_document,
)
from app.services.document_embedding_service import (
    DocumentEmbeddingError,
    embed_document,
)

router = APIRouter(prefix="/documents", tags=["Documents"])


class DocumentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    original_filename: str
    content_type: str
    file_size_bytes: int
    status: str
    created_at: datetime


class DocumentListResponse(BaseModel):
    items: list[DocumentResponse]
    total: int
    limit: int
    offset: int
    indexed_count: int
    uploaded_count: int


class EmbeddingResponse(BaseModel):
    document_id: int
    chunks_embedded: int
    status: str


class DocumentChunkResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    chunk_index: int
    content: str
    char_count: int


class DocumentChunksResponse(BaseModel):
    document_id: int
    total: int
    chunks: list[DocumentChunkResponse]


@router.get("/", response_model=DocumentListResponse)
def list_documents(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    q: Annotated[str | None, Query(max_length=200)] = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
):
    user_filter = Document.user_id == current_user.id

    base_query = select(Document).where(user_filter)

    if q and q.strip():
        base_query = base_query.where(
            Document.title.ilike(f"%{q.strip()}%")
        )

    total = db.scalar(
        select(func.count())
        .select_from(Document)
        .where(user_filter)
        .where(
            Document.title.ilike(f"%{q.strip()}%")
            if q and q.strip()
            else True
        )
    ) or 0

    indexed_count = db.scalar(
        select(func.count())
        .select_from(Document)
        .where(user_filter, Document.status == "indexed")
    ) or 0

    uploaded_count = db.scalar(
        select(func.count())
        .select_from(Document)
        .where(user_filter, Document.status == "uploaded")
    ) or 0

    items = db.scalars(
        base_query
        .order_by(Document.created_at.desc(), Document.id.desc())
        .offset(offset)
        .limit(limit)
    ).all()

    return DocumentListResponse(
        items=items,
        total=total,
        limit=limit,
        offset=offset,
        indexed_count=indexed_count,
        uploaded_count=uploaded_count,
    )


@router.post("/upload", response_model=DocumentResponse, status_code=201)
async def upload_document(
    file: Annotated[UploadFile, File()],
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    filename = file.filename or ""

    if not filename.lower().endswith(tuple(ALLOWED_EXTENSIONS)):
        raise HTTPException(
            status_code=415,
            detail="Only .txt and .md files are supported.",
        )

    try:
        content = await file.read(MAX_DOCUMENT_BYTES + 1)
    finally:
        await file.close()

    if len(content) > MAX_DOCUMENT_BYTES:
        raise HTTPException(
            status_code=413,
            detail="File exceeds the 1 MB limit.",
        )

    try:
        return create_document(
            db,
            user_id=current_user.id,
            filename=filename,
            content_type=file.content_type or "application/octet-stream",
            content=content,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from None


@router.post("/{document_id}/embed", response_model=EmbeddingResponse)
def embed_uploaded_document(
    document_id: int,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    try:
        count = embed_document(
            db,
            user_id=current_user.id,
            document_id=document_id,
        )
    except LookupError:
        raise HTTPException(
            status_code=404,
            detail="Document not found.",
        ) from None
    except EmbeddingError as exc:
        if exc.status_code == 429:
            raise HTTPException(
                status_code=429,
                detail="Gemini request limit reached. Please wait before trying again.",
            ) from None

        raise HTTPException(
            status_code=503,
            detail="Gemini embeddings are temporarily unavailable. Check configuration and permissions.",
        ) from None
    except DocumentEmbeddingError:
        raise HTTPException(
            status_code=503,
            detail="Document embedding is temporarily unavailable.",
        ) from None

    return EmbeddingResponse(
        document_id=document_id,
        chunks_embedded=count,
        status="indexed",
    )


@router.get("/{document_id}/chunks", response_model=DocumentChunksResponse)
def get_document_chunks(
    document_id: int,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    document = db.scalar(
        select(Document).where(
            Document.id == document_id,
            Document.user_id == current_user.id,
        )
    )

    if document is None:
        raise HTTPException(
            status_code=404,
            detail="Document not found.",
        )

    chunks = db.scalars(
        select(DocumentChunk)
        .where(DocumentChunk.document_id == document_id)
        .order_by(DocumentChunk.chunk_index.asc())
    ).all()

    return DocumentChunksResponse(
        document_id=document_id,
        total=len(chunks),
        chunks=chunks,
    )


@router.delete("/{document_id}", status_code=204)
def delete_document(
    document_id: int,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    document = db.scalar(
        select(Document).where(
            Document.id == document_id,
            Document.user_id == current_user.id,
        )
    )

    if document is None:
        raise HTTPException(
            status_code=404,
            detail="Document not found.",
        )

    db.delete(document)
    db.commit()

