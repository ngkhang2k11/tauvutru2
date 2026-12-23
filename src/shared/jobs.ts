import type { CrewJobId, ItemType, RoomId } from './types';

export const INITIAL_CREDITS = 60;
export const BASE_MISSION_PAY = 18;
export const BASE_REPAIR_PAY = 22;
export const BASE_BREACH_PAY = 30;
export const DOCTOR_REVIVE_PAY = 55;
export const NON_DOCTOR_REVIVE_PAY = 25;

export interface CrewJobMeta {
  id: CrewJobId;
  homeRoomId: RoomId;
  name: string;
  shortName: string;
  icon: string;
  color: string;
  baseSalary: number;
  description: string;
  bonusLabel: string;
  speedMul: number;
  repairTimeBonusSec: number;
  healBonusHp: number;
  powerDrainMul: number;
  asteroidOreBonus: number;
  visionMul: number;
  zombieDamageBonus: number;
  breachWeldMul: number;
  moraleBoostBonus: number;
  campaignProgressMul: number;
}

/**
 * 26 distinct jobs mapped 1:1 to functional work rooms on Tàu K-8.
 * Common/rest/selection rooms (lounge, restroom, dorm, sleep_bay, career_hall) have 0 jobs.
 * Every single one of the 31 rooms has strictly 0 or 1 dedicated job.
 */
export const CREW_JOB_LIST: CrewJobMeta[] = [
  {
    id: 'doctor',
    homeRoomId: 'medbay',
    name: 'Bác sĩ',
    shortName: 'Bác sĩ',
    icon: '🩺',
    color: '#34d399',
    baseSalary: 55,
    description: 'Chăm sóc thương binh, theo dõi thanh máu toàn đội và chữa trị bệnh nhân tại Phòng Y tế.',
    bonusLabel: 'Lương chữa bệnh +55đ/ca · Hồi 100 HP · Thấy máu cả đội',
    speedMul: 1.0,
    repairTimeBonusSec: 0,
    healBonusHp: 25,
    powerDrainMul: 1.0,
    asteroidOreBonus: 0,
    visionMul: 1.0,
    zombieDamageBonus: 0,
    breachWeldMul: 1.0,
    moraleBoostBonus: 5,
    campaignProgressMul: 1.0,
  },
  {
    id: 'chef',
    homeRoomId: 'dining',
    name: 'Đầu bếp',
    shortName: 'Đầu bếp',
    icon: '🍳',
    color: '#facc15',
    baseSalary: 40,
    description: 'Nghề duy nhất được phép chế biến Lương thực thành Suất ăn chín tại Căng tin và nhận lương.',
    bonusLabel: '-1 Lương thực → +3 Suất ăn · +40đ/mẻ · Nhận 50% doanh thu bán đồ ăn',
    speedMul: 1.0,
    repairTimeBonusSec: 0,
    healBonusHp: 5,
    powerDrainMul: 1.0,
    asteroidOreBonus: 0,
    visionMul: 1.0,
    zombieDamageBonus: 0,
    breachWeldMul: 1.0,
    moraleBoostBonus: 12,
    campaignProgressMul: 1.0,
  },
  {
    id: 'chief_pilot',
    homeRoomId: 'helm',
    name: 'Phi công trưởng',
    shortName: 'Phi công',
    icon: '🧭',
    color: '#38bdf8',
    baseSalary: 45,
    description: 'Chỉ huy buồng lái, né thiên thạch và dẫn đường qua các khu vực thiên hà.',
    bonusLabel: 'Lương chuyến bay +45đ · +30% tiến độ chiến dịch',
    speedMul: 1.05,
    repairTimeBonusSec: 0,
    healBonusHp: 0,
    powerDrainMul: 1.0,
    asteroidOreBonus: 0,
    visionMul: 1.08,
    zombieDamageBonus: 0,
    breachWeldMul: 1.0,
    moraleBoostBonus: 2,
    campaignProgressMul: 1.3,
  },
  {
    id: 'asteroid_breaker',
    homeRoomId: 'turret',
    name: 'Pháo thủ thiên thạch',
    shortName: 'Pháo thủ',
    icon: '☄️',
    color: '#fb923c',
    baseSalary: 38,
    description: 'Trực tháp pháo tiêu diệt thiên thạch và bảo vệ vỏ tàu.',
    bonusLabel: 'Lương bắn hạ +38đ · +1 Quặng thô thưởng',
    speedMul: 0.98,
    repairTimeBonusSec: 0,
    healBonusHp: 0,
    powerDrainMul: 1.0,
    asteroidOreBonus: 1,
    visionMul: 1.0,
    zombieDamageBonus: 1,
    breachWeldMul: 1.0,
    moraleBoostBonus: 0,
    campaignProgressMul: 1.0,
  },
  {
    id: 'electrician',
    homeRoomId: 'electrical',
    name: 'Thợ điện',
    shortName: 'Thợ điện',
    icon: '⚡',
    color: '#fbbf24',
    baseSalary: 42,
    description: 'Bảo trì lưới điện và sửa cầu dao để tàu tránh mất điện.',
    bonusLabel: 'Lương sửa điện +42đ · Giảm 30% hao điện · +5s sửa',
    speedMul: 1.0,
    repairTimeBonusSec: 5,
    healBonusHp: 0,
    powerDrainMul: 0.7,
    asteroidOreBonus: 0,
    visionMul: 1.05,
    zombieDamageBonus: 0,
    breachWeldMul: 1.1,
    moraleBoostBonus: 0,
    campaignProgressMul: 1.0,
  },
  {
    id: 'mechanic',
    homeRoomId: 'main_engine',
    name: 'Kỹ sư động cơ chính',
    shortName: 'Động cơ',
    icon: '🔧',
    color: '#a78bfa',
    baseSalary: 48,
    description: 'Vận hành lò phản ứng chính, hàn vết nứt vỏ tàu và sửa chữa nặng.',
    bonusLabel: 'Lương cơ khí +48đ · Hàn nhanh ×1.5 · +4s sửa',
    speedMul: 1.0,
    repairTimeBonusSec: 4,
    healBonusHp: 0,
    powerDrainMul: 0.9,
    asteroidOreBonus: 0,
    visionMul: 1.0,
    zombieDamageBonus: 0,
    breachWeldMul: 1.5,
    moraleBoostBonus: 0,
    campaignProgressMul: 1.0,
  },
  {
    id: 'turbine_tech_1',
    homeRoomId: 'aux_engine_1',
    name: 'Thợ tuabin phụ 1',
    shortName: 'Tuabin 1',
    icon: '⚙️',
    color: '#94a3b8',
    baseSalary: 32,
    description: 'Giám sát áp suất và bảo dưỡng cụm tuabin phụ số 1.',
    bonusLabel: 'Lương ca trực +32đ · +3s khi sửa xong lỗi',
    speedMul: 1.0,
    repairTimeBonusSec: 3,
    healBonusHp: 0,
    powerDrainMul: 0.95,
    asteroidOreBonus: 0,
    visionMul: 1.0,
    zombieDamageBonus: 0,
    breachWeldMul: 1.2,
    moraleBoostBonus: 0,
    campaignProgressMul: 1.0,
  },
  {
    id: 'turbine_tech_2',
    homeRoomId: 'aux_engine_2',
    name: 'Thợ tuabin phụ 2',
    shortName: 'Tuabin 2',
    icon: '🔩',
    color: '#64748b',
    baseSalary: 32,
    description: 'Kiểm tra hệ thống làm mát và van khí của tuabin phụ số 2.',
    bonusLabel: 'Lương ca trực +32đ · +3s khi sửa xong lỗi',
    speedMul: 1.0,
    repairTimeBonusSec: 3,
    healBonusHp: 0,
    powerDrainMul: 0.95,
    asteroidOreBonus: 0,
    visionMul: 1.0,
    zombieDamageBonus: 0,
    breachWeldMul: 1.2,
    moraleBoostBonus: 0,
    campaignProgressMul: 1.0,
  },
  {
    id: 'turbine_tech_3',
    homeRoomId: 'aux_engine_3',
    name: 'Thợ tuabin phụ 3',
    shortName: 'Tuabin 3',
    icon: '🛠️',
    color: '#7dd3fc',
    baseSalary: 32,
    description: 'Cân bằng công suất động cơ phụ số 3 hỗ trợ khoang Bắc.',
    bonusLabel: 'Lương ca trực +32đ · +3s khi sửa xong lỗi',
    speedMul: 1.0,
    repairTimeBonusSec: 3,
    healBonusHp: 0,
    powerDrainMul: 0.95,
    asteroidOreBonus: 0,
    visionMul: 1.0,
    zombieDamageBonus: 0,
    breachWeldMul: 1.2,
    moraleBoostBonus: 0,
    campaignProgressMul: 1.0,
  },
  {
    id: 'shield_operator',
    homeRoomId: 'shields',
    name: 'Vận hành lá chắn',
    shortName: 'Lá chắn',
    icon: '💠',
    color: '#60a5fa',
    baseSalary: 40,
    description: 'Nạp năng lượng và duy trì các lớp lá chắn bảo vệ thân tàu.',
    bonusLabel: 'Lương nạp khiên +40đ · +3s sửa lỗi lá chắn',
    speedMul: 1.0,
    repairTimeBonusSec: 3,
    healBonusHp: 0,
    powerDrainMul: 0.9,
    asteroidOreBonus: 0,
    visionMul: 1.05,
    zombieDamageBonus: 0,
    breachWeldMul: 1.0,
    moraleBoostBonus: 0,
    campaignProgressMul: 1.05,
  },
  {
    id: 'radar_scanner',
    homeRoomId: 'map_room',
    name: 'Chuyên viên bản đồ & radar',
    shortName: 'Radar',
    icon: '📡',
    color: '#22d3ee',
    baseSalary: 38,
    description: 'Quét radar định vị lỗi hỏng, ổ virus và tăng tầm nhìn trong bóng tối.',
    bonusLabel: 'Lương quét radar +38đ · +25% tầm đèn khi mất điện',
    speedMul: 1.02,
    repairTimeBonusSec: 3,
    healBonusHp: 0,
    powerDrainMul: 0.95,
    asteroidOreBonus: 0,
    visionMul: 1.25,
    zombieDamageBonus: 0,
    breachWeldMul: 1.0,
    moraleBoostBonus: 0,
    campaignProgressMul: 1.1,
  },
  {
    id: 'patroller',
    homeRoomId: 'armory',
    name: 'Bảo vệ & tuần tra',
    shortName: 'Tuần tra',
    icon: '🛡️',
    color: '#f43f5e',
    baseSalary: 42,
    description: 'Tuần tra hành lang, quản lý kho vũ khí và tiêu diệt zombie bảo vệ đồng đội.',
    bonusLabel: 'Lương bảo vệ +42đ · +12% tốc độ · +1 sát thương',
    speedMul: 1.12,
    repairTimeBonusSec: 0,
    healBonusHp: 0,
    powerDrainMul: 1.0,
    asteroidOreBonus: 0,
    visionMul: 1.05,
    zombieDamageBonus: 1,
    breachWeldMul: 1.0,
    moraleBoostBonus: 0,
    campaignProgressMul: 1.0,
  },
  {
    id: 'biologist',
    homeRoomId: 'bio_lab',
    name: 'Nhà sinh học kháng virus',
    shortName: 'Sinh học',
    icon: '🧪',
    color: '#a3e635',
    baseSalary: 46,
    description: 'Điều chế thuốc kháng virus, kích hoạt sương khử khuẩn tại phòng thí nghiệm.',
    bonusLabel: 'Lương nghiên cứu +46đ · +1 sát thương virus',
    speedMul: 1.0,
    repairTimeBonusSec: 0,
    healBonusHp: 10,
    powerDrainMul: 1.0,
    asteroidOreBonus: 0,
    visionMul: 1.0,
    zombieDamageBonus: 1,
    breachWeldMul: 1.0,
    moraleBoostBonus: 0,
    campaignProgressMul: 1.0,
  },
  {
    id: 'quartermaster',
    homeRoomId: 'cargo_bay',
    name: 'Thủ kho vận tải',
    shortName: 'Thủ kho',
    icon: '📦',
    color: '#f59e0b',
    baseSalary: 34,
    description: 'Sắp xếp kiện hàng, phân phối vật tư sửa chữa và thực phẩm dự trữ.',
    bonusLabel: 'Lương kiểm kho +34đ · +5% tốc độ di chuyển',
    speedMul: 1.05,
    repairTimeBonusSec: 2,
    healBonusHp: 0,
    powerDrainMul: 1.0,
    asteroidOreBonus: 0,
    visionMul: 1.0,
    zombieDamageBonus: 0,
    breachWeldMul: 1.0,
    moraleBoostBonus: 2,
    campaignProgressMul: 1.0,
  },
  {
    id: 'botanist',
    homeRoomId: 'hydroponics',
    name: 'Kỹ sư thủy canh',
    shortName: 'Thủy canh',
    icon: '🌱',
    color: '#4ade80',
    baseSalary: 36,
    description: 'Chăm sóc vườn cây thủy canh tạo lương thực sạch và bổ sung ô xi.',
    bonusLabel: 'Lương thu hoạch +36đ · +6 Tinh thần',
    speedMul: 1.0,
    repairTimeBonusSec: 0,
    healBonusHp: 5,
    powerDrainMul: 1.0,
    asteroidOreBonus: 0,
    visionMul: 1.0,
    zombieDamageBonus: 0,
    breachWeldMul: 1.0,
    moraleBoostBonus: 6,
    campaignProgressMul: 1.0,
  },
  {
    id: 'zen_keeper',
    homeRoomId: 'zen_oxygen',
    name: 'Chuyên viên dưỡng khí & Zen',
    shortName: 'Dưỡng khí',
    icon: '🍃',
    color: '#2dd4bf',
    baseSalary: 34,
    description: 'Chăm sóc vườn Zen điều hòa ô xi và giúp phi hành đoàn giải tỏa căng thẳng.',
    bonusLabel: 'Lương bảo dưỡng +34đ · +10 Tinh thần',
    speedMul: 1.0,
    repairTimeBonusSec: 0,
    healBonusHp: 8,
    powerDrainMul: 1.0,
    asteroidOreBonus: 0,
    visionMul: 1.0,
    zombieDamageBonus: 0,
    breachWeldMul: 1.0,
    moraleBoostBonus: 10,
    campaignProgressMul: 1.0,
  },
  {
    id: 'fitness_coach',
    homeRoomId: 'gym',
    name: 'Huấn luyện viên thể lực',
    shortName: 'HLV Gym',
    icon: '💪',
    color: '#c084fc',
    baseSalary: 32,
    description: 'Hướng dẫn rèn luyện thể chất, giúp phi hành đoàn dẻo dai và chạy nhanh hơn.',
    bonusLabel: 'Lương huấn luyện +32đ · +8% tốc độ · +6 Tinh thần',
    speedMul: 1.08,
    repairTimeBonusSec: 0,
    healBonusHp: 5,
    powerDrainMul: 1.0,
    asteroidOreBonus: 0,
    visionMul: 1.0,
    zombieDamageBonus: 0,
    breachWeldMul: 1.0,
    moraleBoostBonus: 6,
    campaignProgressMul: 1.0,
  },
  {
    id: 'comms_officer',
    homeRoomId: 'comms',
    name: 'Nhân viên liên lạc',
    shortName: 'Liên lạc',
    icon: '📻',
    color: '#06b6d4',
    baseSalary: 38,
    description: 'Giải mã tín hiệu SOS, ổn định liên lạc khi gặp bão từ vũ trụ.',
    bonusLabel: 'Lương giải mã +38đ · +10% tiến độ chiến dịch',
    speedMul: 1.0,
    repairTimeBonusSec: 2,
    healBonusHp: 0,
    powerDrainMul: 1.0,
    asteroidOreBonus: 0,
    visionMul: 1.12,
    zombieDamageBonus: 0,
    breachWeldMul: 1.0,
    moraleBoostBonus: 2,
    campaignProgressMul: 1.1,
  },
  {
    id: 'miner',
    homeRoomId: 'asteroid_collector',
    name: 'Thợ khai khoáng',
    shortName: 'Khai khoáng',
    icon: '⛏️',
    color: '#f97316',
    baseSalary: 40,
    description: 'Điều khiển máy khoan hút quặng thiên thạch thô ngoài không gian.',
    bonusLabel: 'Lương khai thác +40đ · +1 Quặng thô thưởng',
    speedMul: 0.99,
    repairTimeBonusSec: 0,
    healBonusHp: 0,
    powerDrainMul: 1.0,
    asteroidOreBonus: 1,
    visionMul: 1.0,
    zombieDamageBonus: 0,
    breachWeldMul: 1.1,
    moraleBoostBonus: 0,
    campaignProgressMul: 1.0,
  },
  {
    id: 'logistics_officer',
    homeRoomId: 'supply_dock',
    name: 'Điều phối tiếp tế',
    shortName: 'Tiếp tế',
    icon: '🚢',
    color: '#38bdf8',
    baseSalary: 36,
    description: 'Tiếp nhận kiện hàng, lương thực và vật tư y tế từ tàu tiếp tế.',
    bonusLabel: 'Lương giao nhận +36đ · +5% tốc độ di chuyển',
    speedMul: 1.05,
    repairTimeBonusSec: 0,
    healBonusHp: 0,
    powerDrainMul: 1.0,
    asteroidOreBonus: 0,
    visionMul: 1.0,
    zombieDamageBonus: 0,
    breachWeldMul: 1.0,
    moraleBoostBonus: 3,
    campaignProgressMul: 1.0,
  },
  {
    id: 'refinery_worker',
    homeRoomId: 'ore_refinery',
    name: 'Thợ luyện quặng',
    shortName: 'Luyện quặng',
    icon: '🔥',
    color: '#f59e0b',
    baseSalary: 44,
    description: 'Tinh luyện thiên thạch thô thành tinh thể, dầu động cơ và đạn dược.',
    bonusLabel: 'Lương tinh luyện +44đ · +1 Quặng phụ khi thu gom',
    speedMul: 1.0,
    repairTimeBonusSec: 2,
    healBonusHp: 0,
    powerDrainMul: 0.95,
    asteroidOreBonus: 1,
    visionMul: 1.0,
    zombieDamageBonus: 0,
    breachWeldMul: 1.15,
    moraleBoostBonus: 0,
    campaignProgressMul: 1.0,
  },
  {
    id: 'astronomer',
    homeRoomId: 'observatory',
    name: 'Nhà thiên văn học',
    shortName: 'Thiên văn',
    icon: '🔭',
    color: '#818cf8',
    baseSalary: 38,
    description: 'Quan sát quỹ đạo thiên thạch, chọn lộ trình tối ưu cho tàu.',
    bonusLabel: 'Lương quan sát +38đ · +20% tầm nhìn · +15% tiến độ',
    speedMul: 1.0,
    repairTimeBonusSec: 0,
    healBonusHp: 0,
    powerDrainMul: 1.0,
    asteroidOreBonus: 0,
    visionMul: 1.2,
    zombieDamageBonus: 0,
    breachWeldMul: 1.0,
    moraleBoostBonus: 4,
    campaignProgressMul: 1.15,
  },
  {
    id: 'robotics_engineer',
    homeRoomId: 'robotics_bay',
    name: 'Kỹ sư Robot',
    shortName: 'Robot',
    icon: '🤖',
    color: '#eab308',
    baseSalary: 46,
    description: 'Chế tạo và nâng cấp Drone sửa chữa, thu gom và trinh sát.',
    bonusLabel: 'Lương chế tạo +46đ · +4s khi sửa thiết bị',
    speedMul: 1.0,
    repairTimeBonusSec: 4,
    healBonusHp: 0,
    powerDrainMul: 0.92,
    asteroidOreBonus: 0,
    visionMul: 1.05,
    zombieDamageBonus: 0,
    breachWeldMul: 1.25,
    moraleBoostBonus: 0,
    campaignProgressMul: 1.0,
  },
  {
    id: 'archivist',
    homeRoomId: 'navigation_archive',
    name: 'Thủ thư hộp đen',
    shortName: 'Hộp đen',
    icon: '📚',
    color: '#7dd3fc',
    baseSalary: 34,
    description: 'Giải mã hồ sơ chuyến bay và nhật ký hộp đen để phát hiện mối nguy.',
    bonusLabel: 'Lương lưu trữ +34đ · +3s khi sửa xong lỗi',
    speedMul: 1.0,
    repairTimeBonusSec: 3,
    healBonusHp: 0,
    powerDrainMul: 1.0,
    asteroidOreBonus: 0,
    visionMul: 1.1,
    zombieDamageBonus: 0,
    breachWeldMul: 1.0,
    moraleBoostBonus: 5,
    campaignProgressMul: 1.05,
  },
  {
    id: 'water_engineer',
    homeRoomId: 'water_plant',
    name: 'Kỹ sư lọc nước',
    shortName: 'Lọc nước',
    icon: '💧',
    color: '#06b6d4',
    baseSalary: 36,
    description: 'Vận hành hệ thống tuần hoàn nước sạch và sinh khí ô xi dự phòng.',
    bonusLabel: 'Lương lọc nước +36đ · +5 Tinh thần',
    speedMul: 1.0,
    repairTimeBonusSec: 2,
    healBonusHp: 5,
    powerDrainMul: 1.0,
    asteroidOreBonus: 0,
    visionMul: 1.0,
    zombieDamageBonus: 0,
    breachWeldMul: 1.1,
    moraleBoostBonus: 5,
    campaignProgressMul: 1.0,
  },
  {
    id: 'shuttle_pilot',
    homeRoomId: 'shuttle_bay',
    name: 'Phi công tàu con thoi',
    shortName: 'Con thoi',
    icon: '🚀',
    color: '#fb7185',
    baseSalary: 44,
    description: 'Lái tàu con thoi trinh sát, tiếp cận tàu hoang SOS và đáp hành tinh.',
    bonusLabel: 'Lương trinh sát +44đ · +1 Quặng · +10% tốc độ',
    speedMul: 1.1,
    repairTimeBonusSec: 0,
    healBonusHp: 0,
    powerDrainMul: 1.0,
    asteroidOreBonus: 1,
    visionMul: 1.08,
    zombieDamageBonus: 0,
    breachWeldMul: 1.0,
    moraleBoostBonus: 0,
    campaignProgressMul: 1.15,
  },
];

export const CREW_JOB_MAP: Record<CrewJobId, CrewJobMeta> = CREW_JOB_LIST.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<CrewJobId, CrewJobMeta>
);

export const ROOM_JOB_MAP: Partial<Record<RoomId, CrewJobMeta>> = CREW_JOB_LIST.reduce(
  (acc, item) => {
    acc[item.homeRoomId] = item;
    return acc;
  },
  {} as Partial<Record<RoomId, CrewJobMeta>>
);

export const VALID_JOB_IDS = new Set<CrewJobId>(CREW_JOB_LIST.map((j) => j.id));

export function isValidJobId(value: unknown): value is CrewJobId {
  return typeof value === 'string' && VALID_JOB_IDS.has(value as CrewJobId);
}

export function getJobMeta(job?: CrewJobId): CrewJobMeta | undefined {
  return job ? CREW_JOB_MAP[job] : undefined;
}

export function getJobByRoomId(roomId?: RoomId | null): CrewJobMeta | undefined {
  return roomId ? ROOM_JOB_MAP[roomId] : undefined;
}

export function computeWorkSalary(
  job: CrewJobId | undefined,
  roomId: RoomId | null | undefined,
  basePay = BASE_MISSION_PAY
): number {
  const meta = getJobMeta(job);
  if (!meta) return Math.round(basePay * 0.75);
  if (roomId && meta.homeRoomId === roomId) {
    return meta.baseSalary;
  }
  return Math.max(basePay, Math.round(meta.baseSalary * 0.55));
}

/**
 * Priority order used when assigning jobs to AI crew bots so even smaller
 * crews always cover core medical, repair, cooking, resource, and defense roles.
 */
export const BOT_PRIORITY_JOBS: CrewJobId[] = [
  'doctor',
  'electrician',
  'mechanic',
  'chef',
  'miner',
  'refinery_worker',
  'logistics_officer',
  'shield_operator',
  'biologist',
  'botanist',
  'patroller',
  'radar_scanner',
  'comms_officer',
  'water_engineer',
  'robotics_engineer',
  'turbine_tech_1',
  'chief_pilot',
  'asteroid_breaker',
  'zen_keeper',
  'quartermaster',
  'turbine_tech_2',
  'turbine_tech_3',
  'astronomer',
  'fitness_coach',
  'archivist',
  'shuttle_pilot',
];

/** Picks the least-assigned job in BOT_PRIORITY_JOBS order across living crew players. */
export function pickBalancedBotJob(
  existingPlayers: Iterable<{ job?: CrewJobId; isDead?: boolean }>
): CrewJobId {
  const counts = new Map<CrewJobId, number>();
  for (const job of BOT_PRIORITY_JOBS) counts.set(job, 0);
  for (const p of existingPlayers) {
    if (p.isDead || !p.job) continue;
    counts.set(p.job, (counts.get(p.job) ?? 0) + 1);
  }
  let bestJob: CrewJobId = BOT_PRIORITY_JOBS[0];
  let bestCount = Infinity;
  for (const job of BOT_PRIORITY_JOBS) {
    const c = counts.get(job) ?? 0;
    if (c < bestCount) {
      bestCount = c;
      bestJob = job;
    }
  }
  return bestJob;
}

export interface ShipJobBalanceContext {
  activeFaultCount: number;
  breachCount: number;
  powerLevel: number;
  powerOutage: boolean;
  oxygenLevel: number;
  injuredCount: number;
  downedCount: number;
  cookedMeals: number;
  rations: number;
  rawOre: number;
  engineOil: number;
  zombieCount: number;
  boardingActive?: boolean;
}

export interface BotJobReassignment {
  botId: string;
  oldJob: CrewJobId | undefined;
  newJob: CrewJobId;
  reason: string;
}

/**
 * Dynamically rebalances AI bot jobs based on live ship emergencies and shortages.
 * Never touches human players, dead/downed bots, bots carrying teammates/prisoners,
 * or boarders actively fighting on an enemy ship. Only pulls donors from surplus/low-urgency roles
 * so no critical role is ever starved to zero.
 */
export function computeDynamicBotJobReassignments(
  players: Iterable<{
    id: string;
    isBot?: boolean;
    isDead?: boolean;
    isDowned?: boolean;
    job?: CrewJobId;
    shipId?: 'k8' | 'enemy';
    carryingEnemyId?: string | null;
    squadRole?: string;
  }>,
  ctx: ShipJobBalanceContext,
  lastSwitchAt: Map<string, number>,
  now: number,
  options: { cooldownMs?: number; maxChangesPerTick?: number } = {}
): BotJobReassignment[] {
  const cooldownMs = options.cooldownMs ?? 18_000;
  const maxChanges = options.maxChangesPerTick ?? 2;
  const all = Array.from(players);

  // Desired minimum counts for vital jobs based on current ship condition
  const desiredMin = new Map<CrewJobId, { min: number; reason: string; priority: number }>();

  const elecNeed =
    (ctx.powerOutage && ctx.activeFaultCount >= 3) || ctx.activeFaultCount >= 6
      ? 3
      : ctx.powerOutage || ctx.powerLevel < 45 || ctx.activeFaultCount >= 3
      ? 2
      : 1;
  desiredMin.set('electrician', {
    min: elecNeed,
    reason: ctx.powerOutage
      ? 'mất điện'
      : ctx.activeFaultCount >= 3
      ? `nhiều lỗi (${ctx.activeFaultCount})`
      : 'duy trì điện',
    priority: ctx.powerOutage ? 100 : ctx.activeFaultCount >= 3 ? 92 : 70,
  });

  const mechNeed =
    ctx.breachCount >= 3 || ctx.activeFaultCount >= 6
      ? 3
      : ctx.breachCount >= 1 || ctx.activeFaultCount >= 3
      ? 2
      : 1;
  desiredMin.set('mechanic', {
    min: mechNeed,
    reason:
      ctx.breachCount >= 1
        ? `vết nứt vỏ tàu (${ctx.breachCount})`
        : ctx.activeFaultCount >= 3
        ? `nhiều lỗi (${ctx.activeFaultCount})`
        : 'bảo trì động cơ',
    priority: ctx.breachCount >= 2 ? 98 : ctx.breachCount >= 1 ? 90 : ctx.activeFaultCount >= 3 ? 85 : 68,
  });

  const docNeed = ctx.downedCount >= 2 || ctx.injuredCount >= 3 ? 2 : 1;
  desiredMin.set('doctor', {
    min: docNeed,
    reason: ctx.downedCount >= 1 ? 'đồng đội kiệt sức' : ctx.injuredCount >= 2 ? 'nhiều người bị thương' : 'trực Y tế',
    priority: ctx.downedCount >= 1 ? 96 : ctx.injuredCount >= 3 ? 84 : 72,
  });

  if (ctx.oxygenLevel < 60) {
    desiredMin.set('zen_keeper', {
      min: ctx.oxygenLevel < 35 ? 2 : 1,
      reason: `ô xi thấp (${Math.round(ctx.oxygenLevel)}%)`,
      priority: ctx.oxygenLevel < 35 ? 95 : 80,
    });
  }

  if (ctx.zombieCount >= 1) {
    desiredMin.set('patroller', {
      min: ctx.zombieCount >= 3 ? 2 : 1,
      reason: `${ctx.zombieCount} zombie trên tàu`,
      priority: ctx.zombieCount >= 3 ? 93 : 82,
    });
  }

  if (ctx.cookedMeals < 3 && ctx.rations >= 1) {
    desiredMin.set('chef', { min: 1, reason: 'sắp hết suất ăn', priority: 74 });
  }
  if (ctx.rations < 2 && ctx.cookedMeals < 3) {
    desiredMin.set('botanist', { min: 1, reason: 'thiếu lương thực', priority: 73 });
  }
  if (ctx.engineOil < 2 && ctx.rawOre >= 1) {
    desiredMin.set('refinery_worker', { min: 1, reason: 'sắp hết dầu động cơ', priority: 76 });
  }
  if (ctx.rawOre < 2 && ctx.engineOil < 3) {
    desiredMin.set('miner', { min: 1, reason: 'thiếu quặng thô', priority: 66 });
  }

  // Count current living crew (including humans so AI fills only real gaps!)
  const counts = new Map<CrewJobId, number>();
  for (const p of all) {
    if (p.isDead || !p.job) continue;
    counts.set(p.job, (counts.get(p.job) ?? 0) + 1);
  }

  // Sort shortages highest priority first
  const shortages = Array.from(desiredMin.entries())
    .filter(([job, cfg]) => (counts.get(job) ?? 0) < cfg.min)
    .sort((a, b) => b[1].priority - a[1].priority);

  if (shortages.length === 0) return [];

  // Low-urgency jobs we can safely borrow from first
  const donorOrder: Record<string, number> = {
    archivist: 1,
    fitness_coach: 2,
    astronomer: 3,
    shuttle_pilot: 4,
    quartermaster: 5,
    turbine_tech_3: 6,
    turbine_tech_2: 7,
    turbine_tech_1: 8,
    radar_scanner: 9,
    comms_officer: 10,
    logistics_officer: 11,
    asteroid_breaker: 12,
    shield_operator: 13,
    water_engineer: 14,
    robotics_engineer: 15,
    biologist: 16,
    miner: 17,
    refinery_worker: 18,
    botanist: 19,
    chef: 20,
    zen_keeper: 21,
    patroller: 22,
    mechanic: 24,
    electrician: 25,
    doctor: 26,
  };

  const results: BotJobReassignment[] = [];
  const usedIds = new Set<string>();

  for (const [needJob, cfg] of shortages) {
    if (results.length >= maxChanges) break;
    const deficit = cfg.min - (counts.get(needJob) ?? 0);
    for (let k = 0; k < deficit && results.length < maxChanges; k++) {
      // Find a healthy, idle-to-switch bot whose current job is strictly ABOVE its desired minimum
      const donor = all
        .filter((b) => {
          if (!b.isBot || b.isDead || b.isDowned) return false;
          if (usedIds.has(b.id)) return false;
          if (b.carryingEnemyId) return false;
          if (ctx.boardingActive && (b.shipId ?? 'k8') === 'enemy') return false;
          if (b.job === needJob) return false;
          if (now - (lastSwitchAt.get(b.id) ?? 0) < cooldownMs) return false;
          const curMin = b.job ? (desiredMin.get(b.job)?.min ?? 0) : 0;
          const curCount = b.job ? (counts.get(b.job) ?? 0) : 0;
          // Only borrow if current job still stays >= curMin after borrowing!
          return !b.job || curCount > curMin;
        })
        .sort((a, b) => {
          // Prefer unassigned, then caretaker bots when switching to repair/elec, then lowest-urgency donor job
          const aCaretakerBoost =
            (needJob === 'electrician' || needJob === 'mechanic') && a.squadRole === 'caretaker' ? -3 : 0;
          const bCaretakerBoost =
            (needJob === 'electrician' || needJob === 'mechanic') && b.squadRole === 'caretaker' ? -3 : 0;
          const aScore = (a.job ? (donorOrder[a.job] ?? 12) : 0) + aCaretakerBoost;
          const bScore = (b.job ? (donorOrder[b.job] ?? 12) : 0) + bCaretakerBoost;
          return aScore - bScore;
        })[0];

      if (!donor) break;
      const oldJob = donor.job;
      if (oldJob) counts.set(oldJob, Math.max(0, (counts.get(oldJob) ?? 1) - 1));
      counts.set(needJob, (counts.get(needJob) ?? 0) + 1);
      usedIds.add(donor.id);
      lastSwitchAt.set(donor.id, now);
      results.push({ botId: donor.id, oldJob, newJob: needJob, reason: cfg.reason });
    }
  }

  return results;
}

/** Maps a real CrewJobId to the matching BotBrainState specialty bucket. */
export function getBrainSpecialtyForJob(
  job?: CrewJobId
): 'repair' | 'defense' | 'support' | 'medical' {
  switch (job) {
    case 'doctor':
    case 'biologist':
    case 'botanist':
    case 'zen_keeper':
    case 'water_engineer':
      return 'medical';
    case 'electrician':
    case 'mechanic':
    case 'turbine_tech_1':
    case 'turbine_tech_2':
    case 'turbine_tech_3':
    case 'robotics_engineer':
      return 'repair';
    case 'patroller':
    case 'asteroid_breaker':
    case 'shield_operator':
    case 'chief_pilot':
    case 'shuttle_pilot':
      return 'defense';
    default:
      return 'support';
  }
}

export const REPAIR_SPECIALIST_JOBS = new Set<CrewJobId>([
  'electrician',
  'mechanic',
  'turbine_tech_1',
  'turbine_tech_2',
  'turbine_tech_3',
  'robotics_engineer',
  'water_engineer',
]);

export const WELD_SPECIALIST_JOBS = new Set<CrewJobId>([
  'mechanic',
  'electrician',
  'turbine_tech_1',
  'turbine_tech_2',
  'turbine_tech_3',
  'robotics_engineer',
]);

/**
 * Strict repair gating: only technicians (Thợ điện, Kỹ sư động cơ, Thợ tuabin, Kỹ sư Robot, Kỹ sư lọc nước)
 * or the dedicated specialist of that room may repair stations.
 */
export function canJobRepair(
  job: CrewJobId | undefined,
  roomId?: RoomId | null
): { ok: boolean; reason?: string; requiredLabel: string } {
  const roomJob = getJobByRoomId(roomId);
  if (job && (REPAIR_SPECIALIST_JOBS.has(job) || (roomJob && roomJob.id === job))) {
    return { ok: true, requiredLabel: roomJob ? roomJob.shortName : 'Thợ sửa' };
  }
  const requiredLabel = roomJob
    ? `Thợ điện/Cơ khí hoặc ${roomJob.shortName}`
    : 'Thợ điện / Kỹ sư động cơ / Thợ tuabin';
  return {
    ok: false,
    requiredLabel,
    reason: `Không đúng chuyên ngành sửa chữa! Cần ${requiredLabel}. Hãy đổi nghề tại Phòng Phân công Nghề [J].`,
  };
}

/** Strict hull-breach welding gating: only structural/electrical technicians may weld hull breaches. */
export function canJobWeldBreach(
  job: CrewJobId | undefined
): { ok: boolean; reason?: string; requiredLabel: string } {
  if (job && WELD_SPECIALIST_JOBS.has(job)) {
    return { ok: true, requiredLabel: 'Kỹ sư/Thợ điện' };
  }
  return {
    ok: false,
    requiredLabel: 'Kỹ sư động cơ / Thợ điện',
    reason: 'Chỉ Kỹ sư động cơ, Thợ điện, Thợ tuabin hoặc Kỹ sư Robot mới được hàn vết nứt vỏ tàu! Hãy đổi nghề tại [J].',
  };
}

/**
 * Strict mission gating: every work room with a dedicated job requires that exact specialty.
 * Common/personal rooms with 0 jobs (lounge, restroom, dorm, sleep_bay, career_hall) are open to everyone.
 */
export function canJobDoMission(
  job: CrewJobId | undefined,
  roomId?: RoomId | null
): { ok: boolean; requiredJob?: CrewJobMeta; reason?: string } {
  const requiredJob = getJobByRoomId(roomId);
  if (!requiredJob) return { ok: true };
  if (job === requiredJob.id) return { ok: true, requiredJob };
  return {
    ok: false,
    requiredJob,
    reason: `Chuyên ngành không phù hợp! Chỉ ${requiredJob.icon} ${requiredJob.name} mới làm được việc này. Hãy đổi nghề tại Phòng Phân công Nghề [J].`,
  };
}

/** Strict treatment gating: only Bác sĩ may treat downed patients at Phòng Y tế. */
export function canJobTreatDowned(
  job: CrewJobId | undefined
): { ok: boolean; reason?: string } {
  if (job === 'doctor') return { ok: true };
  return {
    ok: false,
    reason: 'Chỉ 🩺 Bác sĩ mới có chuyên môn chữa trị bệnh nhân kiệt sức! Hãy đổi nghề tại Phòng Phân công Nghề [J].',
  };
}

export function getJobSpeedMul(job?: CrewJobId): number {
  return job ? (CREW_JOB_MAP[job]?.speedMul ?? 1) : 1;
}

export function getJobVisionMul(job?: CrewJobId): number {
  return job ? (CREW_JOB_MAP[job]?.visionMul ?? 1) : 1;
}

export function getJobRepairBonusSec(job?: CrewJobId): number {
  return job ? (CREW_JOB_MAP[job]?.repairTimeBonusSec ?? 0) : 0;
}

export function getJobPowerDrainMul(job?: CrewJobId): number {
  return job ? (CREW_JOB_MAP[job]?.powerDrainMul ?? 1) : 1;
}

export function getJobAsteroidOreBonus(job?: CrewJobId): number {
  return job ? (CREW_JOB_MAP[job]?.asteroidOreBonus ?? 0) : 0;
}

export function getJobZombieDamageBonus(job?: CrewJobId): number {
  return job ? (CREW_JOB_MAP[job]?.zombieDamageBonus ?? 0) : 0;
}

export function getJobMoraleBonus(job?: CrewJobId): number {
  return job ? (CREW_JOB_MAP[job]?.moraleBoostBonus ?? 0) : 0;
}

export function getJobCampaignMul(job?: CrewJobId): number {
  return job ? (CREW_JOB_MAP[job]?.campaignProgressMul ?? 1) : 1;
}

// --- Space Canteen Menu (bought with salary credits at Dining Hall) ---
export interface CanteenItem {
  id: string;
  name: string;
  icon: string;
  price: number;
  description: string;
  hunger: number;
  hp: number;
  stamina: number;
  morale: number;
  antivirusCharges?: number;
  /** Number of Chef-cooked meals required from ship stock */
  mealCost?: number;
  /** Number of medkits required from ship stock (for medical tonic) */
  medkitCost?: number;
  /** If set, purchasing adds this item to the player's inventory instead of consuming immediately */
  grantInventoryItem?: ItemType;
}

export const CANTEEN_MENU: CanteenItem[] = [
  {
    id: 'energy_bar',
    name: 'Thanh năng lượng',
    icon: '🍫',
    price: 15,
    description: 'Ăn nhanh chống đói giữa ca làm việc.',
    hunger: 22,
    hp: 4,
    stamina: 18,
    morale: 4,
    mealCost: 1,
  },
  {
    id: 'space_coffee',
    name: 'Cà phê ca đêm',
    icon: '☕',
    price: 18,
    description: 'Tỉnh táo tức thì, hồi thể lực và tinh thần.',
    hunger: 8,
    hp: 0,
    stamina: 38,
    morale: 10,
    mealCost: 1,
  },
  {
    id: 'zen_tea',
    name: 'Trà thảo mộc Zen',
    icon: '🍵',
    price: 22,
    description: 'Làm dịu thần kinh, hồi tinh thần và chút máu.',
    hunger: 10,
    hp: 10,
    stamina: 20,
    morale: 22,
    mealCost: 1,
  },
  {
    id: 'space_bento',
    name: 'Cơm hộp phi hành gia',
    icon: '🍱',
    price: 28,
    description: 'Bữa ăn đầy đủ dinh dưỡng giúp no lâu và khỏe lại.',
    hunger: 45,
    hp: 16,
    stamina: 22,
    morale: 10,
    mealCost: 1,
  },
  {
    id: 'zero_g_pho',
    name: 'Phở không trọng lực',
    icon: '🍜',
    price: 38,
    description: 'Món nóng đặc sản tàu K-8, hồi phục rất tốt.',
    hunger: 58,
    hp: 25,
    stamina: 30,
    morale: 20,
    mealCost: 1,
  },
  {
    id: 'captain_feast',
    name: 'Suất ăn VIP Hạm trưởng',
    icon: '🥩',
    price: 55,
    description: 'Hồi gần đầy độ no, thể lực, tinh thần và nhiều máu.',
    hunger: 80,
    hp: 40,
    stamina: 50,
    morale: 30,
    mealCost: 2,
  },
  {
    id: 'smoothie_boost',
    name: 'Sinh tố Vitamin O₂',
    icon: '🥤',
    price: 30,
    description: 'Tăng sức đề kháng, hồi 28 máu và 25 thể lực.',
    hunger: 18,
    hp: 28,
    stamina: 25,
    morale: 12,
    mealCost: 1,
  },
  {
    id: 'med_tonic',
    name: 'Thuốc bổ kháng virus',
    icon: '💉',
    price: 45,
    description: 'Cần 1 Bộ y tế. Bổ sung +1 bình xịt kháng virus và hồi 20 máu.',
    hunger: 0,
    hp: 20,
    stamina: 15,
    morale: 6,
    antivirusCharges: 1,
    medkitCost: 1,
  },
  {
    id: 'portable_ration_pack',
    name: 'Gói lương khô mang theo',
    icon: '🎒',
    price: 20,
    description: 'Cất vào kho đồ [I], không ăn ngay. Đem theo và bấm Dùng/Ăn bất cứ lúc nào khi đói!',
    hunger: 45,
    hp: 0,
    stamina: 25,
    morale: 6,
    mealCost: 1,
    grantInventoryItem: 'ration_pack',
  },
];

export const CANTEEN_ITEM_MAP = new Map<string, CanteenItem>(
  CANTEEN_MENU.map((item) => [item.id, item])
);

export function getCanteenItemById(id: string): CanteenItem | undefined {
  return CANTEEN_ITEM_MAP.get(id);
}

export function canBuyCanteenItem(
  credits: number,
  itemId: string,
  stock?: { cookedMeals?: number; medkits?: number }
): { ok: boolean; item?: CanteenItem; reason?: string; missingStock?: 'cookedMeals' | 'medkits' } {
  const item = getCanteenItemById(itemId);
  if (!item) return { ok: false, reason: 'Món ăn không tồn tại.' };
  if (stock) {
    const needMeals = item.mealCost ?? 0;
    if (needMeals > 0) {
      const availMeals = stock.cookedMeals ?? 0;
      if (availMeals < needMeals) {
        return {
          ok: false,
          item,
          missingStock: 'cookedMeals',
          reason: `Căng tin hết suất ăn (cần ${needMeals} suất, hiện có ${availMeals})! Hãy chờ 🍳 Đầu bếp nấu thêm từ Lương thực.`,
        };
      }
    }
    const needMed = item.medkitCost ?? 0;
    if (needMed > 0) {
      const availMed = stock.medkits ?? 0;
      if (availMed < needMed) {
        return {
          ok: false,
          item,
          missingStock: 'medkits',
          reason: `Hết Bộ y tế (cần ${needMed}, hiện có ${availMed})! Cần 🚢 Tiếp tế hoặc 📦 Thủ kho cung cấp thêm.`,
        };
      }
    }
  }
  if (credits < item.price) {
    return {
      ok: false,
      item,
      reason: `Không đủ tiền lương (cần ${item.price}đ, hiện có ${credits}đ). Hãy làm việc để nhận lương!`,
    };
  }
  return { ok: true, item };
}

export const MIN_TRANSFER_AMOUNT = 5;
export const MAX_TRANSFER_AMOUNT = 500;
export const AI_TRANSFER_NEEDY_CREDITS = 22;
export const AI_TRANSFER_HUNGRY_CREDITS = 35;
export const AI_TRANSFER_SENDER_MIN_CREDITS = 85;
export const AI_TRANSFER_AMOUNT = 30;
export const AI_TRANSFER_COOLDOWN_MS = 22_000;

export interface AiCreditTransfer {
  fromId: string;
  toId: string;
  amount: number;
  reason: 'hungry_human' | 'broke_human' | 'hungry_ai' | 'broke_ai';
}

/**
 * Picks up to `maxTransfers` mutual-aid credit transfers from wealthier living AI bots
 * to broke or hungry crewmates (prioritizing humans so players never starve without money).
 */
export function computeAiCreditTransfers(
  players: Iterable<{
    id: string;
    isBot?: boolean;
    isDead?: boolean;
    credits?: number;
    vitals?: { hunger?: number };
  }>,
  lastTransferAt: Map<string, number>,
  now: number,
  maxTransfers = 2
): AiCreditTransfer[] {
  const list = Array.from(players).filter((p) => !p.isDead);
  const donors = list
    .filter((p) => {
      if (!p.isBot) return false;
      const credits = p.credits ?? INITIAL_CREDITS;
      if (credits < 55) return false;
      const lastAt = lastTransferAt.get(p.id) ?? 0;
      return now - lastAt >= AI_TRANSFER_COOLDOWN_MS;
    })
    .sort((a, b) => (b.credits ?? INITIAL_CREDITS) - (a.credits ?? INITIAL_CREDITS));

  if (donors.length === 0) return [];

  const recipients = list
    .map((p) => {
      const credits = p.credits ?? INITIAL_CREDITS;
      const hunger = p.vitals?.hunger ?? 100;
      const isHungry = hunger < 60;
      const needsHelp =
        credits < AI_TRANSFER_NEEDY_CREDITS || (isHungry && credits < AI_TRANSFER_HUNGRY_CREDITS);
      if (!needsHelp) return null;
      const priority =
        !p.isBot && isHungry
          ? 0
          : !p.isBot
          ? 1
          : isHungry
          ? 2
          : 3;
      const reason: AiCreditTransfer['reason'] =
        !p.isBot && isHungry
          ? 'hungry_human'
          : !p.isBot
          ? 'broke_human'
          : isHungry
          ? 'hungry_ai'
          : 'broke_ai';
      return { p, credits, hunger, priority, reason };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .sort((a, b) => a.priority - b.priority || a.credits - b.credits || a.hunger - b.hunger);

  const transfers: AiCreditTransfer[] = [];
  const usedDonors = new Set<string>();
  const usedRecipients = new Set<string>();

  for (const rec of recipients) {
    if (transfers.length >= maxTransfers) break;
    if (usedRecipients.has(rec.p.id)) continue;
    const minNeeded = rec.priority <= 1 ? 55 : AI_TRANSFER_SENDER_MIN_CREDITS;
    const donor = donors.find(
      (d) => d.id !== rec.p.id && !usedDonors.has(d.id) && (d.credits ?? INITIAL_CREDITS) >= minNeeded
    );
    if (!donor) continue;
    const donorCredits = donor.credits ?? INITIAL_CREDITS;
    const amount = donorCredits >= AI_TRANSFER_SENDER_MIN_CREDITS ? AI_TRANSFER_AMOUNT : 20;
    if (donorCredits - amount < 25) continue;
    usedDonors.add(donor.id);
    usedRecipients.add(rec.p.id);
    transfers.push({
      fromId: donor.id,
      toId: rec.p.id,
      amount,
      reason: rec.reason,
    });
  }

  return transfers;
}

