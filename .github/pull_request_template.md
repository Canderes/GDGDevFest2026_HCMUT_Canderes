## 1. Thông tin Module & Phạm vi
- **Module:** `M0` / `M1` / `M2` / `M3` (chọn 1)
- **Liên kết Spec:** `specs/m<X>-.../SPEC.md`
- **Loại thay đổi:** `feat` / `fix` / `refactor` / `test` / `docs`

## 2. Tóm tắt Thiết kế (Design Summary)
- Bài toán giải quyết & cách tiếp cận thuật toán/kỹ thuật:
- Danh sách file tạo mới / chỉnh sửa (xác nhận 100% nằm trong `Exclusive Write Scope`):

## 3. Kiểm tra Hợp đồng & Ràng buộc (Contract & Compliance Checklist)
- [ ] Chỉ chỉnh sửa file thuộc phạm vi module của mình (không sửa trái phép `specs/00-shared-contracts.md` hay module khác).
- [ ] **100% Google AI Models** (không import OpenAI / Anthropic / SDK ngoài Google).
- [ ] Mọi lời gọi AI đều đi qua `backend/core/vertex_gateway.py` (hoặc gọi đúng API Backend đối với M3).
- [ ] Không phát sinh dịch vụ Google Cloud tính phí cố định theo giờ (bảo vệ ngân sách \$5).
- [ ] Không có hardcoded API key, credential JSON hay secret trong diff.
- [ ] Tuân thủ các kỹ thuật SOTA trong `.agents/rules/04-sota-quality-and-security.md`.

## 4. Bằng chứng Kiểm thử (Verification & Test Evidence)
> **Bắt buộc dán output lệnh chạy thực tế (chạy với `MOCK_AI=true`):**
```text
# Dán kết quả pytest / npm run typecheck / vitest / contract check tại đây
```

## 5. Cập nhật Handoff & Checkpoints
- [ ] Đã cập nhật `specs/m<X>-.../HANDOFF.md` (việc xong, việc tiếp theo, lưu ý cho phiên sau).
- [ ] Đã cập nhật `specs/m<X>-.../CHECKPOINTS.md` (trạng thái + notes về lỗi gặp phải nếu có).
- [ ] **Yêu cầu thay đổi Contract cho M0 (nếu có):** *(Ghi rõ hoặc ghi "Không có")*
