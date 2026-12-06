import type { MonsterKind, Rarity, Vec } from './types';
import { NODES, SPOTS } from './world';

// ───────── 퀘스트 ─────────
// 메인: 이야기를 따라가는 큰 줄기. 서브: 마을 사람들의 부탁(언제 해도 되고 안 해도 된다).
// 히든: 지도를 돌아다니다 우연히 발견하는 이야기 (퀘스트 목록에도 발견 전에는 ???로 보인다).
// 자유도: 메인을 따르지 않아도 레벨을 올리고 고원으로 넘어갈 샛길(밀수꾼)이 있고,
//         왕의 인장을 누구에게 줄지 같은 선택이 이후 대사·인물·보상을 바꾼다.

export type Goal =
  | { t: 'talk'; npc: string }
  | { t: 'kill'; kinds: MonsterKind[]; n: number; zone?: string }
  | { t: 'reach'; pos: Vec; r: number }
  | { t: 'collect'; item: string; n: number; from: MonsterKind[]; chance: number }
  | { t: 'gather'; item: string; nodes: Vec[]; n: number }
  | { t: 'boss'; boss: string }
  | { t: 'choice'; options: ChoiceOpt[] };
export interface ChoiceOpt { npc: string; label: string; flags: string[]; cost?: number; say: string[] }

export interface QuestStep {
  text: string;      // 추적창에 보이는 목표
  goal: Goal;
  say?: string[];    // 이 단계를 마칠 때 듣는 말 (대화 단계) 또는 알림 (그 밖)
}
export type QuestKind = 'main' | 'sub' | 'hidden';
export interface QuestDef {
  id: string; kind: QuestKind; title: string;
  giver?: string;          // 이 NPC에게 받는다
  auto?: boolean;          // 조건이 맞으면 저절로 시작
  level?: number;          // 받을 수 있는 최소 레벨
  req?: string[];          // 'q:M1' = 끝낸 퀘스트, 그 밖은 플래그
  not?: string[];          // 이 플래그가 있으면 받을 수 없음
  find?: { reach?: { pos: Vec; r: number }; drop?: { from: MonsterKind[]; chance: number } }; // 히든: 발견 조건
  offer: string[];         // 처음 받을 때 듣는 말 (히든은 발견할 때)
  steps: QuestStep[];
  reward: { xp: number; gold: number; item?: Rarity; potions?: number; flags?: string[]; note?: string };
}

const SKELS: MonsterKind[] = ['minion', 'stalker', 'caster'];
const BANDITS: MonsterKind[] = ['bandit', 'banditArcher'];

export const QUESTS: QuestDef[] = [
  // ═════════ 메인: 잿빛 왕국의 이야기 ═════════
  { id: 'M1', kind: 'main', title: '북문 너머', giver: 'aldo',
    offer: ['자네가 이번에 마을에 온 모험가로군.', '요즘 북문 밖 숲의 늑대들이 잿가루를 뒤집어쓰고 미쳐 날뛰고 있네.', '문지기 로웬에게 가서 사정을 들어 보게.'],
    steps: [
      { text: '북문의 문지기 로웬과 이야기하기', goal: { t: 'talk', npc: 'guard' }, say: ['촌장님이 보내셨군. 늑대 떼가 숲길을 막고 있다.', '여섯 마리만 처리해 주면 상인들이 다시 다닐 수 있을 거다.'] },
      { text: '속삭이는 숲의 잿빛 늑대 처치', goal: { t: 'kill', kinds: ['wolf'], n: 6 } },
      { text: '촌장 알도에게 보고하기', goal: { t: 'talk', npc: 'aldo' }, say: ['잘해 주었네! 하지만 늑대들이 저리 사나운 건 처음이야.', '서쪽 숲의 사냥꾼 카엘이라면 뭔가 알지도 모르지.'] },
    ],
    reward: { xp: 120, gold: 60, potions: 3 } },
  { id: 'M2', kind: 'main', title: '잿송곳니', giver: 'aldo', req: ['q:M1'],
    offer: ['서쪽 숲에 사냥꾼 카엘의 야영지가 있네.', '그 친구라면 늑대들이 왜 미쳐 가는지 알고 있을 걸세.'],
    steps: [
      { text: '서쪽 숲의 사냥꾼 야영지에서 카엘 찾기', goal: { t: 'talk', npc: 'kael' }, say: ['촌장님 심부름이군. 원인은 늑대 우두머리 「잿송곳니」야.', '잿가루를 먹고 덩치가 두 배가 됐지. 굴은 야영지 남서쪽이다.'] },
      { text: '늑대 굴의 우두머리 「잿송곳니」 처치', goal: { t: 'boss', boss: 'alpha' } },
      { text: '사냥꾼 카엘에게 돌아가기', goal: { t: 'talk', npc: 'kael' }, say: ['해냈군! 이 송곳니… 잿불처럼 아직 뜨거워.', '잿가루는 북쪽 묘지에서 날아오고 있어. 촌장님께 알려 줘.'] },
    ],
    reward: { xp: 320, gold: 120, item: 'rare', flags: ['alphaDead'] } },
  { id: 'M3', kind: 'main', title: '묘지의 종소리', giver: 'aldo', req: ['q:M2'], level: 4,
    offer: ['묘지에서 밤마다 종소리가 들린다네. 아무도 치지 않는 종이 말이야.', '종탑을 살펴보고, 일어난 병사들의 인식표를 모아 오게. 누가 깨어났는지 알아야 해.'],
    steps: [
      { text: '잿빛 묘지의 종탑 조사하기', goal: { t: 'reach', pos: SPOTS.bell, r: 4 }, say: ['종이 저절로 울린다… 종에 왕의 문장이 새겨져 있다.'] },
      { text: '해골 병사의 녹슨 인식표 모으기', goal: { t: 'collect', item: '녹슨 인식표', n: 5, from: SKELS, chance: 0.45 } },
      { text: '촌장 알도에게 인식표 보여 주기', goal: { t: 'talk', npc: 'aldo' }, say: ['이 문장은… 왕의 근위대일세. 왕이 사라질 때 함께 사라진 자들이야.', '무덤의 수호자가 왕의 인장을 지키고 있다는 소문이 사실이었군.', '…그나저나 여관 앞에 낯선 여자가 와 있더군. 자네를 찾던데.'] },
    ],
    reward: { xp: 650, gold: 200, flags: ['seraArrived'] } },
  { id: 'M4', kind: 'main', title: '수호자의 무덤', giver: 'aldo', req: ['q:M3'], level: 7,
    offer: ['무덤의 수호자를 쓰러뜨리고 왕의 인장을 찾아 주게.', '인장이 있으면 막힌 서리송곳 고갯길의 봉인을 풀 수 있네.'],
    steps: [
      { text: '수호자의 무덤에서 무덤 수호자 처치', goal: { t: 'boss', boss: 'warden' }, say: ['수호자의 잔해 속에서 왕의 인장을 찾았다!'] },
      { text: '왕의 인장을 누구에게 맡길지 정하기 (촌장 알도 또는 떠돌이 세라)', goal: { t: 'choice', options: [
        { npc: 'aldo', label: '인장을 촌장 알도에게 맡긴다', flags: ['sealAldo', 'passOpen'], say: ['고맙네. 이 인장으로 고갯길의 봉인을 풀겠네.', '묘지 동쪽 끝의 서리송곳 고갯길을 넘어 은빛서리 요새로 가 보게. 사령관 브렌나가 도움을 청해 왔다네.'] },
        { npc: 'sera', label: '인장을 떠돌이 세라에게 건넨다', flags: ['sealSera', 'passOpen', 'seraLeft'], say: ['…역시 당신은 알아볼 줄 알았어.', '이 인장은 내 아버지, 사라진 왕의 것이야. 고갯길의 봉인은 내가 풀어 둘게.', '은빛서리 요새에서 다시 만나. 그때 모든 걸 이야기해 줄게.'] },
      ] } },
    ],
    reward: { xp: 1300, gold: 400, item: 'rare' } },
  { id: 'M5', kind: 'main', title: '서리송곳 고갯길', auto: true, req: ['q:M4'],
    offer: ['서리송곳 고갯길이 열렸다. 묘지 동쪽 끝으로 가자.'],
    steps: [
      { text: '고갯길을 넘어 은빛서리 요새에 도착하기', goal: { t: 'reach', pos: { x: 400, z: 66 }, r: 14 } },
      { text: '요새 사령관 브렌나와 이야기하기', goal: { t: 'talk', npc: 'brenna' }, say: ['골짜기에서 왔다고? 그 고갯길을 넘어올 줄이야.', '서리 군주의 약탈자들이 얼어붙은 숲을 차지했다. 네 힘이 필요하다.'] },
    ],
    reward: { xp: 1500, gold: 300, potions: 5 } },
  { id: 'M6', kind: 'main', title: '얼어붙은 숲의 약탈자', giver: 'brenna', req: ['q:M5'],
    offer: ['약탈자들이 보급로를 끊었다. 열 놈만 쓰러뜨려 다오.', '그리고 숲 북쪽의 서리 폐허 입구를 정찰해 줘. 군주가 거기 있다는 소문이다.'],
    steps: [
      { text: '서리 약탈자 처치', goal: { t: 'kill', kinds: ['raider', 'raiderArcher'], n: 10 } },
      { text: '서리 폐허 입구 정찰하기', goal: { t: 'reach', pos: { x: 400 + Math.sin(-32 * 0.06) * 10, z: -32 }, r: 8 }, say: ['폐허 깊은 곳에서 얼음 왕좌가 희미하게 빛난다.'] },
      { text: '사령관 브렌나에게 보고하기', goal: { t: 'talk', npc: 'brenna' }, say: ['얼음 왕좌… 역시 그자였군.'] },
    ],
    reward: { xp: 2800, gold: 600, item: 'rare' } },
  { id: 'M7', kind: 'main', title: '서리 군주', giver: 'brenna', req: ['q:M6'], level: 14,
    offer: ['서리 군주는 원래 왕의 장군이었다. 왕을 배신하고 「잿불 심장」을 훔쳐 달아났지.', '심장이 얼어붙어 있는 한 골짜기에는 잿가루가, 고원에는 눈보라가 그치지 않는다.', '왕좌로 가서 끝내 다오.'],
    steps: [
      { text: '서리 폐허의 얼음 왕좌에서 서리 군주 처치', goal: { t: 'boss', boss: 'frostLord' }, say: ['얼음이 깨지며 잿불 심장이 따뜻한 빛을 되찾았다!'] },
      { text: '사령관 브렌나에게 알리기', goal: { t: 'talk', npc: 'brenna' }, say: ['눈보라가 멎었어… 해냈구나!', '심장은 골짜기의 것이다. 알도 촌장에게 돌려주어라.'] },
      { text: '잿불 심장을 촌장 알도에게 가져가기', goal: { t: 'talk', npc: 'aldo' }, say: ['이것이… 잿불 심장. 따뜻하군.', '보게, 잿가루가 그치고 있어! 잿빛 왕국에 다시 해가 드는구먼.'] },
    ],
    reward: { xp: 7000, gold: 2000, item: 'legendary', flags: ['frostLordDead', 'ashEnd'], note: '잿가루가 그쳤습니다' } },

  // ═════════ 서브: 사람들의 부탁 ═════════
  { id: 'S1', kind: 'sub', title: '숲의 빛버섯', giver: 'ella',
    offer: ['숲에 밤에도 빛나는 버섯이 있어요. 물약의 재료예요.', '여섯 개만 따다 주면 물약으로 갚을게요.'],
    steps: [
      { text: '속삭이는 숲에서 빛버섯 따기', goal: { t: 'gather', item: '빛버섯', nodes: NODES.mushrooms, n: 6 } },
      { text: '물약상인 엘라에게 가져가기', goal: { t: 'talk', npc: 'ella' }, say: ['와, 싱싱하네요! 약속대로 물약이에요.'] },
    ],
    reward: { xp: 100, gold: 80, potions: 5 } },
  { id: 'S2', kind: 'sub', title: '길목의 도적들', giver: 'guard', req: ['q:M1'],
    offer: ['숲길에 도적들이 판을 치고 있다. 상인들이 털리는 걸 더는 못 보겠어.', '여덟 놈만 혼쭐을 내 줘.'],
    steps: [
      { text: '숲 도적·도적 궁수 처치', goal: { t: 'kill', kinds: BANDITS, n: 8 } },
      { text: '문지기 로웬에게 보고하기', goal: { t: 'talk', npc: 'guard' }, say: ['좋아. 하지만 두목이 살아 있는 한 또 모여들 거다.'] },
    ],
    reward: { xp: 240, gold: 150, item: 'magic' } },
  { id: 'S3', kind: 'sub', title: '「붉은 손」', giver: 'guard', req: ['q:S2'],
    offer: ['도적 두목 「붉은 손」 바르칸. 동쪽 숲의 도적 소굴에 있다.', '놈을 쓰러뜨리면 도적들은 흩어질 거다.'],
    steps: [
      { text: '도적 소굴의 두목 바르칸 처치', goal: { t: 'boss', boss: 'chief' } },
      { text: '문지기 로웬에게 보고하기', goal: { t: 'talk', npc: 'guard' }, say: ['해냈군! 이제 숲길이 안전해지겠어.'] },
    ],
    reward: { xp: 500, gold: 300, item: 'rare', flags: ['banditsGone'], note: '숲에서 도적이 사라졌습니다' } },
  { id: 'S4', kind: 'sub', title: '쓸만한 쇳조각', giver: 'gorn', level: 3,
    offer: ['요즘 좋은 쇠가 귀해. 도적이나 해골 놈들이 쇳조각을 지니고 다니지.', '여덟 개 모아 오면 쓸 만한 걸 하나 만들어 주마.'],
    steps: [
      { text: '도적·해골에게서 쇳조각 모으기', goal: { t: 'collect', item: '쇳조각', n: 8, from: [...BANDITS, ...SKELS], chance: 0.35 } },
      { text: '대장장이 고른에게 가져가기', goal: { t: 'talk', npc: 'gorn' }, say: ['좋은 쇠로군. 자, 갓 두드린 물건이다.'] },
    ],
    reward: { xp: 320, gold: 100, item: 'rare' } },
  { id: 'S5', kind: 'sub', title: '늑대 가죽', giver: 'kael',
    offer: ['겨울을 나려면 가죽이 필요해. 늑대 가죽 여섯 장만 구해 줄래?'],
    steps: [
      { text: '잿빛 늑대 가죽 모으기', goal: { t: 'collect', item: '늑대 가죽', n: 6, from: ['wolf', 'alphaWolf'], chance: 0.5 } },
      { text: '사냥꾼 카엘에게 가져가기', goal: { t: 'talk', npc: 'kael' }, say: ['훌륭한 가죽이야. 이건 내 사냥 비상금이다.'] },
    ],
    reward: { xp: 220, gold: 160, potions: 3 } },
  { id: 'S6', kind: 'sub', title: '하나의 편지', giver: 'hana', req: ['passOpen'],
    offer: ['고원으로 간다고요? 은빛서리 요새에 제 동생 프레야가 있어요.', '이 편지 좀 전해 줄래요? 몇 년째 소식이 없어서…'],
    steps: [{ text: '은빛서리 요새의 약초상 프레야에게 편지 전하기', goal: { t: 'talk', npc: 'freya' }, say: ['언니 편지…! 고마워요, 정말로.', '언니한테 저는 잘 있다고 전해 줘요. 이건 제 약초 주머니예요.'] }],
    reward: { xp: 900, gold: 200, potions: 8 } },
  { id: 'S7', kind: 'sub', title: '끊긴 보급로', giver: 'ivar', req: ['q:M5'],
    offer: ['약탈자들이 보급품 상자를 숲 곳곳에 흩어 놓았다.', '다섯 개만 찾아 주면 무기고에서 좋은 걸 꺼내 주지.'],
    steps: [
      { text: '얼어붙은 숲에서 보급품 상자 찾기', goal: { t: 'gather', item: '보급품 상자', nodes: NODES.supplies, n: 5 } },
      { text: '병참관 이바르에게 돌아가기', goal: { t: 'talk', npc: 'ivar' }, say: ['다 찾아왔군. 약속한 물건이다.'] },
    ],
    reward: { xp: 2000, gold: 500, item: 'rare' } },

  // ═════════ 히든: 발견하는 이야기 ═════════
  { id: 'H1', kind: 'hidden', title: '잊힌 사당', find: { reach: { pos: SPOTS.shrine, r: 7 } },
    offer: ['숲 동쪽 끝, 이끼 낀 기둥들 사이에 잊힌 사당이 있다.', '꺼진 화로 세 개가 사당을 둘러싸고 있다…'],
    steps: [
      { text: '사당을 둘러싼 꺼진 화로에 불 붙이기', goal: { t: 'gather', item: '화로', nodes: NODES.braziers, n: 3 }, say: ['세 화로가 타오르자 사당의 석판이 따뜻하게 빛난다.'] },
    ],
    reward: { xp: 400, gold: 0, flags: ['shrineBlessing'], note: '사당의 축복: 최대 체력·공격력 +5% (영구)' } },
  { id: 'H2', kind: 'hidden', title: '찢어진 보물지도', find: { drop: { from: [...BANDITS, 'banditChief'], chance: 0.05 } },
    offer: ['도적의 품에서 찢어진 지도가 떨어졌다.', '묘지 서쪽 끝, 쓰러진 고목 아래에 X 표시가 있다.'],
    steps: [{ text: '묘지 서쪽 끝 고목 아래 파 보기', goal: { t: 'reach', pos: SPOTS.treasure, r: 2.5 }, say: ['흙 속에서 녹슨 상자가 나왔다!'] }],
    reward: { xp: 600, gold: 500, item: 'legendary' } },
  { id: 'H3', kind: 'hidden', title: '밀수꾼의 길', giver: 'tobi', not: ['passOpen'],
    offer: ['고갯길이 막혔다고? 흐흐, 나만 아는 샛길이 있지.', '300골드면 바위를 치워 주지. 묻지도 따지지도 말고.'],
    steps: [{ text: '밀수꾼 토비에게 300골드를 주고 고갯길 열기', goal: { t: 'choice', options: [
      { npc: 'tobi', label: '300골드를 낸다', cost: 300, flags: ['passOpen', 'smugglerPath'], say: ['거래 성립! 고갯길 바위는 오늘 밤 치워 두지.', '서리송곳 고원에서 행운을 빌어, 친구.'] },
    ] } }],
    reward: { xp: 300, gold: 0, note: '서리송곳 고갯길이 열렸습니다' } },
  { id: 'H4', kind: 'hidden', title: '얼어붙은 호수의 메아리', find: { reach: { pos: SPOTS.lakeEcho, r: 9 } },
    offer: ['얼어붙은 호수 위로 누군가의 목소리가 메아리친다.', '"…망령들을… 잠재워 다오…"'],
    steps: [
      { text: '호수의 얼음 망령 잠재우기', goal: { t: 'kill', kinds: ['wraith'], n: 6, zone: 'lake' } },
      { text: '호수 한가운데에서 메아리에 귀 기울이기', goal: { t: 'reach', pos: SPOTS.lakeEcho, r: 3 }, say: ['"고맙다… 왕의 근위대장이었던 나의 검을 가져가라."'] },
    ],
    reward: { xp: 3000, gold: 400, item: 'legendary' } },
  { id: 'H5', kind: 'hidden', title: '세라의 정체', giver: 'sera2', req: ['q:M6'],
    offer: ['나는 사라진 왕의 딸이야. 아버지는 서리 군주에게 당하셨어.', '폐허 어딘가에 부서진 아버지의 왕관 조각이 있어. 찾아 줄래?'],
    steps: [
      { text: '서리 폐허에서 왕관 조각 찾기', goal: { t: 'gather', item: '왕관 조각', nodes: NODES.crown, n: 3 } },
      { text: '세라에게 왕관 조각 건네기', goal: { t: 'talk', npc: 'sera2' }, say: ['…아버지의 왕관이야. 고마워.', '언젠가 잿빛 왕국을 다시 세울게. 그날 네가 곁에 있어 줘.'] },
    ],
    reward: { xp: 3500, gold: 800, item: 'legendary', flags: ['princessAlly'] } },
];
export const questById = (id: string) => QUESTS.find((q) => q.id === id);
export const KIND_NAME: Record<QuestKind, string> = { main: '메인', sub: '서브', hidden: '히든' };
