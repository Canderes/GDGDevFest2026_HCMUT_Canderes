"""
Rich Showcase Demo Seeder for Canderes StudyOS (GDG DevFest 2026 HCMUT).

Populates realistic HCMUT demo data (substituting for deferred CP5 Exam DNA):
- 10 CO2003 + 6 MT1003 Concept Nodes with Exam DNA weights, hotspots & coordinates
- 18 Prerequisite/Related Concept Edges forming a clean multi-layer DAG
- Realistic UserConceptMastery Heatmap scores (Red/Yellow/Green contrast)
- 7 READY Documents (slides / curr / exam) + indexed DocumentChunks (768d embeddings)
- ExamDnaReport snapshots for CO2003 & MT1003
- 1 READY Mock Exam (8 HCMUT questions with citations) + 4 Auto-Journal entries
- Rich Calendar Events (all 5 types) + AI Study Schedules

Run:
    cd backend && .venv/bin/python -m db.seed_rich_demo
"""

from __future__ import annotations

import asyncio
from datetime import date, datetime, timedelta, timezone
from uuid import UUID

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from core.auth import DEMO_USER_ID
from core.config import get_settings
from core.vertex_gateway import _deterministic_embedding
from db.base import Base
from db.models import (
    CalendarEvent,
    ConceptEdge,
    ConceptNode,
    Document,
    DocumentChunk,
    ExamDnaReport,
    LearningJournal,
    MockExam,
    StudySchedule,
    UserConceptMastery,
)
from db.seed import COURSE_CALC_ID, COURSE_DSA_ID, seed_demo_data
from db.session import get_engine, get_session_factory


CO2003_NODES: list[dict] = [
    {
        "key": "big_o_complexity",
        "label": "Độ phức tạp Big-O & Đệ quy",
        "chapter": "Chương 1: Phân tích thuật toán",
        "summary": "Đánh giá thời gian chạy O(1), O(log n), O(n log n), O(n^2) và định lý Master cho hệ thức truy hồi.",
        "exam_weight": 0.18,
        "hotspot": False,
        "mastery": 0.88,
        "pos": (60.0, 280.0),
        "citations": [{"file": "CO2003_De_Cuong_Mon_Hoc_2026.pdf", "pages": [3, 4]}],
    },
    {
        "key": "bst_fundamentals",
        "label": "Cây nhị phân tìm kiếm (BST)",
        "chapter": "Chương 4: Cây",
        "summary": "Tính chất khóa trái < gốc < phải, duyệt Inorder tăng dần, và thao tác chèn/xóa nút 2 con.",
        "exam_weight": 0.22,
        "hotspot": False,
        "mastery": 0.81,
        "pos": (440.0, 60.0),
        "citations": [{"file": "CO2003_Slide_Ch05_AVL_BST.pdf", "pages": [6, 9]}],
    },
    {
        "key": "avl_rotations",
        "label": "Cây AVL & 4 Phép quay cân bằng",
        "chapter": "Chương 5: Cây cân bằng",
        "summary": "Hệ số cân bằng BF = h(L) - h(R) thuộc {-1, 0, 1}; nhận diện và thực hiện 4 phép quay LL, RR, LR, RL.",
        "exam_weight": 0.41,
        "hotspot": True,
        "mastery": 0.34,
        "pos": (820.0, 60.0),
        "citations": [{"file": "CO2003_Slide_Ch05_AVL_BST.pdf", "pages": [14, 19]}, {"file": "CO2003_De_Thi_GK_HK251.pdf", "pages": [2, 3]}],
    },
    {
        "key": "btree_indexing",
        "label": "Cây B-Tree & 2-3 Tree",
        "chapter": "Chương 5: Cây tìm kiếm nhiều nhánh",
        "summary": "Cấu trúc tách/gộp nút (split/merge) giữ cây cân bằng tuyệt đối tối ưu truy xuất đĩa.",
        "exam_weight": 0.24,
        "hotspot": False,
        "mastery": 0.46,
        "pos": (1200.0, 60.0),
        "citations": [{"file": "CO2003_Slide_Ch05_AVL_BST.pdf", "pages": [31, 36]}],
    },
    {
        "key": "binary_heap",
        "label": "Binary Heap & Hàng đợi ưu tiên",
        "chapter": "Chương 6: Heap",
        "summary": "Cây nhị phân hoàn chỉnh biểu diễn bằng mảng, ReheapUp/ReheapDown O(log n) và BuildHeap O(n).",
        "exam_weight": 0.25,
        "hotspot": False,
        "mastery": 0.64,
        "pos": (440.0, 300.0),
        "citations": [{"file": "CO2003_De_Thi_GK_HK251.pdf", "pages": [4]}],
    },
    {
        "key": "sorting_quicksort_mergesort",
        "label": "QuickSort, MergeSort & HeapSort",
        "chapter": "Chương 3: Sắp xếp",
        "summary": "So sánh tính ổn định (stability), bộ nhớ phụ O(1)/O(n) và trường hợp xấu nhất O(n^2) của QuickSort.",
        "exam_weight": 0.31,
        "hotspot": True,
        "mastery": 0.72,
        "pos": (440.0, 540.0),
        "citations": [{"file": "CO2003_De_Thi_GK_HK251.pdf", "pages": [1, 2]}],
    },
    {
        "key": "hash_table_collisions",
        "label": "Bảng băm & Xử lý đụng độ",
        "chapter": "Chương 6: Hashing",
        "summary": "Separate Chaining, Linear/Quadratic Probing, Double Hashing và hệ số tải (load factor).",
        "exam_weight": 0.28,
        "hotspot": False,
        "mastery": 0.55,
        "pos": (820.0, 540.0),
        "citations": [{"file": "CO2003_De_Thi_CK_HK242.pdf", "pages": [3]}],
    },
    {
        "key": "graph_bfs_dfs",
        "label": "Duyệt Đồ thị BFS / DFS & TopoSort",
        "chapter": "Chương 7: Đồ thị",
        "summary": "Danh sách kề O(V+E), phát hiện chu trình, thành phần liên thông và sắp xếp Topo trên DAG.",
        "exam_weight": 0.34,
        "hotspot": True,
        "mastery": 0.52,
        "pos": (820.0, 300.0),
        "citations": [{"file": "CO2003_Slide_Ch07_Graph_Dijkstra.pdf", "pages": [8, 15]}],
    },
    {
        "key": "dijkstra_shortest_path",
        "label": "Đường đi ngắn nhất Dijkstra",
        "chapter": "Chương 7: Đồ thị có trọng số",
        "summary": "Thuật toán tham lam dùng Min-Heap O((V+E) log V) cho đồ thị trọng số không âm và bước relax cạnh.",
        "exam_weight": 0.38,
        "hotspot": True,
        "mastery": 0.29,
        "pos": (1200.0, 280.0),
        "citations": [{"file": "CO2003_Slide_Ch07_Graph_Dijkstra.pdf", "pages": [22, 29]}, {"file": "CO2003_De_Thi_CK_HK242.pdf", "pages": [5, 6]}],
    },
    {
        "key": "mst_prim_kruskal",
        "label": "Cây khung nhỏ nhất Prim & Kruskal",
        "chapter": "Chương 7: Đồ thị có trọng số",
        "summary": "Prim dùng Priority Queue và Kruskal dùng Disjoint Set Union (Union-Find) chọn n-1 cạnh nhỏ nhất.",
        "exam_weight": 0.26,
        "hotspot": False,
        "mastery": 0.44,
        "pos": (1200.0, 520.0),
        "citations": [{"file": "CO2003_Slide_Ch07_Graph_Dijkstra.pdf", "pages": [31, 37]}],
    },
]

CO2003_EDGES: list[tuple[str, str, str]] = [
    ("big_o_complexity", "bst_fundamentals", "PREREQUISITE"),
    ("big_o_complexity", "sorting_quicksort_mergesort", "PREREQUISITE"),
    ("big_o_complexity", "binary_heap", "PREREQUISITE"),
    ("bst_fundamentals", "avl_rotations", "PREREQUISITE"),
    ("avl_rotations", "btree_indexing", "PREREQUISITE"),
    ("binary_heap", "sorting_quicksort_mergesort", "RELATED"),
    ("binary_heap", "dijkstra_shortest_path", "PREREQUISITE"),
    ("graph_bfs_dfs", "dijkstra_shortest_path", "PREREQUISITE"),
    ("graph_bfs_dfs", "mst_prim_kruskal", "PREREQUISITE"),
    ("binary_heap", "mst_prim_kruskal", "PREREQUISITE"),
    ("big_o_complexity", "hash_table_collisions", "PREREQUISITE"),
    ("bst_fundamentals", "hash_table_collisions", "RELATED"),
]

MT1003_NODES: list[dict] = [
    {
        "key": "limits_continuity",
        "label": "Giới hạn & Hàm số liên tục",
        "chapter": "Chương 1: Giới hạn",
        "summary": "Vô cùng bé tương đương, giới hạn dạng vô định 0/0, ∞/∞ và phân loại điểm gián đoạn.",
        "exam_weight": 0.24,
        "hotspot": False,
        "mastery": 0.82,
        "pos": (60.0, 200.0),
        "citations": [{"file": "MT1003_De_Thi_GK_HK251.pdf", "pages": [1]}],
    },
    {
        "key": "derivatives_taylor",
        "label": "Đạo hàm, L'Hôpital & Khai triển Taylor",
        "chapter": "Chương 2: Phép tính vi phân",
        "summary": "Khai triển Maclaurin các hàm sơ cấp và ứng dụng L'Hôpital khử dạng vô định.",
        "exam_weight": 0.33,
        "hotspot": True,
        "mastery": 0.61,
        "pos": (440.0, 60.0),
        "citations": [{"file": "MT1003_De_Thi_GK_HK251.pdf", "pages": [2]}],
    },
    {
        "key": "definite_integrals",
        "label": "Tích phân xác định & Ứng dụng",
        "chapter": "Chương 3: Tích phân",
        "summary": "Đổi biến, tích phân từng phần, tính diện tích hình phẳng và thể tích vật thể tròn xoay.",
        "exam_weight": 0.29,
        "hotspot": False,
        "mastery": 0.58,
        "pos": (440.0, 340.0),
        "citations": [{"file": "MT1003_Slide_Tich_Phan_Suy_Rong.pdf", "pages": [4, 10]}],
    },
    {
        "key": "improper_integrals",
        "label": "Tích phân suy rộng loại 1 & 2",
        "chapter": "Chương 3: Tích phân suy rộng",
        "summary": "Tiêu chuẩn so sánh trực tiếp, so sánh giới hạn và xét hội tụ tuyệt đối/bán hội tụ.",
        "exam_weight": 0.42,
        "hotspot": True,
        "mastery": 0.31,
        "pos": (820.0, 120.0),
        "citations": [{"file": "MT1003_Slide_Tich_Phan_Suy_Rong.pdf", "pages": [18, 28]}, {"file": "MT1003_De_Thi_GK_HK251.pdf", "pages": [4]}],
    },
    {
        "key": "series_convergence",
        "label": "Chuỗi số & Chuỗi lũy thừa",
        "chapter": "Chương 4: Chuỗi",
        "summary": "Tiêu chuẩn D'Alembert, Cauchy, Leibniz và tìm miền hội tụ chuỗi lũy thừa.",
        "exam_weight": 0.35,
        "hotspot": True,
        "mastery": 0.42,
        "pos": (820.0, 380.0),
        "citations": [{"file": "MT1003_Slide_Tich_Phan_Suy_Rong.pdf", "pages": [30, 34]}],
    },
    {
        "key": "ode_first_order",
        "label": "Phương trình vi phân cấp 1",
        "chapter": "Chương 5: PTVP",
        "summary": "PTVP tách biến, đẳng cấp, tuyến tính cấp 1 và phương trình Bernoulli.",
        "exam_weight": 0.36,
        "hotspot": True,
        "mastery": 0.38,
        "pos": (1200.0, 240.0),
        "citations": [{"file": "MT1003_De_Thi_GK_HK251.pdf", "pages": [5]}],
    },
]

MT1003_EDGES: list[tuple[str, str, str]] = [
    ("limits_continuity", "derivatives_taylor", "PREREQUISITE"),
    ("limits_continuity", "definite_integrals", "PREREQUISITE"),
    ("definite_integrals", "improper_integrals", "PREREQUISITE"),
    ("derivatives_taylor", "improper_integrals", "RELATED"),
    ("improper_integrals", "series_convergence", "PREREQUISITE"),
    ("definite_integrals", "ode_first_order", "PREREQUISITE"),
]


async def upsert_course_graph_and_mastery(
    session: AsyncSession,
    course_id: UUID,
    nodes_spec: list[dict],
    edges_spec: list[tuple[str, str, str]],
) -> dict[str, ConceptNode]:
    existing_nodes = {
        n.concept_key: n
        for n in (await session.execute(select(ConceptNode).where(ConceptNode.course_id == course_id))).scalars().all()
    }
    valid_keys = {spec["key"] for spec in nodes_spec}
    for old_key, old_node in list(existing_nodes.items()):
        if old_key not in valid_keys:
            await session.delete(old_node)
            del existing_nodes[old_key]
    await session.flush()
    now = datetime.now(timezone.utc)
    key_to_node: dict[str, ConceptNode] = {}

    for spec in nodes_spec:
        node = existing_nodes.get(spec["key"])
        if node is None:
            node = ConceptNode(
                course_id=course_id,
                concept_key=spec["key"],
                label=spec["label"],
                summary=spec["summary"],
                chapter=spec["chapter"],
                exam_weight=spec["exam_weight"],
                is_exam_hotspot=spec["hotspot"],
                source_citations_json=spec["citations"],
                pos_x=spec["pos"][0],
                pos_y=spec["pos"][1],
            )
            session.add(node)
            await session.flush()
        else:
            node.label = spec["label"]
            node.summary = spec["summary"]
            node.chapter = spec["chapter"]
            node.exam_weight = spec["exam_weight"]
            node.is_exam_hotspot = spec["hotspot"]
            node.source_citations_json = spec["citations"]
            node.pos_x = spec["pos"][0]
            node.pos_y = spec["pos"][1]
        key_to_node[spec["key"]] = node

        mastery = await session.get(UserConceptMastery, (DEMO_USER_ID, node.id))
        if mastery is None:
            session.add(
                UserConceptMastery(
                    user_id=DEMO_USER_ID,
                    concept_node_id=node.id,
                    mastery_score=spec["mastery"],
                    attempts_count=3 if spec["mastery"] > 0.5 else 2,
                    last_practiced_at=now - timedelta(hours=12),
                )
            )
        else:
            mastery.mastery_score = spec["mastery"]

    # Upsert edges cleanly
    existing_edges = {
        (e.source_node_id, e.target_node_id, e.edge_type)
        for e in (await session.execute(select(ConceptEdge).where(ConceptEdge.course_id == course_id))).scalars().all()
    }
    for src_k, dst_k, etype in edges_spec:
        src = key_to_node[src_k]
        dst = key_to_node[dst_k]
        if (src.id, dst.id, etype) not in existing_edges:
            session.add(
                ConceptEdge(
                    course_id=course_id,
                    source_node_id=src.id,
                    target_node_id=dst.id,
                    edge_type=etype,
                    weight=1.0,
                )
            )

    return key_to_node


async def upsert_documents_and_chunks(session: AsyncSession) -> None:
    docs_spec = [
        (
            COURSE_DSA_ID,
            "curr",
            "CO2003_De_Cuong_Mon_Hoc_2026.pdf",
            "demo-sha256-co2003-curr",
            12,
            [
                (
                    3,
                    "Chương 1: Phân tích thuật toán",
                    "[CO2003 — Đề cương 2026]",
                    "Môn CO2003 đánh giá độ phức tạp Big-O, định lý Master, cấu trúc cây cân bằng AVL/B-Tree, bảng băm và đồ thị có trọng số (Dijkstra, Prim, Kruskal).",
                ),
            ],
        ),
        (
            COURSE_DSA_ID,
            "slides",
            "CO2003_Slide_Ch05_AVL_BST.pdf",
            "demo-sha256-co2003-slide-ch05",
            42,
            [
                (
                    8,
                    "Chương 4: Cây nhị phân tìm kiếm (BST)",
                    "[CO2003 — Slide Chương 4-5]",
                    "Cây nhị phân tìm kiếm (BST) có tính chất mọi khóa cây con trái nhỏ hơn gốc và mọi khóa cây con phải lớn hơn gốc. Duyệt Inorder luôn cho dãy khóa tăng dần.",
                ),
                (
                    14,
                    "Chương 5: Cây AVL & 4 Phép quay cân bằng",
                    "[CO2003 — Slide Chương 5]",
                    "Cây AVL duy trì hệ số cân bằng BF = height(left) - height(right) trong {-1, 0, 1}. Khi chèn/xóa gây mất cân bằng, áp dụng 4 phép quay: LL (quay phải đơn), RR (quay trái đơn), LR (quay trái con trái rồi quay phải gốc), RL (quay phải con phải rồi quay trái gốc).",
                ),
            ],
        ),
        (
            COURSE_DSA_ID,
            "slides",
            "CO2003_Slide_Ch07_Graph_Dijkstra.pdf",
            "demo-sha256-co2003-slide-ch07",
            38,
            [
                (
                    22,
                    "Chương 7: Thuật toán Dijkstra",
                    "[CO2003 — Slide Chương 7]",
                    "Thuật toán Dijkstra tìm đường đi ngắn nhất từ 1 đỉnh nguồn trên đồ thị trọng số không âm bằng hàng đợi ưu tiên Min-Heap với độ phức tạp O((V+E) log V). Nếu có cạnh trọng số âm, Dijkstra có thể cho kết quả sai.",
                ),
                (
                    33,
                    "Chương 7: Cây khung nhỏ nhất Prim & Kruskal",
                    "[CO2003 — Slide Chương 7]",
                    "Kruskal sắp xếp cạnh theo trọng số tăng dần và dùng Union-Find (DSU) để tránh chu trình; Prim mở rộng cây khung từ một đỉnh bằng Min-Heap.",
                ),
            ],
        ),
        (
            COURSE_DSA_ID,
            "exam",
            "CO2003_De_Thi_GK_HK251.pdf",
            "demo-sha256-co2003-exam-gk251",
            6,
            [
                (
                    2,
                    "Đề thi Giữa kỳ HK251 — Câu 3 (Cây AVL)",
                    "[CO2003 — Đề thi thật HK251]",
                    "Câu 3 (2.5 điểm): Cho dãy khóa 30, 10, 20, 40, 50. Hãy vẽ cây AVL sau từng bước chèn và chỉ rõ tên phép quay (LR, RR) cùng hệ số cân bằng tại nút gốc.",
                ),
            ],
        ),
        (
            COURSE_DSA_ID,
            "exam",
            "CO2003_De_Thi_CK_HK242.pdf",
            "demo-sha256-co2003-exam-ck242",
            8,
            [
                (
                    5,
                    "Đề thi Cuối kỳ HK242 — Câu 5 (Dijkstra & Hashing)",
                    "[CO2003 — Đề thi thật HK242]",
                    "Câu 5 (3.0 điểm): Thực hiện thuật toán Dijkstra trên đồ thị 6 đỉnh từ đỉnh S, lập bảng khoảng cách dist[] sau mỗi bước lấy đỉnh khỏi Min-Heap.",
                ),
            ],
        ),
        (
            COURSE_CALC_ID,
            "slides",
            "MT1003_Slide_Tich_Phan_Suy_Rong.pdf",
            "demo-sha256-mt1003-slide-tpsr",
            34,
            [
                (
                    18,
                    "Chương 3: Tích phân suy rộng loại 1 & 2",
                    "[MT1003 — Slide Giải tích 1]",
                    "Tích phân suy rộng loại 1 có cận vô cực ∫[a, +∞) f(x)dx hội tụ khi giới hạn lim_{b->∞} tồn tại hữu hạn. Với hàm chuẩn 1/x^p trên [1, +∞), tích phân hội tụ khi và chỉ khi p > 1.",
                ),
            ],
        ),
        (
            COURSE_CALC_ID,
            "exam",
            "MT1003_De_Thi_GK_HK251.pdf",
            "demo-sha256-mt1003-exam-gk251",
            5,
            [
                (
                    4,
                    "Đề thi GK Giải tích 1 HK251 — Tích phân suy rộng",
                    "[MT1003 — Đề thi thật HK251]",
                    "Câu 4 (2.0 điểm): Xét sự hội tụ của tích phân suy rộng ∫[1, +∞) (x + 1)/(x^3 + 2x) dx bằng tiêu chuẩn so sánh giới hạn.",
                ),
            ],
        ),
    ]

    for course_id, doc_type, filename, sha, pages, chunks in docs_spec:
        existing = (
            await session.execute(
                select(Document).where(Document.course_id == course_id, Document.sha256_hash == sha)
            )
        ).scalar_one_or_none()
        if existing is None:
            doc = Document(
                course_id=course_id,
                user_id=DEMO_USER_ID,
                doc_type=doc_type,
                filename=filename,
                storage_uri=f"local://demo/{filename}",
                sha256_hash=sha,
                page_count=pages,
                status="READY",
            )
            session.add(doc)
            await session.flush()
            for page_no, section, prefix, content in chunks:
                session.add(
                    DocumentChunk(
                        document_id=doc.id,
                        course_id=course_id,
                        page_number=page_no,
                        section_title=section,
                        contextual_prefix=prefix,
                        content=content,
                        embedding=_deterministic_embedding(content, output_dim=768),
                    )
                )


async def upsert_exam_dna_reports(session: AsyncSession) -> None:
    reports = [
        (
            COURSE_DSA_ID,
            2,
            {
                "chapterWeights": [
                    {
                        "chapter": "Chương 5: Cây cân bằng (AVL & B-Tree)",
                        "weightPercent": 34,
                        "questionTypes": ["Vẽ cây sau phép quay LR/RL", "Tính hệ số cân bằng BF"],
                        "topConceptKeys": ["avl_rotations", "btree_indexing"],
                    },
                    {
                        "chapter": "Chương 7: Đồ thị & Đường đi ngắn nhất",
                        "weightPercent": 32,
                        "questionTypes": ["Chạy tay bảng Dijkstra", "Chọn cạnh MST Prim/Kruskal"],
                        "topConceptKeys": ["dijkstra_shortest_path", "graph_bfs_dfs", "mst_prim_kruskal"],
                    },
                    {
                        "chapter": "Chương 3 & 6: Sắp xếp, Heap & Bảng băm",
                        "weightPercent": 22,
                        "questionTypes": ["So sánh độ phức tạp", "Xử lý đụng độ Linear/Quadratic Probing"],
                        "topConceptKeys": ["sorting_quicksort_mergesort", "binary_heap", "hash_table_collisions"],
                    },
                    {
                        "chapter": "Chương 1 & 4: Big-O & BST cơ bản",
                        "weightPercent": 12,
                        "questionTypes": ["Đánh giá Big-O", "Duyệt Inorder/Postorder BST"],
                        "topConceptKeys": ["big_o_complexity", "bst_fundamentals"],
                    },
                ],
                "bloomDistribution": {"remember": 18, "understand": 37, "apply": 32, "analyze": 13},
                "strategicAdvice": (
                    "Đề thi CO2003 (HK251 & HK242) tập trung tới 66% điểm vào Cây AVL (4 phép quay) và Đồ thị "
                    "(Dijkstra, BFS/DFS). Bạn đang yếu ở AVL (34%) và Dijkstra (29%) — hãy ưu tiên ôn 2 node đỏ này trước kỳ thi Giữa kỳ."
                ),
            },
        ),
        (
            COURSE_CALC_ID,
            1,
            {
                "chapterWeights": [
                    {
                        "chapter": "Chương 3: Tích phân suy rộng & Ứng dụng",
                        "weightPercent": 42,
                        "questionTypes": ["Xét hội tụ tiêu chuẩn so sánh", "Tính diện tích/thể tích"],
                        "topConceptKeys": ["improper_integrals", "definite_integrals"],
                    },
                    {
                        "chapter": "Chương 5: Phương trình vi phân cấp 1",
                        "weightPercent": 31,
                        "questionTypes": ["PTVP tuyến tính cấp 1", "PTVP tách biến & Bernoulli"],
                        "topConceptKeys": ["ode_first_order"],
                    },
                    {
                        "chapter": "Chương 1 & 2: Giới hạn, L'Hôpital & Taylor",
                        "weightPercent": 27,
                        "questionTypes": ["Khai triển Maclaurin", "Khử dạng vô định"],
                        "topConceptKeys": ["derivatives_taylor", "limits_continuity"],
                    },
                ],
                "bloomDistribution": {"remember": 15, "understand": 35, "apply": 38, "analyze": 12},
                "strategicAdvice": (
                    "Đề Giải tích 1 HCMUT luôn có câu chốt điểm ở Tích phân suy rộng loại 1/2 (42%) và PTVP cấp 1 (31%). "
                    "Ôn kỹ tiêu chuẩn so sánh giới hạn để ăn chắc 2.0 điểm câu 4."
                ),
            },
        ),
    ]
    for cid, count, summary in reports:
        existing = (
            await session.execute(select(ExamDnaReport).where(ExamDnaReport.course_id == cid))
        ).scalar_one_or_none()
        if existing is None:
            session.add(ExamDnaReport(course_id=cid, analyzed_exams_count=count, summary_json=summary))
        else:
            existing.analyzed_exams_count = count
            existing.summary_json = summary


async def upsert_ready_mock_exam(session: AsyncSession, co2003_nodes: dict[str, ConceptNode]) -> None:
    title = "Đề thi thử Giữa kỳ CO2003 — Trọng tâm Exam DNA (HK251)"
    existing = (
        await session.execute(
            select(MockExam).where(MockExam.course_id == COURSE_DSA_ID, MockExam.title == title)
        )
    ).scalar_one_or_none()
    if existing is not None:
        return

    avl_id = str(co2003_nodes["avl_rotations"].id)
    bst_id = str(co2003_nodes["bst_fundamentals"].id)
    dijk_id = str(co2003_nodes["dijkstra_shortest_path"].id)
    heap_id = str(co2003_nodes["binary_heap"].id)
    sort_id = str(co2003_nodes["sorting_quicksort_mergesort"].id)
    hash_id = str(co2003_nodes["hash_table_collisions"].id)

    questions = [
        {
            "id": "q-demo-1",
            "conceptNodeId": avl_id,
            "conceptLabel": "Cây AVL & 4 Phép quay cân bằng",
            "difficulty": "Apply",
            "question": "Khi chèn lần lượt các khóa 30, 10, 20 vào cây AVL rỗng, phép quay nào cần thực hiện tại nút 30 để cân bằng lại cây?",
            "options": [
                "Quay đơn phải (LL)",
                "Quay kép trái-phải (LR): quay trái tại 10 rồi quay phải tại 30",
                "Quay đơn trái (RR)",
                "Quay kép phải-trái (RL): quay phải tại 20 rồi quay trái tại 30",
            ],
            "correctIndex": 1,
            "explanation": "Nút 20 nằm ở cây con phải của con trái (10) của nút mất cân bằng 30 → trường hợp LR, cần quay trái tại 10 rồi quay phải tại 30.",
            "citation": "CO2003_Slide_Ch05_AVL_BST.pdf — Trang 14",
        },
        {
            "id": "q-demo-2",
            "conceptNodeId": avl_id,
            "conceptLabel": "Cây AVL & 4 Phép quay cân bằng",
            "difficulty": "Understand",
            "question": "Hệ số cân bằng (Balance Factor) hợp lệ tại mọi nút của một cây AVL là tập giá trị nào?",
            "options": ["{0, 1}", "{-1, 0, 1}", "{-2, -1, 0, 1, 2}", "Mọi số nguyên không âm"],
            "correctIndex": 1,
            "explanation": "Theo định nghĩa cây AVL, hiệu chiều cao cây con trái và phải tại mọi nút luôn thuộc {-1, 0, 1}.",
            "citation": "CO2003_Slide_Ch05_AVL_BST.pdf — Trang 14",
        },
        {
            "id": "q-demo-3",
            "conceptNodeId": dijk_id,
            "conceptLabel": "Đường đi ngắn nhất Dijkstra",
            "difficulty": "Understand",
            "question": "Với đồ thị có V đỉnh, E cạnh trọng số không âm được lưu bằng danh sách kề và dùng Binary Min-Heap, độ phức tạp thuật toán Dijkstra là bao nhiêu?",
            "options": ["O(V^2)", "O((V + E) log V)", "O(V * E)", "O(V + E)"],
            "correctIndex": 1,
            "explanation": "Mỗi đỉnh được extract-min 1 lần O(V log V) và mỗi cạnh relax tối đa 1 lần O(E log V) → tổng O((V + E) log V).",
            "citation": "CO2003_Slide_Ch07_Graph_Dijkstra.pdf — Trang 22",
        },
        {
            "id": "q-demo-4",
            "conceptNodeId": dijk_id,
            "conceptLabel": "Đường đi ngắn nhất Dijkstra",
            "difficulty": "Remember",
            "question": "Điều kiện bắt buộc để thuật toán Dijkstra luôn tìm đúng đường đi ngắn nhất là gì?",
            "options": [
                "Đồ thị phải là đồ thị vô hướng",
                "Đồ thị không có chu trình",
                "Mọi cạnh đều có trọng số không âm",
                "Đồ thị phải đầy đủ (complete graph)",
            ],
            "correctIndex": 2,
            "explanation": "Dijkstra dựa trên tính chất tham lam: khi một đỉnh đã được chốt khoảng cách nhỏ nhất thì không thể giảm thêm nếu không có cạnh trọng số âm.",
            "citation": "CO2003_Slide_Ch07_Graph_Dijkstra.pdf — Trang 22",
        },
        {
            "id": "q-demo-5",
            "conceptNodeId": bst_id,
            "conceptLabel": "Cây nhị phân tìm kiếm (BST)",
            "difficulty": "Remember",
            "question": "Phép duyệt cây nào trên BST luôn xuất ra các khóa theo thứ tự tăng dần?",
            "options": ["Preorder (NLR)", "Inorder (LNR)", "Postorder (LRN)", "Level-order (BFS)"],
            "correctIndex": 1,
            "explanation": "Duyệt Inorder (Trái → Gốc → Phải) luôn đi qua các khóa nhỏ hơn gốc trước, rồi gốc, rồi lớn hơn gốc.",
            "citation": "CO2003_Slide_Ch05_AVL_BST.pdf — Trang 8",
        },
        {
            "id": "q-demo-6",
            "conceptNodeId": heap_id,
            "conceptLabel": "Binary Heap & Hàng đợi ưu tiên",
            "difficulty": "Understand",
            "question": "Độ phức tạp thời gian của thao tác BuildHeap (biến một mảng n phần tử bất kỳ thành Max-Heap theo phương pháp Floyd từ dưới lên) là bao nhiêu?",
            "options": ["O(n)", "O(n log n)", "O(log n)", "O(n^2)"],
            "correctIndex": 0,
            "explanation": "Nhờ đa số nút nằm gần lá có chiều cao nhỏ, tổng số phép so sánh khi ReheapDown từ n/2 về 1 hội tụ về O(n).",
            "citation": "CO2003_De_Thi_GK_HK251.pdf — Trang 4",
        },
        {
            "id": "q-demo-7",
            "conceptNodeId": sort_id,
            "conceptLabel": "QuickSort, MergeSort & HeapSort",
            "difficulty": "Understand",
            "question": "Thuật toán sắp xếp nào vừa có độ phức tạp trường hợp xấu nhất O(n log n), vừa đảm bảo tính ổn định (stable)?",
            "options": ["QuickSort", "HeapSort", "MergeSort", "SelectionSort"],
            "correctIndex": 2,
            "explanation": "MergeSort luôn chạy O(n log n) ở mọi trường hợp và giữ nguyên thứ tự tương đối của các phần tử bằng nhau.",
            "citation": "CO2003_De_Thi_GK_HK251.pdf — Trang 1",
        },
        {
            "id": "q-demo-8",
            "conceptNodeId": hash_id,
            "conceptLabel": "Bảng băm & Xử lý đụng độ",
            "difficulty": "Apply",
            "question": "Trong kỹ thuật Open Addressing (địa chỉ mở), hiện tượng cụm sơ cấp (primary clustering) xảy ra rõ nhất với phương pháp thăm dò nào?",
            "options": ["Separate Chaining", "Linear Probing (dò tuyến tính)", "Double Hashing", "Cuckoo Hashing"],
            "correctIndex": 1,
            "explanation": "Linear Probing kiểm tra liên tiếp h(k)+1, h(k)+2,... nên các khối ô đã chiếm dễ dính liền nhau thành cụm dài.",
            "citation": "CO2003_De_Thi_CK_HK242.pdf — Trang 3",
        },
    ]

    session.add(
        MockExam(
            course_id=COURSE_DSA_ID,
            user_id=DEMO_USER_ID,
            period="midterm",
            difficulty="sample_match",
            based_on_sample=True,
            sample_source="CO2003_De_Thi_GK_HK251.pdf",
            title=title,
            question_count=len(questions),
            duration_minutes=30,
            questions_json=questions,
            status="READY",
        )
    )


async def _main() -> None:
    if get_settings().database_url.startswith("sqlite"):
        engine = get_engine()
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)

    factory = get_session_factory()
    async with factory() as session:
        await seed_demo_data(session)
        co2003_nodes = await upsert_course_graph_and_mastery(session, COURSE_DSA_ID, CO2003_NODES, CO2003_EDGES)
        await upsert_course_graph_and_mastery(session, COURSE_CALC_ID, MT1003_NODES, MT1003_EDGES)
        await upsert_documents_and_chunks(session)
        await upsert_exam_dna_reports(session)
        await upsert_ready_mock_exam(session, co2003_nodes)
        await session.commit()

    print(
        "Rich Showcase Demo seeded successfully: "
        "10 CO2003 nodes + 6 MT1003 nodes + 18 edges + Mastery Heatmap + "
        "7 READY docs + Exam DNA reports + 1 READY 8-question Mock Exam!"
    )


if __name__ == "__main__":
    asyncio.run(_main())
