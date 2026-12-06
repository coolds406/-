// 게임 로직에서 쓰는 공통 타입. 렌더링(Three.js)과 분리되어 있어
// 나중에 3D 엔진을 바꾸거나 서버로 옮겨도 이 부분은 그대로 쓸 수 있다.

export type ClassId = 'warrior' | 'rogue' | 'archer' | 'mage';

export interface Vec { x: number; z: number }

export type SkillKind =
  | 'melee'      // 전방 부채꼴 근접 공격
  | 'projectile' // 투사체
  | 'nova'       // 자신 주변 원형 범위
  | 'blast'      // 대상 위치 원형 범위
  | 'dash'       // 돌진(경로상 적 피해)
  | 'leap'       // 대상 뒤로 순간이동 후 일격
  | 'heal'       // 회복
  | 'buff'       // 강화 (방어/은신)
  | 'drain'      // 주변 피해 + 흡혈
  | 'whirl'      // 회전하며 이동, 일정 간격으로 주변 피해
  | 'rain'       // 지정 지점에 여러 번 떨어지는 공격
  | 'chain'      // 적 사이를 튀는 번개
  | 'volley'     // 주변 여러 적에게 각각 투사체
  | 'meteor'     // 잠시 뒤 떨어지는 큰 폭발
  | 'field';     // 한동안 남아 주기적으로 피해(·회복)를 주는 장판

export type PassiveStat = 'hpPct' | 'mpPct' | 'atkPct' | 'defPct' | 'crit' | 'critDmg' | 'speedPct' | 'leech' | 'dodge' | 'mpRegenPct'
  | 'mf' | 'gf' | 'hpRegen' | 'cdr';

export interface SkillDef {
  id: string;
  name: string;
  icon: string;      // 버튼에 그릴 짧은 글자
  kind: SkillKind;
  cd: number;        // 재사용 대기시간(초)
  mp: number;        // 마나 소모
  range: number;     // 사거리
  radius?: number;   // 범위 반경
  arc?: number;      // 근접 부채꼴 각도(라디안)
  power: number;     // 공격력 배율 (회복은 최대 체력 비율)
  count?: number;    // 투사체 개수 / 타격 횟수
  spread?: number;   // 투사체 퍼짐 각도
  pierce?: boolean;
  duration?: number; // 버프 지속시간
  color: number;
  desc: string;
  role: 'attack' | 'aoe' | 'mobility' | 'survival' | 'buff'; // 자동전투 AI가 사용 시점을 정할 때 사용
  type?: 'active' | 'passive';
  req?: number;      // 배우는 레벨
  buff?: 'guard' | 'stealth' | 'rage' | 'barrier' | 'haste';
  slow?: number;     // 맞은 적 둔화(초)
  dot?: number;      // 3초 동안 들어가는 지속 피해 (공격력 배율)
  hits?: number;     // whirl/rain 타격 횟수
  delay?: number;    // meteor 낙하 시간
  passive?: Partial<Record<PassiveStat, number>>; // 패시브: 1단계당 증가량
  // 전직 스킬용
  selfHeal?: number;  // 쓰면 최대 체력의 이 비율만큼 회복
  hpCost?: number;    // 쓸 때 최대 체력의 이 비율을 바친다
  guardT?: number;    // 쓰고 나서 이 시간 동안 받는 피해 감소
  execute?: number;   // 체력 35% 아래 적에게 (1 + execute)배 피해
  sureCrit?: boolean; // 반드시 치명타
  holy?: boolean;     // 빛 계열 연출
  bolt?: boolean;     // 벼락 연출 (rain)
  shockFx?: boolean;  // 땅 부수기 연출 (nova)
  field?: { every: number; style: FieldStyle; heal?: number };
}
export type FieldStyle = 'fire' | 'poison' | 'holy' | 'frost' | 'dark' | 'trap';

// 전직 갈래
export interface BranchDef {
  id: string; name: string; role: string; desc: string; perk: string; color: number;
  bonus: Partial<Record<PassiveStat, number>>; // 전직하면 바로 붙는 능력치
  skills: SkillDef[]; passives: SkillDef[];
}

export interface Growth { hp: number; mp: number; atk: number; def: number }

export interface ClassDef {
  id: ClassId;
  name: string;
  title: string;
  color: number;
  hp: number; mp: number; atk: number; def: number;
  speed: number; crit: number; critDmg: number;
  growth: Growth;
  ranged: boolean;
  attack: SkillDef;
  skills: SkillDef[];     // 액티브 (배우는 레벨 순)
  passives: SkillDef[];
  desc: string;
  branches: BranchDef[];
}

export type Rarity = 'common' | 'magic' | 'rare' | 'legendary' | 'set';
export type Slot = 'weapon' | 'helm' | 'armor' | 'gloves' | 'boots' | 'ring' | 'amulet';
// 가방에 들어가는 물건: 장비(Slot) 또는 룬. 룬은 장착하지 않고 장비의 소켓에 끼운다
export type ItemSlot = Slot | 'rune';

export interface Item {
  id: number;
  name: string;
  slot: ItemSlot;
  rarity: Rarity;
  ilvl: number;
  atk: number; def: number; hp: number; crit: number;
  plus?: number;   // 강화 단계 (+0 ~ +10)
  icon?: string;   // 그림 (public/icons)
  mods?: Partial<Record<PassiveStat, number>>; // 추가 능력치
  set?: string;    // 세트 id
  cls?: ClassId;
  gx?: number; gy?: number; // 가방 칸 위치
  tiers?: Partial<Record<PassiveStat, number>>; // 옵션 등급 (1~5)
  sockets?: number;  // 소켓 수
  runes?: string[];  // 끼운 룬 (순서가 룬어를 정한다)
  rune?: string;     // 룬 아이템이면 룬 id
  qty?: number;      // 겹쳐 쌓인 수 (룬)
}

export interface Listing { item: Item; price: number; mine: boolean; t: number }

export interface Unit {
  id: number;
  pos: Vec;
  facing: number;
  hp: number;
  maxHp: number;
  radius: number;
  speed: number;
  hitFlash: number;
}

export interface Player extends Unit {
  cls: ClassDef;
  level: number;
  xp: number;
  mp: number;
  maxMp: number;
  atk: number;
  def: number;
  crit: number;
  critDmg: number;
  gold: number;
  potions: number;
  potionCd: number;
  cds: Record<string, number>;
  attackTimer: number;   // 기본 공격 간격
  actionLock: number;    // 공격 동작 중 이동 감속
  swing: number;         // 렌더러용 휘두르기 애니메이션 값 (1 → 0)
  guard: number;         // 방어 버프 남은 시간
  stealth: number;       // 은신 남은 시간
  dash: { dir: Vec; t: number; speed: number; skill: SkillDef; hit: Set<number> } | null;
  equip: Partial<Record<Slot, Item>>;
  bag: Item[];           // 가방 (칸 격자)
  ranks: Record<string, number>; // 배운 스킬 단계 (0 = 아직 못 배움)
  slots: (string | null)[];      // 스킬 바 6칸
  skillPoints: number;
  rage: number;          // 공격력 버프 남은 시간
  barrier: number;       // 보호막 남은 흡수량
  bonus: Record<string, number>; // 패시브 합계 (speedPct, leech, dodge, mpRegenPct)
  whirl: { t: number; next: number; every: number; s: SkillDef } | null;
  kills: number;
  dead: boolean;
  vel: Vec;              // 실제 이동 속도 (가속·감속이 반영됨)
  branch: string | null; // 전직한 갈래
  haste: number;         // 가속 버프 남은 시간
}

export type MonsterKind = 'minion' | 'stalker' | 'caster' | 'warden'
  | 'wolf' | 'alphaWolf' | 'bandit' | 'banditArcher' | 'banditChief'
  | 'frostWolf' | 'raider' | 'raiderArcher' | 'wraith' | 'frostKnight' | 'frostLord'
  | 'imp' | 'hellhound' | 'cultist' | 'cultistArcher' | 'magmaGolem' | 'cinderKnight' | 'cinderKing'
  | 'ghoul' | 'shade' | 'boneArcher' | 'depthLord';

export interface Monster extends Unit {
  kind: MonsterKind;
  name: string;
  level: number;
  atk: number;
  def: number;
  xp: number;
  attackCd: number;
  windup: number;        // 공격 예고 시간 (보스 내려찍기 등)
  elite: boolean;
  boss: boolean;
  slow: number;
  dot: number;           // 남은 지속 피해 (초당)
  dotT: number;
  bossId?: string;       // 고유 보스 (world.ts BOSSES)
  home?: Vec;            // 보스·무리가 지키는 자리
  camp?: number;         // 태어난 캠프 (world.ts spawnCamps)
  aggro?: boolean;       // 플레이어를 쫓는 중
  wander?: Vec | null;   // 쉬는 동안 어슬렁거릴 곳
  wanderT?: number;
}

export interface Projectile {
  id: number;
  pos: Vec;
  vel: Vec;
  dmg: number;
  crit: boolean;
  radius: number;
  life: number;
  owner: 'player' | 'monster';
  pierce: boolean;
  hit: Set<number>;
  color: number;
  explode?: number;      // 폭발 반경
  skill?: string;
  slow?: number;
  dot?: number;
}

export interface Drop {
  id: number;
  pos: Vec;
  kind: 'gold' | 'potion' | 'item';
  amount: number;
  item?: Item;
  age: number;
}

export type FxKind = 'slash' | 'ring' | 'blast' | 'dash' | 'heal' | 'drain' | 'smoke' | 'slam' | 'whirl' | 'chain' | 'meteorWarn' | 'meteor' | 'rainDrop'
  | 'buff' | 'frost' | 'shock' | 'hit' | 'portal' | 'teleport' | 'field' | 'holy' | 'bolt' | 'advance';

export type GameEvent =
  | { type: 'damage'; pos: Vec; amount: number; crit: boolean; toPlayer: boolean }
  | { type: 'heal'; pos: Vec; amount: number }
  | { type: 'fx'; fx: FxKind; pos: Vec; radius: number; color: number; angle?: number; arc?: number; to?: Vec[]; skill?: string; t?: number; style?: FieldStyle }
  | { type: 'death'; id: number; pos: Vec; boss: boolean; kind?: MonsterKind }
  | { type: 'levelup'; level: number }
  | { type: 'loot'; text: string; rarity?: Rarity }
  | { type: 'toast'; text: string }
  | { type: 'cast'; skill: string }
  | { type: 'zone'; name: string; lv: [number, number]; safe: boolean }
  | { type: 'learn'; skill: SkillDef }
  | { type: 'teleport' }
  | { type: 'quest'; kind: 'main' | 'sub' | 'hidden'; title: string; text: string; state: 'start' | 'step' | 'done' }
  | { type: 'floor'; depth: number }
  | { type: 'playerDied' };

export interface Input {
  move: Vec;          // 길이 0~1
  attack: boolean;
  skills: boolean[];  // 스킬 바 1~6
  potion: boolean;
  interact?: boolean; // NPC 대화
  portal?: boolean;   // 마을 귀환 포탈
}
