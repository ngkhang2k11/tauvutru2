import { ROOM_LAYOUT_DELTAS } from './shipLayout';
import {
  SHIP_SCALE,
  type ActiveRepairTask,
  type RepairRoundState,
  type RepairStationDef,
  type RepairTaskType,
  type RoomId,
} from './types';

export const DEFAULT_ROUND_DURATION_SEC = 180;
export const DEFAULT_FAULT_COUNT = 8;
export const NEXT_ROUND_DELAY_SEC = 10;
export const ROUND_CLEAR_BONUS_SEC = 120;
export const INTERACT_RADIUS = 105;

export const ALL_FAULT_TYPES: RepairTaskType[] = [
  'wires',
  'upload',
  'sequence',
  'breakers',
  'keypad',
  'frequency',
  'valves',
  'memory',
  'weld',
  'fuse',
];

export const FAULT_TYPE_META: Record<
  RepairTaskType,
  { name: string; shortName: string; instruction: string; color: string }
> = {
  wires: {
    name: 'Nối dây điện',
    shortName: 'Dây điện',
    instruction: 'Nối các đầu dây cùng màu từ trái sang phải.',
    color: '#fbbf24',
  },
  upload: {
    name: 'Gửi file dữ liệu',
    shortName: 'Gửi file',
    instruction: 'Nhấn truyền dữ liệu, xử lý ngắt kết nối nếu có và xác nhận gửi.',
    color: '#38bdf8',
  },
  sequence: {
    name: 'Bấm nút theo thứ tự',
    shortName: 'Thứ tự',
    instruction: 'Nhấn các phím số theo đúng thứ tự từ 1 đến 9.',
    color: '#a78bfa',
  },
  breakers: {
    name: 'Gạt cầu dao',
    shortName: 'Cầu dao',
    instruction: 'Gạt tất cả công tắc khớp với đèn báo chuẩn bên trên.',
    color: '#34d399',
  },
  keypad: {
    name: 'Nhập mã xác thực',
    shortName: 'Mật mã',
    instruction: 'Đọc mã hiển thị trên nhãn và nhập đúng 4 chữ số.',
    color: '#fb923c',
  },
  frequency: {
    name: 'Cân chỉnh tần số',
    shortName: 'Tần số',
    instruction: 'Kéo hai thanh trượt để sóng màu vàng trùng khớp với sóng mẫu.',
    color: '#2dd4bf',
  },
  valves: {
    name: 'Vặn van áp suất',
    shortName: 'Van áp',
    instruction: 'Chạm từng van để xoay đúng vạch xanh lục (0°).',
    color: '#60a5fa',
  },
  memory: {
    name: 'Ghi nhớ tín hiệu',
    shortName: 'Ghi nhớ',
    instruction: 'Quan sát chuỗi đèn phát sáng rồi bấm lại đúng thứ tự.',
    color: '#f472b6',
  },
  weld: {
    name: 'Hàn vết nứt vỏ tàu',
    shortName: 'Hàn nứt',
    instruction: 'Chạm liên tục vào từng điểm nứt phát sáng cho tới khi kín hoàn toàn.',
    color: '#fb7185',
  },
  fuse: {
    name: 'Thay cầu chì cháy',
    shortName: 'Cầu chì',
    instruction: 'Rút các cầu chì đỏ đã cháy và lắp cầu chì xanh mới vào thay thế.',
    color: '#a3e635',
  },
};

// 3–4 repair hotspots inside EVERY ONE of the 24 rooms (81 total stations!).
// Every coordinate sits inside clear walkable floor space verified by unit tests.
const BASE_REPAIR_STATIONS: RepairStationDef[] = [
  // Động cơ phụ 1 (x 340..840, y 260..660) — 3 stations
  { id: 'rep_aux1_a', roomId: 'aux_engine_1', label: 'Hộp điều tốc A', x: 680, y: 375, defaultType: 'breakers', allowedTypes: ['breakers', 'wires', 'fuse'] },
  { id: 'rep_aux1_b', roomId: 'aux_engine_1', label: 'Van áp suất ĐC1', x: 585, y: 460, defaultType: 'valves', allowedTypes: ['valves', 'frequency', 'weld'] },
  { id: 'rep_aux1_c', roomId: 'aux_engine_1', label: 'Ổ cầu chì phụ 1', x: 680, y: 545, defaultType: 'fuse', allowedTypes: ['fuse', 'wires', 'breakers'] },

  // Phòng động cơ chính (x 160..820, y 980..1920) — 4 stations
  { id: 'rep_main_a', roomId: 'main_engine', label: 'Bảng điện lò A', x: 735, y: 1185, defaultType: 'wires', allowedTypes: ['wires', 'fuse', 'breakers'] },
  { id: 'rep_main_b', roomId: 'main_engine', label: 'Van làm mát trung tâm', x: 525, y: 1350, defaultType: 'valves', allowedTypes: ['valves', 'weld', 'frequency'] },
  { id: 'rep_main_c', roomId: 'main_engine', label: 'Vết nứt khoang máy', x: 525, y: 1550, defaultType: 'weld', allowedTypes: ['weld', 'valves', 'sequence'] },
  { id: 'rep_main_d', roomId: 'main_engine', label: 'Bảng điện lò B', x: 735, y: 1705, defaultType: 'fuse', allowedTypes: ['fuse', 'breakers', 'wires'] },

  // Động cơ phụ 2 (x 340..840, y 2240..2640) — 3 stations
  { id: 'rep_aux2_a', roomId: 'aux_engine_2', label: 'Cảm biến nhiệt ĐC2', x: 680, y: 2355, defaultType: 'frequency', allowedTypes: ['frequency', 'memory', 'valves'] },
  { id: 'rep_aux2_b', roomId: 'aux_engine_2', label: 'Mối hàn ống xả 2', x: 585, y: 2440, defaultType: 'weld', allowedTypes: ['weld', 'valves', 'fuse'] },
  { id: 'rep_aux2_c', roomId: 'aux_engine_2', label: 'Cầu dao ĐC phụ 2', x: 680, y: 2525, defaultType: 'breakers', allowedTypes: ['breakers', 'wires', 'keypad'] },

  // Phòng điện (x 1180..1760, y 180..620) — 4 stations
  { id: 'rep_elec_a', roomId: 'electrical', label: 'Tủ nối dây trung tâm', x: 1470, y: 335, defaultType: 'wires', allowedTypes: ['wires', 'fuse', 'breakers'] },
  { id: 'rep_elec_b', roomId: 'electrical', label: 'Khay cầu chì Tây', x: 1365, y: 455, defaultType: 'fuse', allowedTypes: ['fuse', 'wires', 'breakers'] },
  { id: 'rep_elec_c', roomId: 'electrical', label: 'Khay cầu chì Đông', x: 1575, y: 455, defaultType: 'breakers', allowedTypes: ['breakers', 'fuse', 'memory'] },
  { id: 'rep_elec_d', roomId: 'electrical', label: 'Bộ phát xung điện', x: 1470, y: 540, defaultType: 'memory', allowedTypes: ['memory', 'frequency', 'sequence'] },

  // Phòng ngủ (x 1860..2440, y 180..620) — 3 stations
  { id: 'rep_dorm_a', roomId: 'dorm', label: 'Ổ khóa điện khu nghỉ', x: 2150, y: 380, defaultType: 'keypad', allowedTypes: ['keypad', 'wires', 'fuse'] },
  { id: 'rep_dorm_b', roomId: 'dorm', label: 'Đèn báo giường Bắc', x: 2150, y: 260, defaultType: 'memory', allowedTypes: ['memory', 'breakers', 'sequence'] },
  { id: 'rep_dorm_c', roomId: 'dorm', label: 'Tủ nguồn điều hòa', x: 2065, y: 520, defaultType: 'valves', allowedTypes: ['valves', 'weld', 'fuse'] },

  // Phòng vũ khí (x 2540..3120, y 180..620) — 4 stations
  { id: 'rep_armory_a', roomId: 'armory', label: 'Khóa an ninh kho', x: 2830, y: 445, defaultType: 'keypad', allowedTypes: ['keypad', 'sequence', 'memory'] },
  { id: 'rep_armory_b', roomId: 'armory', label: 'Giá nạp Tây', x: 2685, y: 305, defaultType: 'fuse', allowedTypes: ['fuse', 'breakers', 'wires'] },
  { id: 'rep_armory_c', roomId: 'armory', label: 'Giá nạp Đông', x: 2975, y: 305, defaultType: 'weld', allowedTypes: ['weld', 'valves', 'breakers'] },
  { id: 'rep_armory_d', roomId: 'armory', label: 'Cửa thép vách Nam', x: 2645, y: 520, defaultType: 'wires', allowedTypes: ['wires', 'keypad', 'sequence'] },

  // Động cơ phụ 3 (x 1180..1760, y 960..1290) — 3 stations
  { id: 'rep_aux3_a', roomId: 'aux_engine_3', label: 'Van áp suất ĐC3', x: 1470, y: 1080, defaultType: 'valves', allowedTypes: ['valves', 'breakers', 'fuse'] },
  { id: 'rep_aux3_b', roomId: 'aux_engine_3', label: 'Hộp điện trái ĐC3', x: 1400, y: 1180, defaultType: 'wires', allowedTypes: ['wires', 'fuse', 'weld'] },
  { id: 'rep_aux3_c', roomId: 'aux_engine_3', label: 'Cảm biến rung phải', x: 1540, y: 1180, defaultType: 'frequency', allowedTypes: ['frequency', 'breakers', 'memory'] },

  // Phòng ăn (x 1860..2440, y 960..1290) — 3 stations
  { id: 'rep_dining_a', roomId: 'dining', label: 'Máy phân phối bếp', x: 2150, y: 1070, defaultType: 'sequence', allowedTypes: ['sequence', 'keypad', 'breakers'] },
  { id: 'rep_dining_b', roomId: 'dining', label: 'Đường ống rửa bếp', x: 1945, y: 1070, defaultType: 'valves', allowedTypes: ['valves', 'weld', 'fuse'] },
  { id: 'rep_dining_c', roomId: 'dining', label: 'Tủ lạnh năng lượng', x: 2350, y: 1070, defaultType: 'fuse', allowedTypes: ['fuse', 'wires', 'memory'] },

  // Phòng bản đồ toàn tàu (x 2540..3120, y 960..1290) — 3 stations
  { id: 'rep_map_a', roomId: 'map_room', label: 'Trạm truyền bản đồ', x: 2630, y: 1105, defaultType: 'upload', allowedTypes: ['upload', 'frequency', 'memory'] },
  { id: 'rep_map_b', roomId: 'map_room', label: 'Ăng-ten định vị', x: 3030, y: 1105, defaultType: 'frequency', allowedTypes: ['frequency', 'upload', 'sequence'] },
  { id: 'rep_map_c', roomId: 'map_room', label: 'Cáp quang bàn chiếu', x: 2830, y: 1230, defaultType: 'wires', allowedTypes: ['wires', 'fuse', 'keypad'] },

  // Phòng thiên (x 1180..1700, y 1610..1940) — 3 stations
  { id: 'rep_zen_a', roomId: 'zen_oxygen', label: 'Bộ lọc ô xi Tây', x: 1320, y: 1875, defaultType: 'valves', allowedTypes: ['valves', 'frequency', 'weld'] },
  { id: 'rep_zen_b', roomId: 'zen_oxygen', label: 'Máy bơm hồ sen', x: 1440, y: 1655, defaultType: 'breakers', allowedTypes: ['breakers', 'valves', 'fuse'] },
  { id: 'rep_zen_c', roomId: 'zen_oxygen', label: 'Cảm biến độ ẩm Đông', x: 1560, y: 1875, defaultType: 'frequency', allowedTypes: ['frequency', 'memory', 'upload'] },

  // Phòng khách (x 1890..2410, y 1610..1940) — 4 stations (cleanly clear of sofas, coffee table, and 4 doors!)
  { id: 'rep_lounge_a', roomId: 'lounge', label: 'Thiết bị phát tín hiệu', x: 2285, y: 1812, defaultType: 'wires', allowedTypes: ['wires', 'upload', 'memory'] },
  { id: 'rep_lounge_b', roomId: 'lounge', label: 'Bảng đèn sảnh Tây', x: 2010, y: 1732, defaultType: 'fuse', allowedTypes: ['fuse', 'breakers', 'keypad'] },
  { id: 'rep_lounge_c', roomId: 'lounge', label: 'Cảm biến cửa Nam', x: 2010, y: 1812, defaultType: 'memory', allowedTypes: ['memory', 'sequence', 'weld'] },
  { id: 'rep_lounge_d', roomId: 'lounge', label: 'Cổng truyền tin Đông', x: 2285, y: 1732, defaultType: 'upload', allowedTypes: ['upload', 'keypad', 'frequency'] },

  // Phòng điều chỉnh và vá lá chắn (x 2600..3120, y 1610..1940) — 4 stations
  { id: 'rep_shields_a', roomId: 'shields', label: 'Bộ hiệu chỉnh lá chắn', x: 2690, y: 1805, defaultType: 'frequency', allowedTypes: ['frequency', 'memory', 'sequence'] },
  { id: 'rep_shields_b', roomId: 'shields', label: 'Tụ nạp Tây', x: 2710, y: 1680, defaultType: 'fuse', allowedTypes: ['fuse', 'wires', 'breakers'] },
  { id: 'rep_shields_c', roomId: 'shields', label: 'Mối hàn giáp Đông', x: 3010, y: 1680, defaultType: 'weld', allowedTypes: ['weld', 'valves', 'frequency'] },
  { id: 'rep_shields_d', roomId: 'shields', label: 'Bộ khóa trường lực', x: 3030, y: 1805, defaultType: 'memory', allowedTypes: ['memory', 'keypad', 'wires'] },

  // Phòng khám (x 1180..1760, y 2280..2720) — 3 stations
  { id: 'rep_med_a', roomId: 'medbay', label: 'Máy gửi hồ sơ y tế', x: 1470, y: 2475, defaultType: 'upload', allowedTypes: ['upload', 'keypad', 'memory'] },
  { id: 'rep_med_b', roomId: 'medbay', label: 'Bộ nguồn giường trái', x: 1365, y: 2380, defaultType: 'fuse', allowedTypes: ['fuse', 'wires', 'breakers'] },
  { id: 'rep_med_c', roomId: 'medbay', label: 'Ống ô xi cấp cứu', x: 1575, y: 2380, defaultType: 'valves', allowedTypes: ['valves', 'frequency', 'weld'] },

  // Phòng vệ sinh (x 1860..2440, y 2280..2720) — 3 stations
  { id: 'rep_rest_a', roomId: 'restroom', label: 'Bảng van khử khuẩn', x: 1985, y: 2415, defaultType: 'valves', allowedTypes: ['valves', 'breakers', 'weld'] },
  { id: 'rep_rest_b', roomId: 'restroom', label: 'Ống nước bồn phải', x: 2315, y: 2415, defaultType: 'weld', allowedTypes: ['weld', 'valves', 'fuse'] },
  { id: 'rep_rest_c', roomId: 'restroom', label: 'Cảm biến thông gió', x: 2150, y: 2495, defaultType: 'breakers', allowedTypes: ['breakers', 'keypad', 'wires'] },

  // Phòng bắn thiên thạch (x 2540..3120, y 2280..2720) — 4 stations
  { id: 'rep_turret_a', roomId: 'turret', label: 'Bộ nạp đạn tự động', x: 2640, y: 2415, defaultType: 'sequence', allowedTypes: ['sequence', 'keypad', 'fuse'] },
  { id: 'rep_turret_b', roomId: 'turret', label: 'Cơ cấu xoay nòng', x: 2995, y: 2415, defaultType: 'valves', allowedTypes: ['valves', 'weld', 'breakers'] },
  { id: 'rep_turret_c', roomId: 'turret', label: 'Tủ tụ pháo trái', x: 2640, y: 2665, defaultType: 'fuse', allowedTypes: ['fuse', 'wires', 'weld'] },
  { id: 'rep_turret_d', roomId: 'turret', label: 'Mối hàn giáp pháo', x: 2995, y: 2665, defaultType: 'weld', allowedTypes: ['weld', 'wires', 'memory'] },

  // Phòng điều khiển tàu (x 3440..4120, y 1020..1880) — 4 stations
  { id: 'rep_helm_a', roomId: 'helm', label: 'Trạm gửi dữ liệu lái', x: 3805, y: 1295, defaultType: 'upload', allowedTypes: ['upload', 'memory', 'frequency'] },
  { id: 'rep_helm_b', roomId: 'helm', label: 'Bộ lái phụ Bắc', x: 3630, y: 1200, defaultType: 'sequence', allowedTypes: ['sequence', 'keypad', 'breakers'] },
  { id: 'rep_helm_c', roomId: 'helm', label: 'Mối hàn kính lái', x: 3805, y: 1615, defaultType: 'weld', allowedTypes: ['weld', 'valves', 'fuse'] },
  { id: 'rep_helm_d', roomId: 'helm', label: 'Bộ lái phụ Nam', x: 3630, y: 1700, defaultType: 'frequency', allowedTypes: ['frequency', 'wires', 'upload'] },

  // Phòng thí nghiệm & Kháng virus (x 3460..4020, y 400..820) — 3 stations
  { id: 'rep_bio_a', roomId: 'bio_lab', label: 'Van bình nuôi cấy', x: 3695, y: 515, defaultType: 'valves', allowedTypes: ['valves', 'frequency', 'fuse'] },
  { id: 'rep_bio_b', roomId: 'bio_lab', label: 'Máy phân tích mẫu', x: 3695, y: 725, defaultType: 'upload', allowedTypes: ['upload', 'keypad', 'memory'] },
  { id: 'rep_bio_c', roomId: 'bio_lab', label: 'Tủ lạnh vắc-xin', x: 3920, y: 645, defaultType: 'fuse', allowedTypes: ['fuse', 'breakers', 'wires'] },

  // Kho hàng & Vật tư (x 3460..4020, y 2080..2500) — 3 stations
  { id: 'rep_cargo_a', roomId: 'cargo_bay', label: 'Bảng khóa kho Bắc', x: 3685, y: 2175, defaultType: 'keypad', allowedTypes: ['keypad', 'sequence', 'breakers'] },
  { id: 'rep_cargo_b', roomId: 'cargo_bay', label: 'Mối hàn giá hàng', x: 3865, y: 2285, defaultType: 'weld', allowedTypes: ['weld', 'valves', 'wires'] },
  { id: 'rep_cargo_c', roomId: 'cargo_bay', label: 'Hộp điện cửa kho', x: 3685, y: 2395, defaultType: 'wires', allowedTypes: ['wires', 'fuse', 'breakers'] },

  // Nhà kính thủy canh (x 1180..1760, y 3000..3420) — 3 stations
  { id: 'rep_hydro_a', roomId: 'hydroponics', label: 'Van tưới thủy canh', x: 1310, y: 3060, defaultType: 'valves', allowedTypes: ['valves', 'frequency', 'weld'] },
  { id: 'rep_hydro_b', roomId: 'hydroponics', label: 'Cầu dao đèn quang hợp', x: 1630, y: 3060, defaultType: 'breakers', allowedTypes: ['breakers', 'fuse', 'wires'] },
  { id: 'rep_hydro_c', roomId: 'hydroponics', label: 'Bơm dinh dưỡng Nam', x: 1470, y: 3330, defaultType: 'fuse', allowedTypes: ['fuse', 'valves', 'memory'] },

  // Phòng tập thể lực (x 1860..2440, y 3000..3420) — 3 stations
  { id: 'rep_gym_a', roomId: 'gym', label: 'Mạch điện máy chạy', x: 1965, y: 3060, defaultType: 'wires', allowedTypes: ['wires', 'breakers', 'fuse'] },
  { id: 'rep_gym_b', roomId: 'gym', label: 'Cảm biến nhịp tim', x: 2335, y: 3060, defaultType: 'frequency', allowedTypes: ['frequency', 'memory', 'sequence'] },
  { id: 'rep_gym_c', roomId: 'gym', label: 'Mối hàn khung tạ', x: 2150, y: 3330, defaultType: 'weld', allowedTypes: ['weld', 'valves', 'keypad'] },

  // Phòng liên lạc & Quan sát (x 2540..3120, y 3000..3420) — 4 stations
  { id: 'rep_comms_a', roomId: 'comms', label: 'Ăng-ten thu sóng Tây', x: 2645, y: 3060, defaultType: 'frequency', allowedTypes: ['frequency', 'upload', 'memory'] },
  { id: 'rep_comms_b', roomId: 'comms', label: 'Ăng-ten phát Đông', x: 3015, y: 3060, defaultType: 'upload', allowedTypes: ['upload', 'sequence', 'frequency'] },
  { id: 'rep_comms_c', roomId: 'comms', label: 'Bộ giải mã vệ tinh', x: 2645, y: 3320, defaultType: 'memory', allowedTypes: ['memory', 'keypad', 'wires'] },
  { id: 'rep_comms_d', roomId: 'comms', label: 'Khóa bảo mật liên lạc', x: 3015, y: 3320, defaultType: 'keypad', allowedTypes: ['keypad', 'breakers', 'fuse'] },

  // Phòng thu thập thiên thạch (x 340..840, y 2720..3120) — 3 stations
  { id: 'rep_ast_a', roomId: 'asteroid_collector', label: 'Tay gắp thiên thạch', x: 595, y: 2865, defaultType: 'valves', allowedTypes: ['valves', 'weld', 'breakers'] },
  { id: 'rep_ast_b', roomId: 'asteroid_collector', label: 'Băng chuyền quặng', x: 600, y: 2975, defaultType: 'wires', allowedTypes: ['wires', 'fuse', 'frequency'] },
  { id: 'rep_ast_c', roomId: 'asteroid_collector', label: 'Khóa áp khoang hút', x: 765, y: 2845, defaultType: 'keypad', allowedTypes: ['keypad', 'sequence', 'weld'] },

  // Phòng nhận hàng tàu tiếp tế (x 3460..4020, y 2560..2940) — 3 stations
  { id: 'rep_sup_a', roomId: 'supply_dock', label: 'Van khóa cửa ghép tàu', x: 3630, y: 2725, defaultType: 'valves', allowedTypes: ['valves', 'weld', 'breakers'] },
  { id: 'rep_sup_b', roomId: 'supply_dock', label: 'Bảng xác nhận vận đơn', x: 3750, y: 2855, defaultType: 'upload', allowedTypes: ['upload', 'keypad', 'memory'] },
  { id: 'rep_sup_c', roomId: 'supply_dock', label: 'Đèn dẫn tàu tiếp tế', x: 3800, y: 2630, defaultType: 'fuse', allowedTypes: ['fuse', 'frequency', 'wires'] },

  // Phòng điều chế thiên thạch (x 3460..4020, y 3020..3400) — 3 stations
  { id: 'rep_ref_a', roomId: 'ore_refinery', label: 'Bảng điện lò tinh luyện', x: 3570, y: 3220, defaultType: 'breakers', allowedTypes: ['breakers', 'wires', 'fuse'] },
  { id: 'rep_ref_b', roomId: 'ore_refinery', label: 'Đường ống dầu động cơ', x: 3765, y: 3295, defaultType: 'valves', allowedTypes: ['valves', 'weld', 'frequency'] },
  { id: 'rep_ref_c', roomId: 'ore_refinery', label: 'Cảm biến tách tinh thể', x: 3695, y: 3220, defaultType: 'frequency', allowedTypes: ['frequency', 'memory', 'sequence'] },

  // Đài thiên văn vũ trụ (x 340..840, y 3520..3920) — 3 stations
  { id: 'rep_obs_a', roomId: 'observatory', label: 'Mạch xoay kính viễn vọng', x: 785, y: 3665, defaultType: 'frequency', allowedTypes: ['frequency', 'upload', 'memory'] },
  { id: 'rep_obs_b', roomId: 'observatory', label: 'Cáp dữ liệu quỹ đạo', x: 690, y: 3868, defaultType: 'wires', allowedTypes: ['wires', 'fuse', 'keypad'] },
  { id: 'rep_obs_c', roomId: 'observatory', label: 'Cầu chì mái vòm', x: 560, y: 3590, defaultType: 'fuse', allowedTypes: ['fuse', 'breakers', 'weld'] },

  // Khoang ngủ đông & Nghỉ ca (x 1180..1760, y 3780..4200) — 3 stations
  { id: 'rep_slp_a', roomId: 'sleep_bay', label: 'Ổ khóa điện khoang Tây', x: 1345, y: 3860, defaultType: 'keypad', allowedTypes: ['keypad', 'wires', 'fuse'] },
  { id: 'rep_slp_b', roomId: 'sleep_bay', label: 'Cảm biến nhiệt khoang Đông', x: 1590, y: 3860, defaultType: 'memory', allowedTypes: ['memory', 'frequency', 'breakers'] },
  { id: 'rep_slp_c', roomId: 'sleep_bay', label: 'Van điều áp ngủ đông', x: 1470, y: 3985, defaultType: 'valves', allowedTypes: ['valves', 'weld', 'fuse'] },

  // Xưởng cơ khí & Robot (x 1860..2440, y 3780..4200) — 4 stations
  { id: 'rep_rob_a', roomId: 'robotics_bay', label: 'Bảng nạp robot A', x: 2065, y: 3885, defaultType: 'breakers', allowedTypes: ['breakers', 'wires', 'fuse'] },
  { id: 'rep_rob_b', roomId: 'robotics_bay', label: 'Bảng nạp robot B', x: 2235, y: 3885, defaultType: 'sequence', allowedTypes: ['sequence', 'keypad', 'memory'] },
  { id: 'rep_rob_c', roomId: 'robotics_bay', label: 'Mối hàn khung robot', x: 1975, y: 4010, defaultType: 'weld', allowedTypes: ['weld', 'valves', 'wires'] },
  { id: 'rep_rob_d', roomId: 'robotics_bay', label: 'Cảm biến tay máy', x: 2325, y: 4010, defaultType: 'frequency', allowedTypes: ['frequency', 'fuse', 'upload'] },

  // Thư viện & Hộp đen (x 2540..3120, y 3780..4200) — 3 stations
  { id: 'rep_arc_a', roomId: 'navigation_archive', label: 'Máy đọc băng Tây', x: 2635, y: 3965, defaultType: 'upload', allowedTypes: ['upload', 'memory', 'keypad'] },
  { id: 'rep_arc_b', roomId: 'navigation_archive', label: 'Máy đọc băng Đông', x: 3025, y: 3965, defaultType: 'memory', allowedTypes: ['memory', 'frequency', 'sequence'] },
  { id: 'rep_arc_c', roomId: 'navigation_archive', label: 'Cáp mạng kho lưu trữ', x: 2640, y: 4065, defaultType: 'wires', allowedTypes: ['wires', 'fuse', 'breakers'] },

  // Nhà máy lọc nước & Sinh khí (x 3460..4020, y 3480..3860) — 3 stations
  { id: 'rep_wat_a', roomId: 'water_plant', label: 'Van xả áp bể lọc', x: 3545, y: 3760, defaultType: 'valves', allowedTypes: ['valves', 'weld', 'breakers'] },
  { id: 'rep_wat_b', roomId: 'water_plant', label: 'Cầu dao máy bơm', x: 3755, y: 3535, defaultType: 'breakers', allowedTypes: ['breakers', 'fuse', 'wires'] },
  { id: 'rep_wat_c', roomId: 'water_plant', label: 'Cảm biến độ sạch', x: 3575, y: 3620, defaultType: 'frequency', allowedTypes: ['frequency', 'upload', 'memory'] },

  // Bãi đáp tàu con thoi (x 3460..4020, y 3940..4300) — 3 stations
  { id: 'rep_sht_a', roomId: 'shuttle_bay', label: 'Cửa khóa bãi đáp', x: 3545, y: 4100, defaultType: 'keypad', allowedTypes: ['keypad', 'sequence', 'breakers'] },
  { id: 'rep_sht_b', roomId: 'shuttle_bay', label: 'Mối hàn đường ray phóng', x: 3730, y: 4225, defaultType: 'weld', allowedTypes: ['weld', 'valves', 'wires'] },
  { id: 'rep_sht_c', roomId: 'shuttle_bay', label: 'Đèn tín hiệu con thoi', x: 3880, y: 3995, defaultType: 'fuse', allowedTypes: ['fuse', 'frequency', 'upload'] },

  // Phòng Phân công Nghề (x 1860..2440, y 4360..4780) — 3 stations
  { id: 'rep_car_a', roomId: 'career_hall', label: 'Bảng hồ sơ ca Tây', x: 1960, y: 4520, defaultType: 'upload', allowedTypes: ['upload', 'keypad', 'memory'] },
  { id: 'rep_car_b', roomId: 'career_hall', label: 'Thiết bị chấm công Đông', x: 2340, y: 4520, defaultType: 'keypad', allowedTypes: ['keypad', 'wires', 'fuse'] },
  { id: 'rep_car_c', roomId: 'career_hall', label: 'Cáp điện bảng phân công', x: 2150, y: 4700, defaultType: 'wires', allowedTypes: ['wires', 'breakers', 'frequency'] },
];

export const REPAIR_STATIONS: RepairStationDef[] = BASE_REPAIR_STATIONS.map((s) => {
  const d = ROOM_LAYOUT_DELTAS[s.roomId];
  return {
    ...s,
    x: Math.round((s.x + d.dx) * SHIP_SCALE),
    y: Math.round((s.y + d.dy) * SHIP_SCALE),
  };
});

export const REPAIR_STATION_MAP = new Map<string, RepairStationDef>(
  REPAIR_STATIONS.map((s) => [s.id, s])
);

export function getRepairStationById(id: string): RepairStationDef | undefined {
  return REPAIR_STATION_MAP.get(id);
}

/** Deterministic PRNG helper for reproducible puzzles per task seed. */
export function createSeededRng(seed: number): () => number {
  let s = (Math.floor(Math.abs(seed)) % 2147483647) || 1;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function shuffleWithRng<T>(arr: T[], rng: () => number): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function createRepairRound(
  now: number,
  options?: {
    roundNumber?: number;
    durationSec?: number;
    count?: number;
    rng?: () => number;
  }
): RepairRoundState {
  const roundNumber = options?.roundNumber ?? 1;
  const durationSec = Math.max(45, Math.min(600, Math.round(options?.durationSec ?? DEFAULT_ROUND_DURATION_SEC)));
  const count = Math.max(3, Math.min(REPAIR_STATIONS.length, Math.round(options?.count ?? DEFAULT_FAULT_COUNT)));
  const rng = options?.rng ?? Math.random;

  const chosen: RepairStationDef[] = [];
  if (roundNumber === 1) {
    const lounge = REPAIR_STATION_MAP.get('rep_lounge_a');
    if (lounge) chosen.push(lounge);
  }

  const remainingPool = shuffleWithRng(
    REPAIR_STATIONS.filter((s) => !chosen.some((c) => c.id === s.id)),
    rng
  );

  // Prefer spreading initial faults across different rooms while showcasing all 10 fault types
  const usedRooms = new Set<RoomId>(chosen.map((c) => c.roomId));
  for (const st of remainingPool) {
    if (chosen.length >= count) break;
    if (!usedRooms.has(st.roomId)) {
      chosen.push(st);
      usedRooms.add(st.roomId);
    }
  }
  for (const st of remainingPool) {
    if (chosen.length >= count) break;
    if (!chosen.some((c) => c.id === st.id)) {
      chosen.push(st);
    }
  }

  const usedTypes = new Set<RepairTaskType>();
  const pickTypeForStation = (station: RepairStationDef, preferred?: RepairTaskType): RepairTaskType => {
    if (preferred && station.allowedTypes.includes(preferred)) return preferred;
    if (!usedTypes.has(station.defaultType)) return station.defaultType;
    const unusedAllowed = station.allowedTypes.find((t) => !usedTypes.has(t));
    if (unusedAllowed) return unusedAllowed;
    return station.allowedTypes[Math.floor(rng() * station.allowedTypes.length)];
  };

  const tasks: ActiveRepairTask[] = chosen.map((station, idx) => {
    const wanted = ALL_FAULT_TYPES[idx % ALL_FAULT_TYPES.length];
    const type =
      idx === 0 && roundNumber === 1
        ? 'wires'
        : pickTypeForStation(station, !usedTypes.has(wanted) ? wanted : undefined);
    usedTypes.add(type);
    const seed = Math.floor(rng() * 999999) + idx * 97 + roundNumber * 131;
    return {
      stationId: station.id,
      roomId: station.roomId,
      type,
      title: FAULT_TYPE_META[type].name,
      fixed: false,
      seed,
    };
  });

  return {
    roundNumber,
    status: 'active',
    startedAt: now,
    endsAt: now + durationSec * 1000,
    durationSec,
    tasks,
  };
}

/**
 * Starts the next repair round by carrying over the previous round's remaining
 * time plus ROUND_CLEAR_BONUS_SEC (120s / +2 minutes) instead of resetting to the default duration.
 */
export function createNextRepairRound(
  prevRound: RepairRoundState,
  now: number,
  options?: {
    count?: number;
    rng?: () => number;
  }
): RepairRoundState {
  const next = createRepairRound(now, {
    roundNumber: prevRound.roundNumber + 1,
    count: options?.count,
    rng: options?.rng,
  });
  const totalMs = getNextRoundTotalMs(prevRound);
  const durationSec = Math.max(1, Math.ceil(totalMs / 1000));
  return {
    ...next,
    startedAt: now,
    endsAt: now + totalMs,
    durationSec,
  };
}

/**
 * Called whenever an unshielded asteroid hits Tàu K-8:
 * Spawns 5–6 NEW repair faults on currently unbroken stations!
 */
export function spawnImpactFaults(
  round: RepairRoundState,
  now: number,
  options?: {
    count?: number;
    rng?: () => number;
  }
): { round: RepairRoundState; added: ActiveRepairTask[] } {
  const rng = options?.rng ?? Math.random;
  const desiredCount = options?.count ?? (rng() < 0.5 ? 5 : 6);
  const brokenStationIds = new Set(
    round.tasks.filter((t) => !t.fixed).map((t) => t.stationId)
  );

  // Available stations = stations NOT currently broken
  const available = shuffleWithRng(
    REPAIR_STATIONS.filter((st) => !brokenStationIds.has(st.id)),
    rng
  );

  const chosen = available.slice(0, desiredCount);
  if (chosen.length === 0) {
    return { round, added: [] };
  }

  // Keep existing broken tasks; drop previously fixed tasks whose station gets re-broken
  const chosenIds = new Set(chosen.map((c) => c.id));
  const kept = round.tasks.filter((t) => !t.fixed || !chosenIds.has(t.stationId));

  const added: ActiveRepairTask[] = chosen.map((station, idx) => {
    const type =
      station.allowedTypes[Math.floor(rng() * station.allowedTypes.length)] ?? station.defaultType;
    const seed = Math.floor(rng() * 999999) + idx * 173 + now % 10000;
    return {
      stationId: station.id,
      roomId: station.roomId,
      type,
      title: FAULT_TYPE_META[type].name,
      fixed: false,
      seed,
      fromAsteroid: true,
    };
  });

  // Give the crew at least 75 extra seconds if hull impact happens when time is low
  const minEnd = now + 75000;
  const resumeBaseMs =
    round.status === 'active'
      ? Math.max(0, round.endsAt - now)
      : round.status === 'completed' && typeof round.savedRemainingMs === 'number'
      ? Math.max(0, round.savedRemainingMs)
      : round.durationSec * 1000;
  const endsAt = Math.max(now + resumeBaseMs, minEnd);
  const durationSec =
    round.status === 'active'
      ? Math.max(round.durationSec, Math.ceil((endsAt - round.startedAt) / 1000))
      : Math.max(1, Math.ceil((endsAt - now) / 1000));

  return {
    round: {
      ...round,
      status: 'active',
      endsAt,
      durationSec,
      completedAt: undefined,
      nextRoundAt: undefined,
      savedRemainingMs: undefined,
      tasks: [...kept, ...added],
    },
    added,
  };
}

export function addBonusTime(round: RepairRoundState, bonusSec: number): RepairRoundState {
  if (round.status !== 'active' || bonusSec <= 0) return round;
  return {
    ...round,
    endsAt: round.endsAt + bonusSec * 1000,
  };
}

export function resolveRoundStatus(round: RepairRoundState, now: number): RepairRoundState {
  if (round.status !== 'active') return round;
  const allFixed = round.tasks.length > 0 && round.tasks.every((t) => t.fixed);
  if (allFixed) {
    return {
      ...round,
      status: 'completed',
      completedAt: now,
      nextRoundAt: now + NEXT_ROUND_DELAY_SEC * 1000,
      savedRemainingMs: Math.max(0, round.endsAt - now),
    };
  }
  if (now >= round.endsAt) {
    return { ...round, status: 'failed' };
  }
  return round;
}

export function markStationRepaired(
  round: RepairRoundState,
  stationId: string,
  playerName: string,
  now: number
): { round: RepairRoundState; changed: boolean } {
  const checked = resolveRoundStatus(round, now);
  if (checked.status !== 'active') {
    return { round: checked, changed: false };
  }
  const idx = checked.tasks.findIndex((t) => t.stationId === stationId && !t.fixed);
  if (idx === -1) return { round: checked, changed: false };

  const tasks = checked.tasks.map((t, i) =>
    i === idx ? { ...t, fixed: true, fixedBy: playerName, fixedAt: now } : t
  );
  const allFixed = tasks.every((t) => t.fixed);
  return {
    round: {
      ...checked,
      tasks,
      status: allFixed ? 'completed' : 'active',
      ...(allFixed
        ? {
            completedAt: now,
            nextRoundAt: now + NEXT_ROUND_DELAY_SEC * 1000,
            savedRemainingMs: Math.max(0, checked.endsAt - now),
          }
        : {}),
    },
    changed: true,
  };
}

export function getNextRoundTotalMs(round: RepairRoundState): number {
  const savedMs =
    typeof round.savedRemainingMs === 'number'
      ? Math.max(0, round.savedRemainingMs)
      : 0;
  return savedMs + ROUND_CLEAR_BONUS_SEC * 1000;
}

export function getNextRoundCountdownMs(round: RepairRoundState, now: number): number {
  if (round.status !== 'completed' || typeof round.nextRoundAt !== 'number') return 0;
  return Math.max(0, round.nextRoundAt - now);
}

export function shouldAutoStartNextRound(round: RepairRoundState, now: number): boolean {
  return (
    round.status === 'completed' &&
    typeof round.nextRoundAt === 'number' &&
    now >= round.nextRoundAt
  );
}

export function getRemainingMs(round: RepairRoundState, now: number): number {
  if (round.status === 'completed') return getNextRoundCountdownMs(round, now);
  if (round.status === 'failed') return 0;
  return Math.max(0, round.endsAt - now);
}

export function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

export function getNearestRepairableTask(
  x: number,
  y: number,
  round: RepairRoundState,
  maxDist = INTERACT_RADIUS
): { task: ActiveRepairTask; station: RepairStationDef; dist: number } | null {
  if (round.status !== 'active') return null;
  let best: { task: ActiveRepairTask; station: RepairStationDef; dist: number } | null = null;
  for (const task of round.tasks) {
    if (task.fixed) continue;
    const station = REPAIR_STATION_MAP.get(task.stationId);
    if (!station) continue;
    const dist = Math.hypot(x - station.x, y - station.y);
    if (dist <= maxDist && (!best || dist < best.dist)) {
      best = { task, station, dist };
    }
  }
  return best;
}

export function getBrokenTasksByRoom(round: RepairRoundState): Map<RoomId, ActiveRepairTask[]> {
  const map = new Map<RoomId, ActiveRepairTask[]>();
  for (const task of round.tasks) {
    if (task.fixed) continue;
    const list = map.get(task.roomId);
    if (list) list.push(task);
    else map.set(task.roomId, [task]);
  }
  return map;
}

// --- Deterministic puzzle generators for ALL 10 repair types ---

export function generateWireColors(seed: number): {
  left: { id: number; color: string; label: string }[];
  right: { id: number; color: string; label: string }[];
} {
  const palette = [
    { id: 0, color: '#ef4444', label: 'Đỏ' },
    { id: 1, color: '#38bdf8', label: 'Xanh dương' },
    { id: 2, color: '#fbbf24', label: 'Vàng' },
    { id: 3, color: '#34d399', label: 'Xanh lá' },
  ];
  const rng = createSeededRng(seed);
  const left = shuffleWithRng(palette, rng);
  let right = shuffleWithRng(palette, rng);
  if (right.every((r, i) => r.id === left[i].id)) {
    right = [...right.slice(1), right[0]];
  }
  return { left, right };
}

export function generateSequenceGrid(seed: number): number[] {
  const rng = createSeededRng(seed);
  return shuffleWithRng([1, 2, 3, 4, 5, 6, 7, 8, 9], rng);
}

export function generateBreakerPuzzle(seed: number): {
  target: boolean[];
  initial: boolean[];
} {
  const rng = createSeededRng(seed);
  const target = Array.from({ length: 6 }, () => rng() > 0.45);
  const initial = target.map((v) => (rng() > 0.45 ? !v : v));
  let diffs = initial.filter((v, i) => v !== target[i]).length;
  for (let i = 0; i < 6 && diffs < 3; i++) {
    if (initial[i] === target[i]) {
      initial[i] = !target[i];
      diffs++;
    }
  }
  return { target, initial };
}

export function generateKeypadCode(seed: number): string {
  const rng = createSeededRng(seed);
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += String(Math.floor(rng() * 10));
  }
  return code;
}

export function generateFrequencyTarget(seed: number): {
  targetFreq: number;
  targetAmp: number;
  startFreq: number;
  startAmp: number;
} {
  const rng = createSeededRng(seed);
  const targetFreq = Math.round(2 + rng() * 5);
  const targetAmp = Math.round(25 + rng() * 45);
  let startFreq = Math.round(1 + rng() * 8);
  if (Math.abs(startFreq - targetFreq) < 2) startFreq = targetFreq > 5 ? targetFreq - 3 : targetFreq + 3;
  let startAmp = Math.round(15 + rng() * 65);
  if (Math.abs(startAmp - targetAmp) < 18) startAmp = targetAmp > 45 ? targetAmp - 25 : targetAmp + 25;
  return {
    targetFreq,
    targetAmp,
    startFreq: Math.max(1, Math.min(9, startFreq)),
    startAmp: Math.max(15, Math.min(80, startAmp)),
  };
}

// 7. Vặn van áp suất: 4 valves rotated 90/180/270 deg; tap each to bring to 0 deg
export function generateValvePuzzle(seed: number): number[] {
  const rng = createSeededRng(seed);
  const angles = [90, 180, 270];
  return Array.from({ length: 4 }, () => angles[Math.floor(rng() * angles.length)]);
}

// 8. Ghi nhớ tín hiệu: 4-step sequence across 4 glowing pads
export function generateMemorySequence(seed: number): number[] {
  const rng = createSeededRng(seed);
  return Array.from({ length: 4 }, () => Math.floor(rng() * 4));
}

// 9. Hàn vết nứt vỏ tàu: 4 crack nodes with (x, y) coords %
export function generateWeldPoints(seed: number): { id: number; x: number; y: number }[] {
  const rng = createSeededRng(seed);
  return [
    { id: 0, x: 18 + Math.round(rng() * 12), y: 28 + Math.round(rng() * 40) },
    { id: 1, x: 40 + Math.round(rng() * 10), y: 22 + Math.round(rng() * 52) },
    { id: 2, x: 60 + Math.round(rng() * 10), y: 24 + Math.round(rng() * 50) },
    { id: 3, x: 78 + Math.round(rng() * 10), y: 30 + Math.round(rng() * 38) },
  ];
}

// 10. Thay cầu chì cháy: 5 slots, 3 burnt red fuses that must be pulled & replaced
export function generateFuseSlots(seed: number): boolean[] {
  const rng = createSeededRng(seed);
  const burntIndices = shuffleWithRng([0, 1, 2, 3, 4], rng).slice(0, 3);
  return Array.from({ length: 5 }, (_, i) => !burntIndices.includes(i)); // false = burnt, true = healthy
}
