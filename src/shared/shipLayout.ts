import { SHIP_SCALE, type CorridorDef, type DoorwayDef, type RoomDef, type RoomId, type ShipProp } from './types';

const S = (n: number) => Math.round(n * SHIP_SCALE);

/**
 * Single source of truth for Tàu Viễn Chinh K-8 (5240 x 5280 — scaled 1.18x).
 * Ship faces RIGHT (+X = Bow/Helm, -X = Stern/Main Engine).
 *
 * Doorway rules:
 * - Phòng khách (lounge): EXACTLY 4 doorways (North, South, West, East)
 * - All other 29 rooms: EXACTLY 1 doorway each
 */

const BASE_ROOMS: RoomDef[] = [
  // --- STERN (WEST) ---
  {
    id: 'aux_engine_1',
    name: 'Động cơ phụ 1',
    shortName: 'ĐC phụ 1',
    role: 'Đẩy phụ mạn trái (Bắc)',
    x: 340,
    y: 260,
    w: 500,
    h: 400,
    floorBase: '#2b2420',
    floorAccent: '#3b302a',
    wallTrim: '#d97706',
    labelColor: '#fcd34d',
    waypointX: 680,
    waypointY: 460,
    sector: 'stern',
  },
  {
    id: 'main_engine',
    name: 'Phòng động cơ chính',
    shortName: 'ĐC chính',
    role: 'Lò phản ứng kép và ống xả đẩy chính',
    x: 160,
    y: 980,
    w: 660,
    h: 940,
    floorBase: '#271e1c',
    floorAccent: '#382a26',
    wallTrim: '#ea580c',
    labelColor: '#fdba74',
    waypointX: 640,
    waypointY: 1450,
    sector: 'stern',
  },
  {
    id: 'aux_engine_2',
    name: 'Động cơ phụ 2',
    shortName: 'ĐC phụ 2',
    role: 'Đẩy phụ mạn phải (Nam)',
    x: 340,
    y: 2240,
    w: 500,
    h: 400,
    floorBase: '#2b2420',
    floorAccent: '#3b302a',
    wallTrim: '#d97706',
    labelColor: '#fcd34d',
    waypointX: 680,
    waypointY: 2440,
    sector: 'stern',
  },

  // --- NORTH OUTER ---
  {
    id: 'electrical',
    name: 'Phòng điện',
    shortName: 'Phòng điện',
    role: 'Phân phối nguồn năng lượng toàn tàu',
    x: 1180,
    y: 180,
    w: 580,
    h: 440,
    floorBase: '#22252c',
    floorAccent: '#2f343e',
    wallTrim: '#eab308',
    labelColor: '#fde047',
    waypointX: 1470,
    waypointY: 500,
    sector: 'north',
  },
  {
    id: 'dorm',
    name: 'Phòng ngủ',
    shortName: 'Phòng ngủ',
    role: 'Khu nghỉ ngơi cho 8 thành viên phi hành đoàn',
    x: 1860,
    y: 180,
    w: 580,
    h: 440,
    floorBase: '#1f2536',
    floorAccent: '#2a3249',
    wallTrim: '#818cf8',
    labelColor: '#c7d2fe',
    waypointX: 2150,
    waypointY: 500,
    sector: 'north',
  },
  {
    id: 'armory',
    name: 'Phòng vũ khí',
    shortName: 'Vũ khí',
    role: 'Kho trang bị và đạn dược phòng thủ',
    x: 2540,
    y: 180,
    w: 580,
    h: 440,
    floorBase: '#272126',
    floorAccent: '#372c34',
    wallTrim: '#ef4444',
    labelColor: '#fca5a5',
    waypointX: 2830,
    waypointY: 500,
    sector: 'north',
  },

  // --- MID UPPER (Each opens South into Center Spine — 1 door each!) ---
  {
    id: 'aux_engine_3',
    name: 'Động cơ phụ 3',
    shortName: 'ĐC phụ 3',
    role: 'Đẩy phụ trung tâm cân bằng quỹ đạo',
    x: 1180,
    y: 960,
    w: 580,
    h: 330,
    floorBase: '#2c2520',
    floorAccent: '#3d322a',
    wallTrim: '#f59e0b',
    labelColor: '#fcd34d',
    waypointX: 1470,
    waypointY: 1180,
    sector: 'mid',
  },
  {
    id: 'dining',
    name: 'Phòng ăn',
    shortName: 'Phòng ăn',
    role: 'Khu bếp và bàn ăn tập trung',
    x: 1860,
    y: 960,
    w: 580,
    h: 330,
    floorBase: '#332a26',
    floorAccent: '#433630',
    wallTrim: '#f97316',
    labelColor: '#fed7aa',
    waypointX: 2150,
    waypointY: 1180,
    sector: 'mid',
  },
  {
    id: 'map_room',
    name: 'Phòng bản đồ toàn tàu',
    shortName: 'Bản đồ tàu',
    role: 'Bàn chiếu cấu trúc và định vị toàn tàu',
    x: 2540,
    y: 960,
    w: 580,
    h: 330,
    floorBase: '#182936',
    floorAccent: '#213849',
    wallTrim: '#22d3ee',
    labelColor: '#67e8f9',
    waypointX: 2830,
    waypointY: 1215,
    sector: 'mid',
  },

  // --- MID LOWER (Lounge is central 4-door hub flanked by side corridors!) ---
  {
    id: 'zen_oxygen',
    name: 'Phòng thiên',
    shortName: 'Phòng thiên',
    role: 'Khu vườn sinh thái cung cấp ô xi cho toàn tàu',
    x: 1180,
    y: 1610,
    w: 520,
    h: 330,
    floorBase: '#1d362a',
    floorAccent: '#274838',
    wallTrim: '#34d399',
    labelColor: '#6ee7b7',
    waypointX: 1440,
    waypointY: 1660,
    sector: 'mid',
  },
  {
    id: 'lounge',
    name: 'Phòng khách',
    shortName: 'Phòng khách',
    role: 'Trung tâm sinh hoạt chung — 4 cửa kết nối Đông, Tây, Nam, Bắc',
    x: 1890,
    y: 1610,
    w: 520,
    h: 330,
    floorBase: '#253230',
    floorAccent: '#31423e',
    wallTrim: '#14b8a6',
    labelColor: '#99f6e4',
    waypointX: 2150,
    waypointY: 1850,
    sector: 'mid',
  },
  {
    id: 'shields',
    name: 'Phòng điều chỉnh và vá lá chắn',
    shortName: 'Lá chắn',
    role: 'Kiểm soát cường độ và vá lớp lá chắn bảo vệ tàu',
    x: 2600,
    y: 1610,
    w: 520,
    h: 330,
    floorBase: '#19293b',
    floorAccent: '#223851',
    wallTrim: '#38bdf8',
    labelColor: '#7dd3fc',
    waypointX: 2860,
    waypointY: 1665,
    sector: 'mid',
  },

  // --- SOUTH OUTER (Each opens North into South Corridor — 1 door each!) ---
  {
    id: 'medbay',
    name: 'Phòng khám',
    shortName: 'Phòng khám',
    role: 'Khu y tế, máy quét và giường cấp cứu',
    x: 1180,
    y: 2280,
    w: 580,
    h: 440,
    floorBase: '#d4e2e6',
    floorAccent: '#e2ecef',
    wallTrim: '#0ea5e9',
    labelColor: '#0369a1',
    waypointX: 1470,
    waypointY: 2430,
    sector: 'south',
  },
  {
    id: 'restroom',
    name: 'Phòng vệ sinh',
    shortName: 'Vệ sinh',
    role: 'Buồng vệ sinh và khu bồn rửa khử khuẩn',
    x: 1860,
    y: 2280,
    w: 580,
    h: 440,
    floorBase: '#b8ccd4',
    floorAccent: '#c9dbe2',
    wallTrim: '#64748b',
    labelColor: '#334155',
    waypointX: 2150,
    waypointY: 2430,
    sector: 'south',
  },
  {
    id: 'turret',
    name: 'Phòng bắn thiên thạch',
    shortName: 'Bắn thiên thạch',
    role: 'Ụ pháo xoay tiêu diệt thiên thạch tiếp cận',
    x: 2540,
    y: 2280,
    w: 580,
    h: 440,
    floorBase: '#202633',
    floorAccent: '#2b3446',
    wallTrim: '#f43f5e',
    labelColor: '#fda4af',
    waypointX: 2830,
    waypointY: 2410,
    sector: 'south',
  },

  // --- BOW (EAST) ---
  {
    id: 'helm',
    name: 'Phòng điều khiển tàu',
    shortName: 'Điều khiển tàu',
    role: 'Buồng lái chính quan sát và né thiên thạch',
    x: 3440,
    y: 1020,
    w: 680,
    h: 860,
    floorBase: '#152233',
    floorAccent: '#1e3048',
    wallTrim: '#38bdf8',
    labelColor: '#bae6fd',
    waypointX: 3680,
    waypointY: 1450,
    sector: 'bow',
  },

  // --- NEW EXPANDED WINGS (5 brand-new rooms — 1 door each!) ---
  {
    id: 'bio_lab',
    name: 'Phòng thí nghiệm & Kháng virus',
    shortName: 'Kháng virus',
    role: 'Pha chế thuốc kháng virus và quét mầm bệnh',
    x: 3460,
    y: 400,
    w: 560,
    h: 420,
    floorBase: '#192f34',
    floorAccent: '#213f46',
    wallTrim: '#10b981',
    labelColor: '#6ee7b7',
    waypointX: 3660,
    waypointY: 610,
    sector: 'north',
  },
  {
    id: 'cargo_bay',
    name: 'Kho hàng & Vật tư',
    shortName: 'Kho hàng',
    role: 'Dự trữ lương thực, đạn dược và linh kiện thay thế',
    x: 3460,
    y: 2080,
    w: 560,
    h: 420,
    floorBase: '#2d261e',
    floorAccent: '#3d3328',
    wallTrim: '#f59e0b',
    labelColor: '#fde68a',
    waypointX: 3660,
    waypointY: 2290,
    sector: 'south',
  },
  {
    id: 'hydroponics',
    name: 'Nhà kính thủy canh',
    shortName: 'Nhà kính',
    role: 'Trồng rau sạch cung cấp độ no và ô xi tự nhiên',
    x: 1180,
    y: 3000,
    w: 580,
    h: 420,
    floorBase: '#1a3326',
    floorAccent: '#244634',
    wallTrim: '#4ade80',
    labelColor: '#bbf7d0',
    waypointX: 1470,
    waypointY: 3160,
    sector: 'south',
  },
  {
    id: 'gym',
    name: 'Phòng tập thể lực',
    shortName: 'Thể lực',
    role: 'Rèn luyện thể lực và phục hồi sức khỏe cho thủy thủ',
    x: 1860,
    y: 3000,
    w: 580,
    h: 420,
    floorBase: '#262436',
    floorAccent: '#333049',
    wallTrim: '#a855f7',
    labelColor: '#e9d5ff',
    waypointX: 2150,
    waypointY: 3160,
    sector: 'south',
  },
  {
    id: 'comms',
    name: 'Phòng liên lạc & Quan sát',
    shortName: 'Liên lạc',
    role: 'Giải mã tín hiệu, dò ổ virus và cảnh báo thiên thạch',
    x: 2540,
    y: 3000,
    w: 580,
    h: 420,
    floorBase: '#162436',
    floorAccent: '#1f334d',
    wallTrim: '#06b6d4',
    labelColor: '#a5f3fc',
    waypointX: 2830,
    waypointY: 3160,
    sector: 'south',
  },
  // --- 3 NEW RESOURCE & LOGISTICS ROOMS (1 door each!) ---
  {
    id: 'asteroid_collector',
    name: 'Phòng thu thập thiên thạch',
    shortName: 'Thu thập TT',
    role: 'Khoan hút quặng thiên thạch thô ngoài không gian để đưa vào điều chế',
    x: 340,
    y: 2720,
    w: 500,
    h: 400,
    floorBase: '#272226',
    floorAccent: '#383036',
    wallTrim: '#f97316',
    labelColor: '#fdba74',
    waypointX: 680,
    waypointY: 2915,
    sector: 'stern',
  },
  {
    id: 'supply_dock',
    name: 'Phòng nhận hàng tàu tiếp tế',
    shortName: 'Tiếp tế',
    role: 'Bến cập tàu tiếp tế nhận kiện hàng, lương thực và bộ y tế',
    x: 3460,
    y: 2560,
    w: 560,
    h: 380,
    floorBase: '#1b2b34',
    floorAccent: '#253b47',
    wallTrim: '#38bdf8',
    labelColor: '#7dd3fc',
    waypointX: 3660,
    waypointY: 2820,
    sector: 'south',
  },
  {
    id: 'ore_refinery',
    name: 'Phòng điều chế thiên thạch',
    shortName: 'Điều chế',
    role: 'Lò tinh luyện thiên thạch thô thành tinh thể, dầu động cơ và đạn dược',
    x: 3460,
    y: 3020,
    w: 560,
    h: 380,
    floorBase: '#2a221d',
    floorAccent: '#3c3028',
    wallTrim: '#fbbf24',
    labelColor: '#fde68a',
    waypointX: 3660,
    waypointY: 3175,
    sector: 'south',
  },
  // --- 6 NEW EXPANDED DEEP-SPACE WING ROOMS (1 door each!) ---
  {
    id: 'observatory',
    name: 'Đài thiên văn vũ trụ',
    shortName: 'Thiên văn',
    role: 'Kính viễn vọng dò quỹ đạo thiên thạch và vẽ bản đồ tinh vân',
    x: 340,
    y: 3520,
    w: 500,
    h: 400,
    floorBase: '#121d33',
    floorAccent: '#1b2b4a',
    wallTrim: '#60a5fa',
    labelColor: '#bfdbfe',
    waypointX: 710,
    waypointY: 3695,
    sector: 'stern',
  },
  {
    id: 'sleep_bay',
    name: 'Khoang ngủ đông & Nghỉ ca',
    shortName: 'Ngủ đông',
    role: 'Khu buồng ngủ thứ hai giúp phi hành đoàn hoàn thành đủ 6h ngủ/ngày',
    x: 1180,
    y: 3780,
    w: 580,
    h: 420,
    floorBase: '#1c2138',
    floorAccent: '#272f4f',
    wallTrim: '#a78bfa',
    labelColor: '#ddd6fe',
    waypointX: 1470,
    waypointY: 3920,
    sector: 'south',
  },
  {
    id: 'robotics_bay',
    name: 'Xưởng cơ khí & Robot',
    shortName: 'Xưởng Robot',
    role: 'Chế tạo và bảo trì robot phụ trợ, lắp ráp vật tư chiến thuật',
    x: 1860,
    y: 3780,
    w: 580,
    h: 420,
    floorBase: '#26231f',
    floorAccent: '#36322b',
    wallTrim: '#f59e0b',
    labelColor: '#fde68a',
    waypointX: 2150,
    waypointY: 3945,
    sector: 'south',
  },
  {
    id: 'navigation_archive',
    name: 'Thư viện & Hộp đen',
    shortName: 'Hộp đen',
    role: 'Lưu trữ dữ liệu hành trình, mật mã và lịch sử toàn tàu K-8',
    x: 2540,
    y: 3780,
    w: 580,
    h: 420,
    floorBase: '#192634',
    floorAccent: '#233548',
    wallTrim: '#38bdf8',
    labelColor: '#bae6fd',
    waypointX: 2830,
    waypointY: 3890,
    sector: 'south',
  },
  {
    id: 'water_plant',
    name: 'Nhà máy lọc nước & Sinh khí',
    shortName: 'Lọc nước',
    role: 'Tuần hoàn nước tinh khiết và bổ sung ô xi dự phòng toàn tàu',
    x: 3460,
    y: 3480,
    w: 560,
    h: 380,
    floorBase: '#152c31',
    floorAccent: '#1d3c42',
    wallTrim: '#2dd4bf',
    labelColor: '#99f6e4',
    waypointX: 3685,
    waypointY: 3615,
    sector: 'south',
  },
  {
    id: 'shuttle_bay',
    name: 'Bãi đáp tàu con thoi',
    shortName: 'Con thoi',
    role: 'Khoang phóng tàu trinh sát thu thập khoáng sản ngoài vành đai',
    x: 3460,
    y: 3940,
    w: 560,
    h: 360,
    floorBase: '#1e2430',
    floorAccent: '#2a3242',
    wallTrim: '#fb7185',
    labelColor: '#fecdd3',
    waypointX: 3660,
    waypointY: 4115,
    sector: 'south',
  },
  // --- 31st ROOM: CAREER / JOB ASSIGNMENT HALL (1 door North -> south_corridor) ---
  {
    id: 'career_hall',
    name: 'Phòng Phân công Nghề',
    shortName: 'Phân công',
    role: 'Chọn hoặc đổi nghề nghiệp (Bác sĩ, Thợ điện, Phi công trưởng, Phá thiên thạch, Radar, Tuần tra...)',
    x: 1860,
    y: 4360,
    w: 580,
    h: 420,
    floorBase: '#1d2738',
    floorAccent: '#27364f',
    wallTrim: '#38bdf8',
    labelColor: '#bae6fd',
    waypointX: 2150,
    waypointY: 4495,
    sector: 'south',
  },
];

const BASE_CORRIDORS: CorridorDef[] = [
  // Grand horizontal cruiser decks
  { id: 'north_corridor', x: 920, y: 700, w: 4230, h: 160, label: 'Hành lang Khoa học & Nghỉ ngơi (Bắc)' },
  { id: 'center_spine', x: 800, y: 1450, w: 4430, h: 180, label: 'Đại lộ Trung tâm (Mũi ↔ Đuôi)' },
  { id: 'south_corridor', x: 920, y: 2120, w: 4230, h: 160, label: 'Hành lang Phòng thủ & Công nghiệp (Nam)' },
  // Four clean vertical connector spines (short loop walks across the cruiser!)
  { id: 'west_spine', x: 920, y: 200, w: 150, h: 2520, label: 'Trục Đuôi tàu (Tây)' },
  { id: 'mid_west_spine', x: 2590, y: 1450, w: 140, h: 830, label: 'Trục Tây Phòng khách' },
  { id: 'mid_east_spine', x: 3330, y: 1450, w: 140, h: 1590, label: 'Trục Đông & Bến tiếp tế' },
  { id: 'east_spine', x: 5000, y: 200, w: 150, h: 2520, label: 'Trục Mũi tàu (Đông)' },
];

// STRICT DOORWAY LAYOUT:
// - Phòng khách (lounge): 4 doorways (North, South, West, East)
// - All other 30 rooms: EXACTLY 1 doorway each
const BASE_DOORWAYS: DoorwayDef[] = [
  // Stern (3 rooms -> 1 door each)
  { id: 'door_aux1_e', roomId: 'aux_engine_1', x: 820, y: 400, w: 140, h: 120, orientation: 'h' },
  { id: 'door_main_e', roomId: 'main_engine', x: 800, y: 1390, w: 160, h: 120, orientation: 'h' },
  { id: 'door_aux2_e', roomId: 'aux_engine_2', x: 820, y: 2380, w: 140, h: 120, orientation: 'h' },

  // North outer (3 rooms -> 1 door each)
  { id: 'door_elec_s', roomId: 'electrical', x: 1410, y: 600, w: 120, h: 140, orientation: 'v' },
  { id: 'door_dorm_s', roomId: 'dorm', x: 2090, y: 600, w: 120, h: 140, orientation: 'v' },
  { id: 'door_armory_s', roomId: 'armory', x: 2770, y: 600, w: 120, h: 140, orientation: 'v' },

  // Mid upper (3 rooms -> 1 door each opening onto horizontal corridor)
  { id: 'door_aux3_s', roomId: 'aux_engine_3', x: 1410, y: 1270, w: 120, h: 120, orientation: 'v' },
  { id: 'door_dining_s', roomId: 'dining', x: 2090, y: 1270, w: 120, h: 120, orientation: 'v' },
  { id: 'door_map_s', roomId: 'map_room', x: 2770, y: 1270, w: 120, h: 120, orientation: 'v' },

  // Mid lower: Zen (1 door North) + Shields (1 door North)
  { id: 'door_zen_n', roomId: 'zen_oxygen', x: 1380, y: 1510, w: 120, h: 120, orientation: 'v' },
  { id: 'door_shields_n', roomId: 'shields', x: 2800, y: 1510, w: 120, h: 120, orientation: 'v' },

  // Phòng khách (lounge): EXACTLY 4 DOORS (North, South, West, East!)
  { id: 'door_lounge_n', roomId: 'lounge', x: 2090, y: 1510, w: 120, h: 120, orientation: 'v' },
  { id: 'door_lounge_s', roomId: 'lounge', x: 2090, y: 1920, w: 120, h: 120, orientation: 'v' },
  { id: 'door_lounge_w', roomId: 'lounge', x: 1830, y: 1720, w: 80, h: 110, orientation: 'h' },
  { id: 'door_lounge_e', roomId: 'lounge', x: 2390, y: 1720, w: 80, h: 110, orientation: 'h' },

  // South outer (3 rooms -> 1 door each)
  { id: 'door_med_n', roomId: 'medbay', x: 1410, y: 2160, w: 120, h: 140, orientation: 'v' },
  { id: 'door_rest_n', roomId: 'restroom', x: 2090, y: 2160, w: 120, h: 140, orientation: 'v' },
  { id: 'door_turret_n', roomId: 'turret', x: 2770, y: 2160, w: 120, h: 140, orientation: 'v' },

  // Bow (Helm -> 1 door West)
  { id: 'door_helm_w', roomId: 'helm', x: 3340, y: 1380, w: 120, h: 140, orientation: 'h' },

  // Expanded wing doors (1 door each!)
  { id: 'door_bio_w', roomId: 'bio_lab', x: 3340, y: 550, w: 140, h: 120, orientation: 'h' },
  { id: 'door_cargo_w', roomId: 'cargo_bay', x: 3340, y: 2230, w: 140, h: 120, orientation: 'h' },
  { id: 'door_hydro_n', roomId: 'hydroponics', x: 1410, y: 2900, w: 120, h: 120, orientation: 'v' },
  { id: 'door_gym_n', roomId: 'gym', x: 2090, y: 2900, w: 120, h: 120, orientation: 'v' },
  { id: 'door_comms_n', roomId: 'comms', x: 2770, y: 2900, w: 120, h: 120, orientation: 'v' },
  // 3 resource & logistics room doors (1 door each!)
  { id: 'door_asteroid_e', roomId: 'asteroid_collector', x: 820, y: 2790, w: 140, h: 120, orientation: 'h' },
  { id: 'door_supply_w', roomId: 'supply_dock', x: 3340, y: 2770, w: 140, h: 120, orientation: 'h' },
  { id: 'door_refinery_w', roomId: 'ore_refinery', x: 3340, y: 3110, w: 140, h: 120, orientation: 'h' },
  // 6 new deep-space wing doors (1 door each!)
  { id: 'door_obs_e', roomId: 'observatory', x: 820, y: 3570, w: 140, h: 120, orientation: 'h' },
  { id: 'door_sleep_n', roomId: 'sleep_bay', x: 1410, y: 3680, w: 120, h: 120, orientation: 'v' },
  { id: 'door_robotics_n', roomId: 'robotics_bay', x: 2090, y: 3680, w: 120, h: 120, orientation: 'v' },
  { id: 'door_archive_n', roomId: 'navigation_archive', x: 2770, y: 3680, w: 120, h: 120, orientation: 'v' },
  { id: 'door_water_w', roomId: 'water_plant', x: 3340, y: 3560, w: 140, h: 120, orientation: 'h' },
  { id: 'door_shuttle_w', roomId: 'shuttle_bay', x: 3340, y: 4000, w: 140, h: 120, orientation: 'h' },
  // 31st room door (1 door North -> south_corridor)
  { id: 'door_career_n', roomId: 'career_hall', x: 2090, y: 4260, w: 120, h: 120, orientation: 'v' },
];

// Detailed furniture & stations inside all 31 rooms.
// Every single doorway has generous clear walking lanes!
const BASE_PROPS: ShipProp[] = [
  // Động cơ phụ 1
  { id: 'p_aux1_t1', kind: 'aux_turbine', x: 390, y: 310, w: 155, h: 120, solid: true },
  { id: 'p_aux1_t2', kind: 'aux_turbine', x: 390, y: 495, w: 155, h: 120, solid: true },
  { id: 'p_aux1_c1', kind: 'pipe_console', x: 615, y: 280, w: 150, h: 52, solid: true },
  { id: 'p_aux1_c2', kind: 'pipe_console', x: 615, y: 585, w: 150, h: 48, solid: true },

  // Động cơ chính
  { id: 'p_main_r1', kind: 'main_reactor', x: 245, y: 1090, w: 225, h: 225, solid: true, label: 'Lò phản ứng A' },
  { id: 'p_main_r2', kind: 'main_reactor', x: 245, y: 1585, w: 225, h: 225, solid: true, label: 'Lò phản ứng B' },
  { id: 'p_main_c1', kind: 'pipe_console', x: 565, y: 1025, w: 185, h: 56, solid: true },
  { id: 'p_main_c2', kind: 'pipe_console', x: 565, y: 1820, w: 185, h: 56, solid: true },
  { id: 'p_main_c3', kind: 'elec_panel', x: 585, y: 1150, w: 96, h: 110, solid: true },
  { id: 'p_main_c4', kind: 'elec_panel', x: 585, y: 1640, w: 96, h: 110, solid: true },

  // Động cơ phụ 2
  { id: 'p_aux2_t1', kind: 'aux_turbine', x: 390, y: 2290, w: 155, h: 120, solid: true },
  { id: 'p_aux2_t2', kind: 'aux_turbine', x: 390, y: 2475, w: 155, h: 120, solid: true },
  { id: 'p_aux2_c1', kind: 'pipe_console', x: 615, y: 2265, w: 150, h: 48, solid: true },
  { id: 'p_aux2_c2', kind: 'pipe_console', x: 615, y: 2565, w: 150, h: 52, solid: true },

  // Phòng điện
  { id: 'p_elec_coil1', kind: 'elec_coil', x: 1230, y: 235, w: 110, h: 110, solid: true },
  { id: 'p_elec_coil2', kind: 'elec_coil', x: 1600, y: 235, w: 110, h: 110, solid: true },
  { id: 'p_elec_panel1', kind: 'elec_panel', x: 1220, y: 425, w: 100, h: 135, solid: true },
  { id: 'p_elec_panel2', kind: 'elec_panel', x: 1620, y: 425, w: 100, h: 135, solid: true },
  { id: 'p_elec_panel3', kind: 'elec_panel', x: 1390, y: 215, w: 160, h: 72, solid: true },

  // Phòng ngủ (6 giường tầng = 12 chỗ, đủ thoải mái cho 8 thành viên)
  { id: 'p_bed_1', kind: 'bunk_bed', x: 1900, y: 215, w: 84, h: 132, solid: true, label: '01' },
  { id: 'p_bed_2', kind: 'bunk_bed', x: 2028, y: 215, w: 84, h: 132, solid: true, label: '02' },
  { id: 'p_bed_3', kind: 'bunk_bed', x: 2184, y: 215, w: 84, h: 132, solid: true, label: '03' },
  { id: 'p_bed_4', kind: 'bunk_bed', x: 2312, y: 215, w: 84, h: 132, solid: true, label: '04' },
  { id: 'p_bed_5', kind: 'bunk_bed', x: 1900, y: 412, w: 84, h: 120, solid: true, label: '05' },
  { id: 'p_bed_6', kind: 'bunk_bed', x: 2312, y: 412, w: 84, h: 120, solid: true, label: '06' },
  { id: 'p_locker_1', kind: 'locker_bank', x: 1895, y: 576, w: 130, h: 28, solid: true },
  { id: 'p_locker_2', kind: 'locker_bank', x: 2275, y: 576, w: 130, h: 28, solid: true },

  // Phòng vũ khí
  { id: 'p_arm_r1', kind: 'weapon_rack', x: 2590, y: 215, w: 180, h: 52, solid: true },
  { id: 'p_arm_r2', kind: 'weapon_rack', x: 2890, y: 215, w: 180, h: 52, solid: true },
  { id: 'p_arm_c1', kind: 'ammo_crate', x: 2600, y: 370, w: 90, h: 72, solid: true },
  { id: 'p_arm_c2', kind: 'ammo_crate', x: 2970, y: 370, w: 90, h: 72, solid: true },
  { id: 'p_arm_desk', kind: 'armory_desk', x: 2770, y: 335, w: 120, h: 66, solid: true },

  // Động cơ phụ 3 (Mid Upper West)
  { id: 'p_aux3_t1', kind: 'aux_turbine', x: 1225, y: 1030, w: 128, h: 175, solid: true },
  { id: 'p_aux3_t2', kind: 'aux_turbine', x: 1587, y: 1030, w: 128, h: 175, solid: true },
  { id: 'p_aux3_c1', kind: 'pipe_console', x: 1395, y: 985, w: 150, h: 48, solid: true },

  // Phòng ăn
  { id: 'p_din_galley', kind: 'counter_galley', x: 1900, y: 985, w: 175, h: 56, solid: true },
  { id: 'p_din_t1', kind: 'table_dining', x: 1920, y: 1110, w: 122, h: 86, solid: true },
  { id: 'p_din_t2', kind: 'table_dining', x: 2255, y: 1110, w: 122, h: 86, solid: true },
  { id: 'p_din_p1', kind: 'plant_pot', x: 2375, y: 990, w: 42, h: 42, solid: false },
  { id: 'p_din_vend', kind: 'elec_panel', x: 2245, y: 985, w: 95, h: 48, solid: true },

  // Phòng bản đồ toàn tàu (wide walkways around holo_table so radar scan is easy to reach!)
  { id: 'p_map_holo', kind: 'holo_table', x: 2730, y: 1090, w: 200, h: 104, solid: true, label: 'Bản đồ K-8' },
  { id: 'p_map_c1', kind: 'map_console', x: 2562, y: 992, w: 88, h: 48, solid: true },
  { id: 'p_map_c2', kind: 'map_console', x: 3010, y: 992, w: 88, h: 48, solid: true },

  // Phòng thiên
  { id: 'p_zen_pond', kind: 'zen_pond', x: 1355, y: 1708, w: 170, h: 125, solid: true, label: 'Hồ ô xi' },
  { id: 'p_zen_tree1', kind: 'zen_tree', x: 1215, y: 1650, w: 86, h: 86, solid: true },
  { id: 'p_zen_tree2', kind: 'zen_tree', x: 1580, y: 1650, w: 86, h: 86, solid: true },
  { id: 'p_zen_o2_1', kind: 'o2_tank', x: 1210, y: 1812, w: 72, h: 92, solid: true },
  { id: 'p_zen_o2_2', kind: 'o2_tank', x: 1600, y: 1812, w: 72, h: 92, solid: true },
  { id: 'p_zen_st1', kind: 'zen_stone', x: 1300, y: 1785, w: 34, h: 26, solid: false },
  { id: 'p_zen_st2', kind: 'zen_stone', x: 1545, y: 1805, w: 30, h: 24, solid: false },

  // Phòng khách (4-DOOR GRAND HUB)
  { id: 'p_lng_s1', kind: 'sofa_lounge', x: 1938, y: 1636, w: 112, h: 56, solid: true },
  { id: 'p_lng_s2', kind: 'sofa_lounge', x: 2250, y: 1636, w: 112, h: 56, solid: true },
  { id: 'p_lng_s3', kind: 'sofa_lounge', x: 1938, y: 1858, w: 112, h: 56, solid: true },
  { id: 'p_lng_s4', kind: 'sofa_lounge', x: 2250, y: 1858, w: 112, h: 56, solid: true },
  { id: 'p_lng_cf1', kind: 'coffee_table', x: 2112, y: 1752, w: 76, h: 46, solid: true },
  { id: 'p_lng_p1', kind: 'plant_pot', x: 1898, y: 1618, w: 36, h: 36, solid: false },
  { id: 'p_lng_p2', kind: 'plant_pot', x: 2366, y: 1618, w: 36, h: 36, solid: false },
  { id: 'p_lng_p3', kind: 'plant_pot', x: 1898, y: 1894, w: 36, h: 36, solid: false },
  { id: 'p_lng_p4', kind: 'plant_pot', x: 2366, y: 1894, w: 36, h: 36, solid: false },

  // Phòng điều chỉnh và vá lá chắn
  { id: 'p_shd_core', kind: 'shield_core', x: 2775, y: 1685, w: 170, h: 120, solid: true, label: 'Lõi lá chắn' },
  { id: 'p_shd_c1', kind: 'shield_console', x: 2625, y: 1862, w: 96, h: 48, solid: true },
  { id: 'p_shd_c2', kind: 'shield_console', x: 2999, y: 1862, w: 96, h: 48, solid: true },

  // Phòng khám
  { id: 'p_med_b1', kind: 'med_bed', x: 1225, y: 2430, w: 96, h: 140, solid: true },
  { id: 'p_med_b2', kind: 'med_bed', x: 1615, y: 2430, w: 96, h: 140, solid: true },
  { id: 'p_med_scan', kind: 'med_scanner', x: 1400, y: 2530, w: 140, h: 130, solid: true, label: 'Máy quét' },
  { id: 'p_med_cab', kind: 'med_cabinet', x: 1220, y: 2310, w: 130, h: 44, solid: true },
  { id: 'p_med_cab2', kind: 'med_cabinet', x: 1590, y: 2310, w: 130, h: 44, solid: true },

  // Phòng vệ sinh
  { id: 'p_rest_s1', kind: 'toilet_stall', x: 1895, y: 2545, w: 88, h: 140, solid: true },
  { id: 'p_rest_s2', kind: 'toilet_stall', x: 2025, y: 2545, w: 88, h: 140, solid: true },
  { id: 'p_rest_s3', kind: 'toilet_stall', x: 2175, y: 2545, w: 88, h: 140, solid: true },
  { id: 'p_rest_s4', kind: 'toilet_stall', x: 2305, y: 2545, w: 88, h: 140, solid: true },
  { id: 'p_rest_sink1', kind: 'sink_counter', x: 1890, y: 2340, w: 48, h: 150, solid: true },
  { id: 'p_rest_sink2', kind: 'sink_counter', x: 2362, y: 2340, w: 48, h: 150, solid: true },

  // Phòng bắn thiên thạch
  { id: 'p_tur_gun', kind: 'turret_mount', x: 2740, y: 2470, w: 180, h: 180, solid: true, label: 'Ụ pháo' },
  { id: 'p_tur_a1', kind: 'ammo_crate', x: 2580, y: 2550, w: 92, h: 78, solid: true },
  { id: 'p_tur_a2', kind: 'ammo_crate', x: 2985, y: 2550, w: 92, h: 78, solid: true },
  { id: 'p_tur_c1', kind: 'shield_console', x: 2580, y: 2320, w: 120, h: 48, solid: true },

  // Phòng điều khiển tàu (Helm / Bridge)
  { id: 'p_helm_main', kind: 'helm_console', x: 3860, y: 1210, w: 145, h: 480, solid: true, label: 'Điều khiển lái' },
  { id: 'p_helm_chair', kind: 'pilot_chair', x: 3775, y: 1420, w: 58, h: 60, solid: false },
  { id: 'p_helm_side1', kind: 'map_console', x: 3530, y: 1080, w: 180, h: 60, solid: true },
  { id: 'p_helm_side2', kind: 'map_console', x: 3530, y: 1760, w: 180, h: 60, solid: true },

  // Phòng thí nghiệm & Kháng virus (bio_lab)
  { id: 'p_bio_t1', kind: 'bio_tank', x: 3760, y: 445, w: 84, h: 112, solid: true, label: 'Bình A' },
  { id: 'p_bio_t2', kind: 'bio_tank', x: 3897, y: 445, w: 84, h: 112, solid: true, label: 'Bình B' },
  { id: 'p_bio_c1', kind: 'med_cabinet', x: 3790, y: 740, w: 170, h: 48, solid: true },
  { id: 'p_bio_s1', kind: 'med_scanner', x: 3520, y: 430, w: 120, h: 80, solid: true },

  // Kho hàng & Vật tư (cargo_bay)
  { id: 'p_cgo_1', kind: 'cargo_crate', x: 3750, y: 2120, w: 86, h: 86, solid: true },
  { id: 'p_cgo_2', kind: 'cargo_crate', x: 3894, y: 2120, w: 86, h: 86, solid: true },
  { id: 'p_cgo_3', kind: 'cargo_crate', x: 3750, y: 2365, w: 86, h: 86, solid: true },
  { id: 'p_cgo_4', kind: 'cargo_crate', x: 3894, y: 2365, w: 86, h: 86, solid: true },
  { id: 'p_cgo_desk', kind: 'armory_desk', x: 3510, y: 2390, w: 120, h: 66, solid: true },

  // Nhà kính thủy canh (hydroponics)
  { id: 'p_hyd_1', kind: 'hydro_bed', x: 1220, y: 3120, w: 140, h: 145, solid: true },
  { id: 'p_hyd_2', kind: 'hydro_bed', x: 1580, y: 3120, w: 140, h: 145, solid: true },
  { id: 'p_hyd_o1', kind: 'o2_tank', x: 1225, y: 3320, w: 92, h: 68, solid: true },
  { id: 'p_hyd_o2', kind: 'o2_tank', x: 1625, y: 3320, w: 92, h: 68, solid: true },

  // Phòng tập thể lực (gym)
  { id: 'p_gym_1', kind: 'gym_rack', x: 1900, y: 3120, w: 128, h: 112, solid: true },
  { id: 'p_gym_2', kind: 'gym_rack', x: 2270, y: 3120, w: 128, h: 112, solid: true },
  { id: 'p_gym_b1', kind: 'sofa_lounge', x: 1905, y: 3330, w: 120, h: 52, solid: true },
  { id: 'p_gym_b2', kind: 'sofa_lounge', x: 2275, y: 3330, w: 120, h: 52, solid: true },

  // Phòng liên lạc & Quan sát (comms)
  { id: 'p_com_d1', kind: 'comms_dish', x: 2585, y: 3130, w: 116, h: 116, solid: true },
  { id: 'p_com_d2', kind: 'comms_dish', x: 2960, y: 3130, w: 116, h: 116, solid: true },
  { id: 'p_com_c1', kind: 'map_console', x: 2740, y: 3325, w: 180, h: 58, solid: true },

  // Phòng thu thập thiên thạch (asteroid_collector)
  { id: 'p_ast_rig1', kind: 'mining_rig', x: 385, y: 2770, w: 150, h: 110, solid: true, label: 'Mũi khoan A' },
  { id: 'p_ast_rig2', kind: 'mining_rig', x: 385, y: 2955, w: 150, h: 110, solid: true, label: 'Mũi khoan B' },
  { id: 'p_ast_crate1', kind: 'cargo_crate', x: 615, y: 2750, w: 100, h: 66, solid: true },
  { id: 'p_ast_c1', kind: 'pipe_console', x: 615, y: 3025, w: 150, h: 52, solid: true },

  // Phòng nhận hàng tàu tiếp tế (supply_dock)
  { id: 'p_sup_b1', kind: 'supply_beacon', x: 3855, y: 2635, w: 120, h: 120, solid: true, label: 'Cửa nhận hàng' },
  { id: 'p_sup_c1', kind: 'cargo_crate', x: 3530, y: 2595, w: 82, h: 72, solid: true },
  { id: 'p_sup_c2', kind: 'cargo_crate', x: 3664, y: 2595, w: 82, h: 72, solid: true },
  { id: 'p_sup_desk', kind: 'armory_desk', x: 3825, y: 2825, w: 130, h: 66, solid: true },

  // Phòng điều chế thiên thạch (ore_refinery)
  { id: 'p_ref_f1', kind: 'refinery_furnace', x: 3780, y: 3075, w: 170, h: 120, solid: true, label: 'Lò điều chế' },
  { id: 'p_ref_t1', kind: 'o2_tank', x: 3850, y: 3255, w: 96, h: 86, solid: true },
  { id: 'p_ref_c1', kind: 'pipe_console', x: 3530, y: 3290, w: 160, h: 52, solid: true },
  { id: 'p_ref_cr', kind: 'cargo_crate', x: 3530, y: 3048, w: 100, h: 50, solid: true },

  // Đài thiên văn vũ trụ
  { id: 'p_obs_dish1', kind: 'comms_dish', x: 385, y: 3570, w: 120, h: 120, solid: true },
  { id: 'p_obs_dish2', kind: 'comms_dish', x: 385, y: 3760, w: 120, h: 120, solid: true },
  { id: 'p_obs_holo', kind: 'holo_table', x: 615, y: 3555, w: 130, h: 80, solid: true, label: 'Quỹ đạo' },
  { id: 'p_obs_c1', kind: 'map_console', x: 615, y: 3760, w: 150, h: 52, solid: true },

  // Khoang ngủ đông & Nghỉ ca
  { id: 'p_slp_1', kind: 'bunk_bed', x: 1220, y: 3825, w: 84, h: 126, solid: true, label: '07' },
  { id: 'p_slp_2', kind: 'bunk_bed', x: 1220, y: 4020, w: 84, h: 126, solid: true, label: '08' },
  { id: 'p_slp_3', kind: 'bunk_bed', x: 1636, y: 3825, w: 84, h: 126, solid: true, label: '09' },
  { id: 'p_slp_4', kind: 'bunk_bed', x: 1636, y: 4020, w: 84, h: 126, solid: true, label: '10' },
  { id: 'p_slp_5', kind: 'bunk_bed', x: 1360, y: 4040, w: 84, h: 120, solid: true, label: '11' },
  { id: 'p_slp_6', kind: 'bunk_bed', x: 1496, y: 4040, w: 84, h: 120, solid: true, label: '12' },

  // Xưởng cơ khí & Robot
  { id: 'p_rob_1', kind: 'mining_rig', x: 1905, y: 3835, w: 130, h: 110, solid: true, label: 'Robot A' },
  { id: 'p_rob_2', kind: 'mining_rig', x: 2265, y: 3835, w: 130, h: 110, solid: true, label: 'Robot B' },
  { id: 'p_rob_3', kind: 'armory_desk', x: 1915, y: 4070, w: 120, h: 66, solid: true },
  { id: 'p_rob_4', kind: 'cargo_crate', x: 2275, y: 4070, w: 110, h: 76, solid: true },

  // Thư viện & Hộp đen
  { id: 'p_arc_h1', kind: 'holo_table', x: 2740, y: 3960, w: 180, h: 96, solid: true, label: 'Hộp đen K-8' },
  { id: 'p_arc_c1', kind: 'map_console', x: 2580, y: 3830, w: 110, h: 56, solid: true },
  { id: 'p_arc_c2', kind: 'map_console', x: 2970, y: 3830, w: 110, h: 56, solid: true },
  { id: 'p_arc_l1', kind: 'locker_bank', x: 2585, y: 4125, w: 130, h: 34, solid: true },
  { id: 'p_arc_l2', kind: 'locker_bank', x: 2945, y: 4125, w: 130, h: 34, solid: true },

  // Nhà máy lọc nước & Sinh khí
  { id: 'p_wat_t1', kind: 'o2_tank', x: 3835, y: 3530, w: 92, h: 92, solid: true },
  { id: 'p_wat_t2', kind: 'o2_tank', x: 3835, y: 3710, w: 92, h: 92, solid: true },
  { id: 'p_wat_p1', kind: 'zen_pond', x: 3605, y: 3710, w: 130, h: 90, solid: true, label: 'Bể lọc' },
  { id: 'p_wat_c1', kind: 'pipe_console', x: 3550, y: 3500, w: 130, h: 42, solid: true },

  // Bãi đáp tàu con thoi
  { id: 'p_sht_1', kind: 'supply_beacon', x: 3825, y: 4050, w: 125, h: 125, solid: true, label: 'Con thoi K-8B' },
  { id: 'p_sht_c1', kind: 'cargo_crate', x: 3540, y: 3965, w: 92, h: 62, solid: true },
  { id: 'p_sht_c2', kind: 'cargo_crate', x: 3540, y: 4185, w: 92, h: 62, solid: true },
  { id: 'p_sht_d1', kind: 'armory_desk', x: 3695, y: 3965, w: 110, h: 56, solid: true },

  // Phòng Phân công Nghề
  { id: 'p_car_holo', kind: 'holo_table', x: 2080, y: 4545, w: 140, h: 86, solid: true, label: 'Bảng nghề' },
  { id: 'p_car_m1', kind: 'map_console', x: 1900, y: 4405, w: 125, h: 48, solid: true },
  { id: 'p_car_l1', kind: 'locker_bank', x: 2275, y: 4405, w: 125, h: 48, solid: true },
  { id: 'p_car_d1', kind: 'armory_desk', x: 1900, y: 4680, w: 130, h: 52, solid: true },
  { id: 'p_car_d2', kind: 'armory_desk', x: 2270, y: 4680, w: 130, h: 52, solid: true },
];

// Sleek horizontal Cruiser K-8 room rearrangement (preserves every room's exact interior & doorway side)
const NEW_ROOM_ORIGINS: Record<RoomId, { x: number; y: number; sector?: RoomDef['sector'] }> = {
  // Stern Wing (West, door East -> west_spine)
  aux_engine_1: { x: 320, y: 140, sector: 'stern' },
  asteroid_collector: { x: 320, y: 580, sector: 'stern' },
  main_engine: { x: 160, y: 1020, sector: 'stern' },
  aux_engine_2: { x: 320, y: 2020, sector: 'stern' },
  observatory: { x: 320, y: 2480, sector: 'stern' },

  // North Outer Deck (door South -> north_corridor)
  dorm: { x: 1130, y: 170, sector: 'north' },
  dining: { x: 1780, y: 280, sector: 'north' },
  electrical: { x: 2430, y: 170, sector: 'north' },
  aux_engine_3: { x: 3080, y: 280, sector: 'north' },
  map_room: { x: 3730, y: 280, sector: 'north' },
  armory: { x: 4380, y: 170, sector: 'north' },

  // Mid-North Science & Living Deck (door North -> north_corridor)
  sleep_bay: { x: 1130, y: 940, sector: 'north' },
  medbay: { x: 1780, y: 940, sector: 'north' },
  hydroponics: { x: 2430, y: 940, sector: 'north' },
  zen_oxygen: { x: 3110, y: 940, sector: 'mid' },
  comms: { x: 3730, y: 940, sector: 'mid' },
  shields: { x: 4410, y: 940, sector: 'mid' },

  // Mid-South Hub & Action Deck (lounge 4-door center, others door North -> center_spine)
  gym: { x: 1180, y: 1660, sector: 'mid' },
  restroom: { x: 1890, y: 1660, sector: 'mid' },
  lounge: { x: 2770, y: 1710, sector: 'mid' },
  robotics_bay: { x: 3600, y: 1660, sector: 'mid' },
  turret: { x: 4300, y: 1660, sector: 'mid' },

  // South Outer Deck (door North -> south_corridor / door West -> mid_east_spine)
  career_hall: { x: 1580, y: 2360, sector: 'south' },
  navigation_archive: { x: 2630, y: 2360, sector: 'south' },
  supply_dock: { x: 3550, y: 2360, sector: 'south' },
  ore_refinery: { x: 3550, y: 2780, sector: 'south' },

  // Bow Wing (East, door West -> east_spine)
  bio_lab: { x: 5230, y: 140, sector: 'bow' },
  water_plant: { x: 5230, y: 600, sector: 'bow' },
  helm: { x: 5210, y: 1090, sector: 'bow' },
  cargo_bay: { x: 5230, y: 1990, sector: 'bow' },
  shuttle_bay: { x: 5230, y: 2450, sector: 'bow' },
};

export const ROOM_LAYOUT_DELTAS: Record<RoomId, { dx: number; dy: number }> = (() => {
  const map = {} as Record<RoomId, { dx: number; dy: number }>;
  for (const r of BASE_ROOMS) {
    const target = NEW_ROOM_ORIGINS[r.id];
    map[r.id] = { dx: target.x - r.x, dy: target.y - r.y };
  }
  return map;
})();

const BASE_SPAWN_POINTS: { x: number; y: number }[] = [
  { x: 3030, y: 1540 },
  { x: 2950, y: 1510 },
  { x: 3110, y: 1510 },
  { x: 2950, y: 1570 },
  { x: 3110, y: 1570 },
  { x: 2870, y: 1540 },
  { x: 3190, y: 1540 },
  { x: 3030, y: 1500 },
  { x: 3030, y: 1580 },
  { x: 2870, y: 1505 },
  { x: 3190, y: 1505 },
  { x: 2870, y: 1575 },
  { x: 3190, y: 1575 },
  { x: 2790, y: 1540 },
  { x: 3270, y: 1540 },
  { x: 3030, y: 1545 },
];

export const ROOMS: RoomDef[] = BASE_ROOMS.map((r) => {
  const d = ROOM_LAYOUT_DELTAS[r.id];
  const nextSector = NEW_ROOM_ORIGINS[r.id].sector ?? r.sector;
  return {
    ...r,
    sector: nextSector,
    x: S(r.x + d.dx),
    y: S(r.y + d.dy),
    w: S(r.w),
    h: S(r.h),
    waypointX: S(r.waypointX + d.dx),
    waypointY: S(r.waypointY + d.dy),
  };
});

export const CORRIDORS: CorridorDef[] = BASE_CORRIDORS.map((c) => ({
  ...c,
  x: S(c.x),
  y: S(c.y),
  w: S(c.w),
  h: S(c.h),
}));

export const DOORWAYS: DoorwayDef[] = BASE_DOORWAYS.map((d) => {
  const delta = ROOM_LAYOUT_DELTAS[d.roomId];
  return {
    ...d,
    x: S(d.x + delta.dx),
    y: S(d.y + delta.dy),
    w: S(d.w),
    h: S(d.h),
  };
});

export const PROPS: ShipProp[] = BASE_PROPS.map((p) => {
  const cx = p.x + p.w / 2;
  const cy = p.y + p.h / 2;
  const owner = BASE_ROOMS.find((r) => cx >= r.x && cx <= r.x + r.w && cy >= r.y && cy <= r.y + r.h);
  const delta = owner ? ROOM_LAYOUT_DELTAS[owner.id] : { dx: 0, dy: 0 };
  return {
    ...p,
    x: S(p.x + delta.dx),
    y: S(p.y + delta.dy),
    w: S(p.w),
    h: S(p.h),
  };
});

export const SPAWN_POINTS: { x: number; y: number }[] = BASE_SPAWN_POINTS.map((sp) => ({
  x: S(sp.x),
  y: S(sp.y),
}));

export const ROOM_MAP = new Map<RoomId, RoomDef>(ROOMS.map((r) => [r.id, r]));

export function getRoomById(id: string | null | undefined): RoomDef | undefined {
  if (!id) return undefined;
  return ROOM_MAP.get(id as RoomId);
}
