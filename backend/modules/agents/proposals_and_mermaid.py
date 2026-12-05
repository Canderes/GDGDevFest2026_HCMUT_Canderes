"""HITL Proposals (Idempotent Confirm/Reject) + 1-Shot Mermaid Self-Healing Repair."""

from __future__ import annotations

import re
from datetime import date, timedelta
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from core.schemas import AppError, CamelModel
from core.vertex_gateway import VertexGateway
from db.models import AgentProposal, StudySchedule


class ProposalConfirmResponse(CamelModel):
    ok: bool = True
    already_committed: bool = False


class ProposalRejectResponse(CamelModel):
    ok: bool = True


class MermaidRepairRequest(CamelModel):
    broken_code: str
    parser_error: str


class MermaidRepairResponse(CamelModel):
    repaired_code: str


async def confirm_proposal(
    session: AsyncSession,
    *,
    user_id: UUID,
    proposal_id: str,
) -> ProposalConfirmResponse:
    """Idempotent HITL confirmation: repeated clicks never duplicate schedules."""
    proposal = await session.get(AgentProposal, proposal_id)
    if proposal is None or proposal.user_id != user_id:
        raise AppError("NOT_FOUND", "Không tìm thấy đề xuất cần xác nhận.", status_code=404)

    if proposal.status == "CONFIRMED":
        return ProposalConfirmResponse(ok=True, already_committed=True)
    if proposal.status == "REJECTED":
        raise AppError("VALIDATION_ERROR", "Đề xuất này đã bị hủy trước đó.", status_code=409)

    # Commit PROPOSE_SCHEDULE items idempotently
    if proposal.action_type == "PROPOSE_SCHEDULE":
        payload = proposal.payload_json or {}
        sessions = payload.get("sessions") or []
        course_id = proposal.course_id
        if course_id is not None:
            for idx, item in enumerate(sessions):
                unique_pid = f"{proposal.proposal_id}:{idx}"
                exists = (
                    await session.execute(
                        select(StudySchedule).where(StudySchedule.proposal_id == unique_pid)
                    )
                ).scalar_one_or_none()
                if exists is not None:
                    continue
                raw_date = str(item.get("scheduledDate") or "")
                try:
                    sched_date = date.fromisoformat(raw_date)
                except ValueError:
                    sched_date = date.today() + timedelta(days=idx + 1)

                node_ids: list[UUID] = []
                for raw_nid in item.get("conceptNodeIds") or []:
                    try:
                        node_ids.append(UUID(str(raw_nid)))
                    except ValueError:
                        continue

                session.add(
                    StudySchedule(
                        user_id=user_id,
                        course_id=course_id,
                        concept_node_ids=node_ids,
                        title=str(item.get("title") or "Phiên ôn tập đề xuất bởi AI"),
                        scheduled_date=sched_date,
                        duration_minutes=int(item.get("durationMinutes") or 45),
                        priority_score=float(item.get("priorityScore") or 0.7),
                        status="PLANNED",
                        proposal_id=unique_pid,
                    )
                )

    proposal.status = "CONFIRMED"
    await session.commit()
    return ProposalConfirmResponse(ok=True, already_committed=False)


async def reject_proposal(
    session: AsyncSession,
    *,
    user_id: UUID,
    proposal_id: str,
) -> ProposalRejectResponse:
    proposal = await session.get(AgentProposal, proposal_id)
    if proposal is None or proposal.user_id != user_id:
        raise AppError("NOT_FOUND", "Không tìm thấy đề xuất.", status_code=404)
    if proposal.status == "PENDING":
        proposal.status = "REJECTED"
        await session.commit()
    return ProposalRejectResponse(ok=True)


def _strip_mermaid_fences(text: str) -> str:
    cleaned = text.strip()
    cleaned = re.sub(r"^```(?:mermaid)?\s*", "", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"\s*```$", "", cleaned)
    return cleaned.strip()


def _deterministic_mermaid_repair(broken_code: str) -> str:
    """Clean fallback sanitizer for MOCK_AI=true or upstream AI failure."""
    lines = [ln.strip() for ln in broken_code.splitlines() if ln.strip()]
    header = "flowchart TD"
    body_lines: list[str] = []
    for ln in lines:
        if re.match(r"^(flowchart|graph)\s+(TD|LR|TB|RL)", ln, flags=re.IGNORECASE):
            header = ln.replace("graph ", "flowchart ")
            continue
        fixed = ln.replace("->", "-->").replace("—>", "-->")
        # Ensure dangling arrow gets a target node
        if fixed.endswith("-->"):
            fixed = f'{fixed} Z["Kết thúc"]'
        body_lines.append(f"    {fixed}")
    if not body_lines:
        body_lines = ['    A["Khái niệm chính"] --> B["Bước áp dụng"]']
    return "\n".join([header, *body_lines])


async def repair_mermaid_code(
    gateway: VertexGateway,
    *,
    user_id: UUID,
    body: MermaidRepairRequest,
) -> MermaidRepairResponse:
    """Single-shot Mermaid syntax repair using Gemini Flash-Lite (max_output_tokens=512)."""
    if gateway.settings.mock_ai:
        return MermaidRepairResponse(repaired_code=_deterministic_mermaid_repair(body.broken_code))

    prompt = (
        "Sửa lỗi cú pháp sơ đồ Mermaid sau đây. CHỈ trả về mã Mermaid hợp lệ (không giải thích, không markdown fence).\n"
        f"<student_input>\n{body.broken_code[:1500]}\n</student_input>\n"
        f"Lỗi parser: {body.parser_error[:400]}"
    )
    try:
        resp = await gateway.generate_text(
            prompt,
            task_tier="lite",
            max_output_tokens=512,
            user_id=user_id,
            module="m2",
        )
        repaired = _strip_mermaid_fences(resp.text)
        if repaired:
            return MermaidRepairResponse(repaired_code=repaired)
    except Exception:
        pass
    return MermaidRepairResponse(repaired_code=_deterministic_mermaid_repair(body.broken_code))
