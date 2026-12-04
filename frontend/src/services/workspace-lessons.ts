import { LearningStyle } from "@/contracts/api";

export interface LessonQuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface LessonConceptUnit {
  id: string;
  conceptNodeId: string;
  title: string;
  durationMinutes: number;
  citation: string;
  mermaidTitle?: string;
  mermaidCode?: string;
  contentByStyle: Record<
    LearningStyle,
    {
      intro: string;
      keyPoints: string[];
      exampleTitle: string;
      exampleBody: string;
    }
  >;
  quiz: LessonQuizQuestion[]; // Exactly 4 targeted understanding-check questions per concept
}

export interface StudyBadge {
  id: string;
  title: string;
  subtitle: string;
  requirementDays: number;
  icon: "flame" | "zap" | "award" | "crown" | "shield";
  unlocked: boolean;
}

export interface SchoolCalendarEvent {
  id: string;
  date: string; // YYYY-MM-DD
  time: string;
  title: string;
  courseCode: string;
  type: "exam" | "deadline" | "lab" | "study";
}

export const SCHOOL_EVENTS: SchoolCalendarEvent[] = [
  { id: "ev-1", date: "2026-12-05", time: "09:00", title: "Lab 4: Cài đặt Cây AVL (C++)", courseCode: "CO2003", type: "lab" },
  { id: "ev-2", date: "2026-12-06", time: "20:00", title: "Phiên ôn trọng tâm 4 phép xoay AVL", courseCode: "CO2003", type: "study" },
  { id: "ev-3", date: "2026-12-07", time: "23:59", title: "Hạn nộp BTL Giải tích 1 — Chương 4", courseCode: "MT1003", type: "deadline" },
  { id: "ev-4", date: "2026-12-09", time: "19:30", title: "Ôn Bảng băm & Double Hashing", courseCode: "CO2003", type: "study" },
  { id: "ev-5", date: "2026-12-11", time: "14:00", title: "Review đề thi mẫu giữa kỳ CO2003", courseCode: "CO2003", type: "study" },
  { id: "ev-6", date: "2026-12-13", time: "07:30", title: "THI GIỮA KỲ — Cấu trúc Dữ liệu & Giải thuật", courseCode: "CO2003", type: "exam" },
  { id: "ev-7", date: "2026-12-18", time: "09:30", title: "THI CUỐI KỲ — Giải tích 1 (H6-304)", courseCode: "MT1003", type: "exam" },
];

export const STUDY_BADGES: StudyBadge[] = [
  { id: "b-3", title: "Khởi động Nhịp học", subtitle: "Duy trì chuỗi 3 ngày liên tiếp", requirementDays: 3, icon: "zap", unlocked: true },
  { id: "b-7", title: "Bền bỉ 1 Tuần", subtitle: "Hoàn thành Active Recall 7 ngày", requirementDays: 7, icon: "shield", unlocked: true },
  { id: "b-12", title: "Chiến thần Kiên định", subtitle: "Chuỗi 12 ngày học không ngắt quãng", requirementDays: 12, icon: "flame", unlocked: true },
  { id: "b-21", title: "Thói quen Vàng", subtitle: "Đạt mốc 21 ngày luyện trí nhớ", requirementDays: 21, icon: "award", unlocked: false },
  { id: "b-30", title: "Bậc thầy Second Brain", subtitle: "Chinh phục chuỗi 30 ngày liên tục", requirementDays: 30, icon: "crown", unlocked: false },
];

export const TASK_LESSONS: Record<string, LessonConceptUnit[]> = {
  co2003: [
    {
      id: "unit-avl-1",
      conceptNodeId: "n_avl",
      title: "Concept 1: Hệ số cân bằng & Nhận diện 4 dạng lệch AVL",
      durationMinutes: 15,
      citation: "Slide_Ch3_BST_AVL_RedBlack.pdf — Trang 20–24",
      mermaidTitle: "Phân loại nhanh 4 dạng lệch của Cây AVL",
      mermaidCode: `flowchart TD
    A["Kiểm tra Balance Factor = h(Trái) - h(Phải)"] --> B{"|BF| > 1 ?"}
    B -->|"BF = +2 (Lệch Trái)"| C{"BF của con trái?"}
    B -->|"BF = -2 (Lệch Phải)"| D{"BF của con phải?"}
    C -->|"≥ 0"| E["Dạng LL → Xoay Phải đơn"]
    C -->|"< 0"| F["Dạng LR → Xoay Trái con trái, rồi Xoay Phải gốc"]
    D -->|"≤ 0"| G["Dạng RR → Xoay Trái đơn"]
    D -->|"> 0"| H["Dạng RL → Xoay Phải con phải, rồi Xoay Trái gốc"]`,
      contentByStyle: {
        visual_examples: {
          intro:
            "Hãy tưởng tượng mỗi node AVL như một chiếc cân đòn: chiều cao nhánh trái và nhánh phải chỉ được lệch tối đa 1 tầng. Ngay khi chèn khóa mới làm cân nghiêng ±2, ta chỉ cần nhìn đúng 2 bước đi đầu tiên từ node mất cân bằng xuống phía nhánh nặng hơn để gọi tên dạng lệch.",
          keyPoints: [
            "Balance Factor: BF(u) = height(u->left) - height(u->right). Hợp lệ khi BF ∈ {-1, 0, +1}.",
            "Nhìn 2 nhánh liên tiếp từ node lệch: Trái-Trái (LL) và Phải-Phải (RR) là đường thẳng → chỉ cần 1 phép xoay đơn.",
            "Trái-Phải (LR) và Phải-Trái (RL) có hình gấp khúc zic-zac → luôn xoay con trước để duỗi thẳng, sau đó mới xoay gốc.",
          ],
          exampleTitle: "Ví dụ trực quan: Chèn lần lượt 30 → 10 → 20",
          exampleBody:
            "1. Chèn 30 (gốc), chèn 10 (trái của 30), chèn 20 (phải của 10).\n2. Tại 30: h(trái)=2, h(phải)=0 ⇒ BF = +2.\n3. Tại con trái 10: h(trái)=0, h(phải)=1 ⇒ BF = -1.\n4. Dấu đối nhau (+2 và -1) ⇒ Dạng LR! Xoay trái tại 10 (được 30-20-10), rồi xoay phải tại 30 ⇒ Gốc mới là 20, trái 10, phải 30.",
        },
        formal_theory: {
          intro:
            "Cây AVL là cây tìm kiếm nhị phân tự cân bằng thỏa mãn bất biến |h(T_L) - h(T_R)| ≤ 1 tại mọi đỉnh v ∈ V. Bất biến này đảm bảo số đỉnh tối thiểu của cây AVL chiều cao h tuân theo dãy Fibonacci N(h) = N(h-1) + N(h-2) + 1.",
          keyPoints: [
            "Chiều cao tối đa bị chặn trên chặt bởi h < 1.44 · log2(n + 2) - 0.328 ⇒ mọi thao tác tìm kiếm luôn O(log n).",
            "Phép xoay bảo toàn thứ tự duyệt trung tố (Inorder Traversal): ∀x ∈ T1, y ∈ T2, z ∈ T3: x < k_A < y < k_B < z.",
            "Sau khi chèn 1 khóa mới, tối đa 1 phép xoay (đơn hoặc kép) khôi phục chiều cao ban đầu của cây con.",
          ],
          exampleTitle: "Chứng minh nhanh bất biến bảo toàn BST khi Xoay Phải",
          exampleBody:
            "Giả sử gốc y có con trái x; cây con của x là (T1, T2) và con phải y là T3.\nThứ tự trước khi xoay: T1 < x < T2 < y < T3.\nSau khi gắn x->right = y và y->left = T2, duyệt Inorder vẫn cho chính xác T1 < x < T2 < y < T3.",
        },
        practice_first: {
          intro:
            "Trong đề thi CO2003, câu AVL chiếm tới 34% trọng số và hầu như luôn yêu cầu vẽ cây sau chuỗi Insert/Delete. Mẹo ăn điểm tuyệt đối: chỉ cập nhật BF ngược từ lá vừa chèn lên gốc và dừng ngay ở node đầu tiên có |BF| = 2.",
          keyPoints: [
            "Bẫy hay mất điểm #1: Xoay xong quên gán lại subtree trung gian T2 (y->left = x->right).",
            "Bẫy hay mất điểm #2: Trong thao tác Delete, phải kiểm tra tiếp lên tận gốc — KHÔNG dừng sau 1 lần xoay như Insert!",
            "Mẹo trắc nghiệm nhanh: Trong 3 giá trị tạo thế lệch (VD: 30, 10, 20), giá trị Ở GIỮA (20) luôn là node lên làm gốc sau khi xoay!",
          ],
          exampleTitle: "Mẹo giải trong 5 giây (Câu thi mẫu HK251)",
          exampleBody:
            "Đề: Chèn 50, 70, 60 vào cây AVL rỗng.\nNhìn nhanh 3 khóa: 50 < 60 < 70 → 60 là giá trị trung vị ⇒ Gốc mới chắc chắn là 60, trái 50, phải 70 (phép xoay RL).",
        },
      },
      quiz: [
        {
          id: "q-avl-1",
          question: "Giá trị Balance Factor (BF) nào sau đây báo hiệu một node trong cây AVL bị mất cân bằng lệch Trái?",
          options: ["BF = -1", "BF = 0", "BF = +2", "BF = -2"],
          correctIndex: 2,
          explanation: "Theo quy ước BF = h(Trái) - h(Phải), BF = +2 nghĩa là nhánh trái cao hơn nhánh phải 2 tầng.",
        },
        {
          id: "q-avl-2",
          question: "Khi chèn chuỗi khóa 40, 20, 30 vào cây AVL rỗng, node nào sẽ trở thành gốc sau khi cân bằng?",
          options: ["40", "20", "30", "Không có phép xoay nào xảy ra"],
          correctIndex: 2,
          explanation: "Đây là cấu hình lệch LR (40 → trái 20 → phải 30). Xoay trái tại 20 rồi xoay phải tại 40 đưa 30 lên làm gốc.",
        },
        {
          id: "q-avl-3",
          question: "Trong hàm rightRotate(y) với x = y->left, cây con phải cũ của x (T2) phải được nối vào đâu để không mất dữ liệu?",
          options: ["x->left", "y->left", "y->right", "Bị xóa bỏ"],
          correctIndex: 1,
          explanation: "Mọi khóa trong T2 đều lớn hơn x và nhỏ hơn y nên vị trí duy nhất hợp lệ sau khi xoay là y->left.",
        },
        {
          id: "q-avl-4",
          question: "Điểm khác biệt quan trọng nhất giữa Insert và Delete trên cây AVL về số lần xoay là gì?",
          options: [
            "Insert cần tối đa O(log n) phép xoay, Delete chỉ cần 1",
            "Insert tối đa 1 phép xoay đơn/kép, còn Delete có thể cần tới O(log n) phép xoay lên tận gốc",
            "Cả hai luôn cần đúng 2 phép xoay",
            "Delete không bao giờ làm mất cân bằng cây AVL",
          ],
          correctIndex: 1,
          explanation: "Khi xóa, chiều cao cây con giảm có thể làm node cha phía trên tiếp tục lệch ±2, lan truyền lên tới tận gốc.",
        },
      ],
    },
    {
      id: "unit-avl-2",
      conceptNodeId: "n_rbt",
      title: "Concept 2: So sánh Cây AVL & Cây Đỏ-Đen (Red-Black Tree)",
      durationMinutes: 12,
      citation: "Slide_Ch3_BST_AVL_RedBlack.pdf — Trang 35–41",
      contentByStyle: {
        visual_examples: {
          intro:
            "Nếu cây AVL là người cầu toàn (ép 2 nhánh luôn cao gần bằng nhau), thì Red-Black Tree thực dụng hơn: chỉ cần nhánh dài nhất không quá gấp đôi nhánh ngắn nhất, đổi lại ít phải xoay cây hơn hẳn khi thêm/xóa dữ liệu liên tục.",
          keyPoints: [
            "5 luật màu: Gốc Đen, lá NIL Đen, không có 2 node Đỏ kề nhau, mọi đường tới NIL có cùng Black-Height.",
            "Cây AVL tìm kiếm nhanh hơn nhẹ vì cây thấp hơn (≤ 1.44 log n vs ≤ 2 log n của RBT).",
            "Cây Red-Black thắng ở hệ thống ghi/xóa nhiều (như std::map C++, Linux CFS) vì Delete chỉ tốn tối đa 3 phép xoay.",
          ],
          exampleTitle: "Quy tắc chọn nhanh trong bài toán thực tế",
          exampleBody:
            "• Từ điển tra cứu nhiều, ít cập nhật → chọn AVL.\n• Bảng lập lịch tiến trình OS / std::map thêm xóa liên tục → chọn Red-Black Tree.",
        },
        formal_theory: {
          intro:
            "Nhờ tính chất không tồn tại hai đỉnh Đỏ liên tiếp và mọi đường đi từ gốc tới lá NIL có cùng số đỉnh Đen bh(x), số đỉnh trong cây con gốc x tối thiểu là 2^{bh(x)} - 1, từ đó suy ra chiều cao h ≤ 2·log2(n + 1).",
          keyPoints: [
            "Mọi thao tác Search, Insert, Delete đều đảm bảo O(log n) trong trường hợp xấu nhất.",
            "Thao tác chèn sửa vi phạm Red-Red bằng Recoloring (khi Uncle Đỏ) hoặc Rotation + Recolor (khi Uncle Đen).",
          ],
          exampleTitle: "So sánh tiệm cận số phép xoay",
          exampleBody: "AVL Delete: O(log n) rotations.\nRed-Black Delete: O(1) — tối đa 3 rotations (chỉ đổi màu lan lên trên).",
        },
        practice_first: {
          intro:
            "Câu hỏi trắc nghiệm Red-Black Tree trong đề thi thường hỏi về 5 tính chất màu sắc và tình huống Uncle màu Đỏ vs Đen khi chèn node mới (mặc định node mới chèn luôn có màu ĐỎ).",
          keyPoints: [
            "Node mới chèn vào RBT luôn gán màu ĐỎ để không phá vỡ Black-Height.",
            "Gặp Cha Đỏ + Chú (Uncle) Đỏ → chỉ cần ĐỔI MÀU (Cha & Chú sang Đen, Ông sang Đỏ), KHÔNG xoay!",
            "Gặp Cha Đỏ + Chú Đen → mới phải XOAY + đổi màu.",
          ],
          exampleTitle: "Checklist 3 giây khi gặp câu hỏi RBT",
          exampleBody: "1. Gốc có Đen không?\n2. Có cặp Đỏ-Đỏ nào không?\n3. Đếm số node Đen trên 2 đường ngắn nhất & dài nhất có bằng nhau không?",
        },
      },
      quiz: [
        {
          id: "q-rbt-1",
          question: "Khi chèn một node mới vào cây Đỏ-Đen (không phải gốc), màu mặc định ban đầu của node đó là gì?",
          options: ["Màu Đen", "Màu Đỏ", "Cùng màu với node cha", "Ngẫu nhiên"],
          correctIndex: 1,
          explanation: "Gán màu Đỏ giúp không làm thay đổi số node Đen (Black-Height) trên đường đi tới lá NIL.",
        },
        {
          id: "q-rbt-2",
          question: "Trong Red-Black Tree, nếu node mới chèn có Cha màu Đỏ và Chú (Uncle) màu Đỏ, ta xử lý thế nào?",
          options: [
            "Xoay Trái tại Ông",
            "Xoay Phải tại Cha",
            "Đổi màu Cha & Chú thành Đen, Ông thành Đỏ (không xoay)",
            "Xóa node Chú",
          ],
          correctIndex: 2,
          explanation: "Trường hợp Uncle Đỏ chỉ cần Recoloring và kiểm tra tiếp tại node Ông.",
        },
        {
          id: "q-rbt-3",
          question: "Chiều cao tối đa của cây Đỏ-Đen gồm n nút bị chặn trên bởi công thức nào?",
          options: ["log2(n)", "2 · log2(n + 1)", "n / 2", "sqrt(n)"],
          correctIndex: 1,
          explanation: "Vì không có 2 node Đỏ liên tiếp, số node Đen ít nhất bằng h/2 ⇒ n ≥ 2^(h/2) - 1 ⇒ h ≤ 2·log2(n+1).",
        },
        {
          id: "q-rbt-4",
          question: "Vì sao thư viện chuẩn std::map trong C++ ưu tiên dùng Red-Black Tree thay vì AVL?",
          options: [
            "RBT không cần bộ nhớ lưu màu",
            "RBT có thao tác Insert/Delete tốn ít phép xoay hơn (O(1) rotation khi xóa)",
            "RBT luôn có chiều cao thấp hơn AVL",
            "AVL không hỗ trợ khóa số nguyên",
          ],
          correctIndex: 1,
          explanation: "Red-Black Tree cân bằng lỏng hơn AVL nhưng giảm mạnh số phép xoay khi thêm/xóa liên tục.",
        },
      ],
    },
  ],
  mt1003: [
    {
      id: "unit-int-1",
      conceptNodeId: "m_improper",
      title: "Concept 1: Phân loại & Xét hội tụ Tích phân Suy rộng",
      durationMinutes: 15,
      citation: "Slide_Ch4_TichPhan_SuyRong.pdf — Trang 21–33",
      mermaidTitle: "Quy trình nhận diện & xét hội tụ Tích phân Suy rộng",
      mermaidCode: `flowchart TD
    A["Tích phân ∫_a^b f(x)dx"] --> B{"Cận có ±∞ không?"}
    B -->|"Có"| C["Suy rộng Loại 1: So sánh với 1/x^p (Hội tụ khi p > 1)"]
    B -->|"Không"| D{"f(x) có điểm không bị chặn trong [a,b]?"}
    D -->|"Có"| E["Suy rộng Loại 2: So sánh với 1/(x-a)^p (Hội tụ khi p < 1)"]
    D -->|"Không"| F["Tích phân xác định thông thường"]`,
      contentByStyle: {
        visual_examples: {
          intro:
            "Đừng bao giờ cắm đầu tính nguyên hàm ngay! Với tích phân suy rộng, việc đầu tiên là tìm 'điểm nguy hiểm' (cận vô cực hoặc điểm làm mẫu bằng 0) rồi thay bằng giới hạn lim.",
          keyPoints: [
            "Loại 1 (cận ra +∞): ∫_1^{+∞} dx/x^p hội tụ khi p > 1 (đuôi phải giảm đủ nhanh!).",
            "Loại 2 (bùng nổ tại cận a): ∫_0^1 dx/x^p hội tụ khi p < 1 (ngược dấu hoàn toàn với Loại 1!).",
            "Nếu điểm bất thường c nằm GIỮA (a, b), bắt buộc tách thành ∫_a^c + ∫_c^b và CẢ HAI phải hội tụ.",
          ],
          exampleTitle: "Bẫy kinh điển cần nhớ",
          exampleBody:
            "Xét ∫_{-1}^1 (1/x²) dx: Nếu áp dụng Newton-Leibniz mù quáng sẽ ra -1 - 1 = -2 (vô lý vì 1/x² > 0!). Điểm x = 0 là điểm gián đoạn ở giữa ⇒ Tách tại 0, thấy p = 2 ≥ 1 ⇒ PHÂN KỲ!",
        },
        formal_theory: {
          intro:
            "Tích phân suy rộng loại 1 và loại 2 được định nghĩa thông qua giới hạn của tích phân Riemann trên đoạn đóng thu hẹp. Tiêu chuẩn so sánh dạng giới hạn cho phép thay f(x) bằng hàm vô cùng bé/lớn tương đương g(x) khi f, g > 0.",
          keyPoints: [
            "Nếu lim f(x)/g(x) = k ∈ (0, +∞) thì ∫f và ∫g cùng hội tụ hoặc cùng phân kỳ.",
            "Hội tụ tuyệt đối (∫|f| hội tụ) suy ra hội tụ; chiều ngược lại không nhất thiết đúng.",
          ],
          exampleTitle: "Áp dụng tương đương vô cùng bé",
          exampleBody: "Khi x → 0+, sin(x) ~ x và ln(1+x) ~ x, giúp rút gọn nhanh bậc p của mẫu số.",
        },
        practice_first: {
          intro:
            "48% điểm đề thi cuối kỳ Giải tích 1 rơi vào Chương 4. Học thuộc đúng 2 bất đẳng thức ngược chiều (Loại 1: p > 1; Loại 2: p < 1) là giải quyết được hơn một nửa số câu trắc nghiệm hội tụ.",
          keyPoints: [
            "Loại 1 (∞ to lớn) → cần p LỚN hơn 1 (p > 1).",
            "Loại 2 (0 nhỏ bé) → cần p NHỎ hơn 1 (p < 1).",
            "Luôn kiểm tra mẫu số có nghiệm nằm giữa [a, b] hay không trước khi tính!",
          ],
          exampleTitle: "Câu thi mẫu HK251",
          exampleBody: "∫_1^{+∞} 1/(x^2 + 3x) dx ~ ∫_1^{+∞} 1/x^2 dx có p = 2 > 1 ⇒ Hội tụ ngay trong 3 giây.",
        },
      },
      quiz: [
        {
          id: "q-mt-1",
          question: "Tích phân suy rộng loại 1: ∫_1^{+∞} (1 / x^p) dx hội tụ khi và chỉ khi:",
          options: ["p < 1", "p ≤ 1", "p > 1", "p ≥ 1"],
          correctIndex: 2,
          explanation: "Tích phân loại 1 tại +∞ hội tụ khi và chỉ khi p > 1.",
        },
        {
          id: "q-mt-2",
          question: "Tích phân suy rộng loại 2: ∫_0^1 (1 / √x) dx có tính chất nào?",
          options: ["Phân kỳ vì mẫu bằng 0 tại x=0", "Hội tụ (p = 1/2 < 1) và bằng 2", "Hội tụ và bằng 1", "Không xác định"],
          correctIndex: 1,
          explanation: "Đây là loại 2 với p = 1/2 < 1 nên hội tụ: [2√x]_0^1 = 2.",
        },
        {
          id: "q-mt-3",
          question: "Tại sao không được áp dụng trực tiếp công thức Newton-Leibniz cho ∫_{-1}^1 (1/x²) dx?",
          options: [
            "Vì cận dưới là số âm",
            "Vì hàm 1/x² không bị chặn tại điểm x = 0 nằm giữa [-1, 1]",
            "Vì 1/x² không có nguyên hàm sơ cấp",
            "Vẫn áp dụng trực tiếp được",
          ],
          correctIndex: 1,
          explanation: "Phải tách tại điểm bất thường x = 0 thành 2 tích phân suy rộng loại 2 (cả hai đều phân kỳ).",
        },
        {
          id: "q-mt-4",
          question: "Khi x → +∞, để xét hội tụ ∫_2^{+∞} (x / (x³ + 5)) dx ta nên so sánh với hàm chuẩn nào?",
          options: ["1 / x", "1 / x² (p = 2 > 1 ⇒ Hội tụ)", "1 / x³", "1 / √x"],
          correctIndex: 1,
          explanation: "Bậc tử là 1, bậc mẫu là 3 ⇒ tương đương 1/x² khi x → +∞, có p = 2 > 1 nên hội tụ.",
        },
      ],
    },
  ],
};
