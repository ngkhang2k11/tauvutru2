import type { RoomId } from './types';

export interface StoryChapter {
  id: string;
  numeral: string;
  title: string;
  subtitle: string;
  modeTag: 'Cổ điển' | 'Cầm cự' | 'Đại dịch';
  accent: string;
  paragraphs: string[];
  objectiveHint: string;
}

export interface BlackBoxLog {
  id: string;
  code: string;
  roomId: RoomId;
  roomLabel: string;
  author: string;
  role: string;
  timestamp: string;
  title: string;
  content: string;
}

export const STORY_CHAPTERS: StoryChapter[] = [
  {
    id: 'ch_drift',
    numeral: 'CHƯƠNG I',
    title: 'Lệch Quỹ Đạo Kepler-9',
    subtitle: 'Tín hiệu mất liên lạc · 04:17 UTC, năm 2149',
    modeTag: 'Cầm cự',
    accent: '#38bdf8',
    paragraphs: [
      'Con tàu nghiên cứu & vận tải hạng nặng K-8 đang đưa đoàn 14 kỹ sư trở về Trái Đất từ vành đai thiên thạch Kepler-9 thì một vụ nổ xung từ xé rách ăng-ten chính. Tất cả hệ thống chuyển sang pin dự phòng, động cơ lệch hướng và nguồn O₂ suy giảm từng phút.',
      'Mỗi 28 giây, những mảnh đá từ vành đai lại lao thẳng vào vỏ tàu. Phi hành đoàn buộc phải vận hành lại chuỗi thu thập quặng, điều chế tinh thể, vá lá chắn và giữ sáng hệ thống điện trước khi K-8 rơi tự do vào vùng tối.',
    ],
    objectiveHint: 'Giữ vững điện, O₂, lá chắn và sửa hết các trạm lỗi trước khi hết giờ.',
  },
  {
    id: 'ch_traitor',
    numeral: 'CHƯƠNG II',
    title: 'Mật Lệnh Đen',
    subtitle: 'Kẻ ẩn nấp trong boong tàu',
    modeTag: 'Cổ điển',
    accent: '#fb7185',
    paragraphs: [
      'Trước khi tín hiệu biến mất, một tệp mã hóa tên “ECLIPSE-8” đã được nạp lén vào máy chủ phòng điều khiển. Một đến hai thành viên trên tàu nhận mật lệnh phá hoại K-8 để xóa dấu vết kiện hàng sinh học không được phép khai báo.',
      'Họ biết sử dụng hệ thống cống ngầm, khóa cửa phòng từ xa và tạo lỗi khẩn cấp để chia rẽ đội hình. Niềm tin trở thành thứ tài nguyên mong manh nhất giữa 24 căn phòng lạnh lẽo.',
    ],
    objectiveHint: 'Quan sát camera CCTV, đi theo cặp khi mất điện và bỏ phiếu loại kẻ phá hoại.',
  },
  {
    id: 'ch_spore',
    numeral: 'CHƯƠNG III',
    title: 'Bào Tử K-8X',
    subtitle: 'Ổ dịch trỗi dậy từ lõi thiên thạch',
    modeTag: 'Đại dịch',
    accent: '#a3e635',
    paragraphs: [
      'Lõi thiên thạch cuối cùng được đưa vào Phòng Điều Chế không hề chết. Khi chạm nhiệt độ phòng, lớp băng nứt ra và giải phóng bào tử ký sinh K-8X — thứ sinh vật có thể chiếm quyền điều khiển thần kinh vật chủ chỉ trong vài giờ.',
      'Khi thời gian chuẩn bị kết thúc, ổ dịch Cấp 5 đầu tiên sẽ bùng phát và tự tiến hóa lên tới Cấp 10, sinh ra biến thể Chạy nhanh, Húc cửa (Tank) và Phun độc axit. Không có sự hỗ trợ từ AI đơn lẻ nào đủ sức cứu tàu — chính bạn phải dẫn dắt phòng tuyến, đặt ụ súng và phun sương khử trùng.',
    ],
    objectiveHint: 'Chế tạo vũ khí, dựng rào chắn/ụ súng ở phòng trọng yếu và tiêu diệt tận gốc mọi ổ dịch.',
  },
];

export const BLACK_BOX_LOGS: BlackBoxLog[] = [
  {
    id: 'log_helm',
    code: 'K8-LOG-01',
    roomId: 'helm',
    roomLabel: 'Phòng điều khiển tàu',
    author: 'Thuyền trưởng Lê Minh',
    role: 'Chỉ huy trưởng',
    timestamp: 'Ngày 182 · 04:12',
    title: 'Cú lệch hướng không nằm trong tính toán',
    content:
      'La bàn quang học báo tàu tự đổi góc 7 độ về phía vành đai đá. Tôi đã khóa bảng lái nhưng lệnh điều hướng vẫn chạy từ một thiết bị phụ nối thẳng vào đường cống tầng giữa. Có ai đó trên tàu đang chủ ý giữ chúng ta ở lại đây.',
  },
  {
    id: 'log_ore_refinery',
    code: 'K8-LOG-02',
    roomId: 'ore_refinery',
    roomLabel: 'Phòng điều chế thiên thạch',
    author: 'Kỹ sư Trần Khoa',
    role: 'Trưởng nhóm luyện quặng',
    timestamp: 'Ngày 182 · 06:40',
    title: 'Mạch tinh thể phát sáng màu xanh chanh',
    content:
      'Mảnh thiên thạch số 14 không giống đá bazan bình thường. Khi đưa qua lò tách, nó không chảy thành quặng thô mà đập nhẹ như tim người. Tôi đã niêm phong vào hộp chì rồi chuyển ngay sang Phòng thí nghiệm.',
  },
  {
    id: 'log_bio_lab',
    code: 'K8-LOG-03',
    roomId: 'bio_lab',
    roomLabel: 'Phòng thí nghiệm & Kháng virus',
    author: 'BS. Nguyễn Linh',
    role: 'Trưởng ban sinh học',
    timestamp: 'Ngày 182 · 09:05',
    title: 'Ký sinh trùng K-8X phản ứng với sương lạnh',
    content:
      'Mẫu K-8X phát triển thành ổ bào tử cực nhanh trong môi trường ấm và tối. May mắn là sương khử trùng áp suất cao pha tinh thể có thể làm chậm tốc độ di chuyển của chúng gần 60%. Nếu mất điện, hãy bật đèn pin và giữ kín phòng này bằng mọi giá.',
  },
  {
    id: 'log_electrical',
    code: 'K8-LOG-04',
    roomId: 'electrical',
    roomLabel: 'Phòng điện',
    author: 'Thợ máy Phạm Đức',
    role: 'Phụ trách nguồn điện',
    timestamp: 'Ngày 182 · 11:28',
    title: 'Ai đã rút cạn ắc quy dự phòng?',
    content:
      'Đường dây camera CCTV luôn bị ngắt trước mỗi lần mất dầu động cơ. Tôi đã gắn rơ-le khóa tạm cho hệ thống nâng cấp pin dự phòng — chỉ cần gom đủ quặng và tinh thể, đội sau sẽ có thêm thời gian trước khi tàu chìm vào bóng tối.',
  },
  {
    id: 'log_medbay',
    code: 'K8-LOG-05',
    roomId: 'medbay',
    roomLabel: 'Phòng khám',
    author: 'Y sĩ Võ Vy',
    role: 'Bác sĩ trực chiến',
    timestamp: 'Ngày 182 · 13:51',
    title: 'Triệu chứng đầu tiên không phải sốt',
    content:
      'Người bị cắn ban đầu vẫn tỉnh táo, chỉ nhạy cảm với ánh sáng và nghe rõ tiếng tim đập của người bên cạnh. Súng plasma có thể đẩy lùi chúng, nhưng đừng bao giờ đứng một mình ở hành lang tối mà không có giáp nano.',
  },
  {
    id: 'log_comms',
    code: 'K8-LOG-06',
    roomId: 'comms',
    roomLabel: 'Phòng liên lạc & Quan sát',
    author: 'Trinh sát Đỗ An',
    role: 'Chuyên viên radar',
    timestamp: 'Ngày 182 · 16:04',
    title: 'Tín hiệu trả lời từ bên ngoài',
    content:
      'Cuối cùng tôi cũng bắt được một đoạn phản hồi mờ từ hạm đội cứu hộ. Họ sẽ không thể cập bến nếu còn ổ bào tử đang hoạt động trên K-8. Chỉ cần quét sạch toàn bộ ổ dịch và giữ lá chắn nguyên vẹn… chúng ta vẫn còn đường về.',
  },
];

const STORAGE_KEY = 'tau_k8_unlocked_logs_v1';

export function getBlackBoxLogByRoom(roomId: RoomId | null | undefined): BlackBoxLog | null {
  if (!roomId) return null;
  return BLACK_BOX_LOGS.find((log) => log.roomId === roomId) ?? null;
}

export function loadUnlockedLogIds(): string[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid = new Set(BLACK_BOX_LOGS.map((l) => l.id));
    return parsed.filter((id): id is string => typeof id === 'string' && valid.has(id));
  } catch {
    return [];
  }
}

export function saveUnlockedLogIds(ids: string[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(new Set(ids))));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}
