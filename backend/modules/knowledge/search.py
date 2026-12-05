"""CP3: PostgreSQL hybrid retrieval and a SQLite development fallback."""

from __future__ import annotations

import math
import re
import unicodedata
from collections import Counter
from dataclasses import dataclass
from typing import Literal
from uuid import UUID

from core.contracts import SearchChunkDTO
from core.vertex_gateway import BudgetExceededError, UpstreamAIError, VertexGateway
from db.models import Document, DocumentChunk
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

from .schemas import EMBED_DIM

MatchSource = Literal["hybrid", "vector", "fts"]
RRF_K = 60
MAX_RESULTS = 50
_WORD = re.compile(r"[^\W_]+", re.UNICODE)

_POSTGRES_SEARCH = text("""
WITH vector_candidates AS (
    SELECT c.id, c.embedding <=> CAST(CAST(:embedding AS text) AS vector) AS distance
    FROM document_chunks AS c
    JOIN documents AS d ON d.id = c.document_id
    WHERE c.course_id = :course_id AND d.status = 'READY'
      AND c.embedding IS NOT NULL AND CAST(:embedding AS text) IS NOT NULL
    ORDER BY c.embedding <=> CAST(CAST(:embedding AS text) AS vector)
    LIMIT :candidate_limit
), vector_ranks AS (
    SELECT id, row_number() OVER (ORDER BY distance, id) AS rank FROM vector_candidates
), lexical_query AS (
    SELECT plainto_tsquery('simple', immutable_unaccent(:query)) AS terms
), lexical_candidates AS (
    SELECT c.id, ts_rank_cd(c.content_tsv, q.terms) AS score
    FROM document_chunks AS c
    JOIN documents AS d ON d.id = c.document_id
    CROSS JOIN lexical_query AS q
    WHERE c.course_id = :course_id AND d.status = 'READY' AND c.content_tsv @@ q.terms
    ORDER BY score DESC, c.id
    LIMIT :candidate_limit
), lexical_ranks AS (
    SELECT id, row_number() OVER (ORDER BY score DESC, id) AS rank FROM lexical_candidates
), fused AS (
    SELECT coalesce(v.id, l.id) AS id,
        coalesce(1.0 / (:rrf_k + v.rank), 0) + coalesce(1.0 / (:rrf_k + l.rank), 0) AS rrf_score,
        CASE WHEN v.id IS NOT NULL AND l.id IS NOT NULL THEN 'hybrid'
             WHEN v.id IS NOT NULL THEN 'vector' ELSE 'fts' END AS match_source
    FROM vector_ranks AS v FULL OUTER JOIN lexical_ranks AS l ON l.id = v.id
)
SELECT c.id AS chunk_id, c.document_id, d.filename, c.page_number,
    c.section_title, c.contextual_prefix, c.content, f.rrf_score, f.match_source
FROM fused AS f JOIN document_chunks AS c ON c.id = f.id
JOIN documents AS d ON d.id = c.document_id
ORDER BY f.rrf_score DESC, c.id
LIMIT :top_k
""")


@dataclass(frozen=True)
class SearchHit:
    chunk: SearchChunkDTO
    match_source: MatchSource


def normalize_text(value: str) -> str:
    lowered = value.casefold().replace("đ", "d")
    return "".join(char for char in unicodedata.normalize("NFKD", lowered) if not unicodedata.combining(char))


def _cosine(a: list[float], b: list[float]) -> float:
    denom = math.sqrt(sum(v * v for v in a) * sum(v * v for v in b))
    return sum(x * y for x, y in zip(a, b)) / denom if denom else 0.0


async def _sqlite_search(
    session: AsyncSession, course_id: UUID, query: str, embedding: list[float] | None,
    limit: int, candidate_limit: int,
) -> list[SearchHit]:
    rows = (await session.execute(select(DocumentChunk, Document.filename)
        .join(Document, Document.id == DocumentChunk.document_id)
        .where(DocumentChunk.course_id == course_id, Document.status == "READY"))).all()
    by_id = {chunk.id: (chunk, filename) for chunk, filename in rows}
    terms = set(_WORD.findall(normalize_text(query)))
    lexical_scores: dict[UUID, int] = {}
    for chunk, _ in rows:
        tokens = Counter(_WORD.findall(normalize_text(f"{chunk.section_title} {chunk.contextual_prefix} {chunk.content}")))
        if terms and terms.issubset(tokens):
            lexical_scores[chunk.id] = sum(tokens[word] for word in terms)
    lex = sorted(lexical_scores, key=lambda cid: (-lexical_scores[cid], str(cid)))[:candidate_limit]
    vec: list[UUID] = []
    if embedding is not None:
        scores = {chunk.id: _cosine(embedding, chunk.embedding) for chunk, _ in rows if chunk.embedding is not None}
        vec = sorted(scores, key=lambda cid: (-scores[cid], str(cid)))[:candidate_limit]
    lex_ranks = {cid: rank for rank, cid in enumerate(lex, 1)}
    vec_ranks = {cid: rank for rank, cid in enumerate(vec, 1)}
    scores_rrf = {
        cid: sum(1 / (RRF_K + ranks[cid]) for ranks in (lex_ranks, vec_ranks) if cid in ranks)
        for cid in lex_ranks.keys() | vec_ranks.keys()
    }
    results: list[SearchHit] = []
    for cid in sorted(scores_rrf, key=lambda key: (-scores_rrf[key], str(key)))[:limit]:
        chunk, filename = by_id[cid]
        source: MatchSource = "hybrid" if cid in lex_ranks and cid in vec_ranks else "fts" if cid in lex_ranks else "vector"
        results.append(SearchHit(SearchChunkDTO(
            chunk_id=cid, document_id=chunk.document_id, filename=filename, page_number=chunk.page_number,
            section_title=chunk.section_title, contextual_prefix=chunk.contextual_prefix,
            content=chunk.content, rrf_score=scores_rrf[cid],
        ), source))
    return results


async def search_course(
    session: AsyncSession, gateway: VertexGateway, course_id: UUID, query: str,
    top_k: int = 6, *, user_id: UUID | None = None,
) -> list[SearchHit]:
    query = query.strip()
    if not query or top_k <= 0:
        return []
    top_k = min(top_k, MAX_RESULTS)
    available = await session.scalar(
        select(DocumentChunk.id).join(Document, Document.id == DocumentChunk.document_id)
        .where(DocumentChunk.course_id == course_id, Document.status == "READY").limit(1)
    )
    if available is None:
        return []
    embedding: list[float] | None = None
    try:
        vectors = await gateway.embed_texts([query], task_type="RETRIEVAL_QUERY", output_dim=EMBED_DIM, user_id=user_id, module="m1")
        if (len(vectors) == 1 and len(vectors[0]) == EMBED_DIM
                and all(math.isfinite(v) for v in vectors[0]) and any(vectors[0])):
            embedding = vectors[0]
    except (BudgetExceededError, UpstreamAIError):
        pass  # Keep exact/keyword results usable when the embedding provider is unavailable.
    candidate_limit = max(24, top_k * 4)
    if session.get_bind().dialect.name == "sqlite":
        return await _sqlite_search(session, course_id, query, embedding, top_k, candidate_limit)
    result = await session.execute(_POSTGRES_SEARCH, {
        "course_id": course_id, "embedding": str(embedding) if embedding is not None else None,
        "query": query, "candidate_limit": candidate_limit, "top_k": top_k, "rrf_k": RRF_K,
    })
    return [SearchHit(SearchChunkDTO.model_validate(dict(row)), row["match_source"]) for row in result.mappings()]
