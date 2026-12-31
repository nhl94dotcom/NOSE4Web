// The ROM bot: a stronger computer opponent for NHL 94 on the Genesis, by the NHL94 Match Viewer project
// (github.com/nhl94dotcom/NHL94MatchViewer, analysis/scoring_map/romhacks/rombot94 and rom_bot_patch.py), built on the
// NHL '94 disassembly by Abdul Ahmad (https://github.com/abdulahmad/NHL94Genesis), with permission. Disassembly support:
// chaos, StaticEck, McMarkis (Mhopkinsinc) and Drezz. Special thanks to smozoma and kingraph. Expert moves by
// angryjay93, used with permission. The credit is a condition of using it: README.md, the Hacks page, the hack sheet and
// the Help page give it (ROM_BOT_CREDIT).
//
// In a one-player game it takes the computer's team by pressing pad 2's buttons. RAM: $FFEA00-$FFEAF4.
//
// The current one is ROM Bot 4.2 with the code for a Difficulty line on Game Setup (2026-12-31, version byte $87): its
// code, 10,348 bytes, and 60 goals by people that it follows with the puck, 28,230 bytes, each at any even address, and
// the goals never where the save memory is switched in over the ROM ($200000 on). Before it were the same bot without
// that code (2026-12-29, $86), 9,926 bytes, and ROM Bot 4 (2026-12-27, $85; rombot4data.ts), 9,144 bytes, with the same
// goals. $84, which was never on the site, kept its goals another way.
//   +0 the marker ROMBOT94; +8 the version, its top bit set in the patch and clear in Match Viewer's own ROMs;
//   +9 the switch, 1 on; +10 the level: 0 Expert, 2 Easy, 3 Medium, 4 Hard, anything else as Expert; its top bit set
//   where the Difficulty line is in, and then 1 is Original, no bot;
//   +$F56 in $87, +$DB0 in $86 and +$D08 in $85, a long: the goals' address less the long's own.
//
// The site had four before those, one block each and version byte $83: their patch of 2026-12-24 (ROM Bot 3, "ROM Bot 3
// patch.zip"), with their two shootout fixes of 2026-12-25 (3.1 and 3.2) and their dekes of 2026-12-26 (3.3).
import { readU16, readU32, writeU16, writeU32 } from './bytes'
import { ROM_BOT_4_CODE, ROM_BOT_4_GOALS } from './rombot4data'

// 'original', the game's own computer, only with the Difficulty line: the line starts on it.
export type RomBot = 'off' | 'original' | 'easy' | 'medium' | 'hard' | 'expert'
export const ROM_BOT_TEXTS: Record<RomBot, string> = { off: 'Off', original: 'Original (no bot)', easy: 'Easy', medium: 'Medium', hard: 'Hard', expert: 'Expert' }

export const ROM_BOT_CREDIT =
  "The ROM bot is by NHL94 Match Viewer, built on the NHL '94 disassembly by Abdul Ahmad (https://github.com/abdulahmad/NHL94Genesis). Disassembly support: chaos, StaticEck, McMarkis (Mhopkinsinc) and Drezz. Special thanks to smozoma and kingraph. Expert moves by angryjay93, used with permission."

const MARKER = Uint8Array.from('ROMBOT94', (char) => char.charCodeAt(0))
// The version byte of the bot in this ROM, whichever it is; null where there is none.
export function romBotVersionByte(rom: Uint8Array): number | null {
  for (let at = rom.indexOf(MARKER[0]); at >= 0; at = rom.indexOf(MARKER[0], at + 1)) {
    if (at + MARKER.length < rom.length && MARKER.every((byte, i) => rom[at + i] === byte)) return rom[at + MARKER.length]
  }
  return null
}
// Whether this is one of Match Viewer's own ROM Bot ROMs, whose bot is left alone. Game Setup's last line there is
// Difficulty, the bot's level.
export const romBotOwnRom = (rom: Uint8Array): boolean => (romBotVersionByte(rom) ?? 0x80) < 0x80

export const ROM_BOT_LEVEL_AT = 10
export const ROM_BOT_LEVELS: Record<Exclude<RomBot, 'off'>, number> = { expert: 0, original: 1, easy: 2, medium: 3, hard: 4 }

const BLOCK = `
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
MgVhAOOGAAAAEE51MAQyBWAA43g=`

// BLOCK is ROM Bot 3: in a shootout it took a parked record for the goalie, shot from far out and almost never scored.
// What Match Viewer's fix of 2026-12-25 ("ROM Bot 3 patch, shootout fix.zip") changes in it: where, how many bytes come
// out (2, or after the dash) and what goes in, all in hex. One test added (6 bytes), and the distances across it.
const SHOOTOUT_FIX = `
514:02ba 51a:02b4 51e:0172 524:00e0 530:66060c55ff386e08 538:ffee 566:fdfe 578:fdec 594:fdaa 5e6:fd7e 638:fcf0
64e:fc44 67c:fce8 688:fcb6 71e:fb74 78a:fbc4 7d8:faba 834:fa5e 842:fae6 86c:fa54 8ec:f9a6 914:f99c 926:f99a
92e:fa8a 99a:f98e 9b2:f9b2 a3c:f856 a48:f956 a50:f914 a82:f8e2 ac2:f8a2 ae6:f7da b3e:f782 b6e:f7f6 b9c:f7c8
bc0:f56e bd2:f792 bd8:f766 c16:f728 c28:f704 c6a:f6c2 c98:f6a6 ca2:f69c d1e:f5a2 d96:f5b8 dc2:f58c df2:f54c
e20:f54e e4a:f4e2 e8c:f406 ec2:f47c ec8:f476 f92:f3a8 fc8:f3d6 fce:f380 fea:f37a 1046:f31e 107a:f2c0 10de:f1b4
10fa:f26a 1180:f112 1192:f13e 11ce:f102 1224:f12a 122c:f046 1270:f0de 1304:f04a 1370:f02e 1390:efbe 139e:efc6
13c6:ef88 13d2:ef92 13f8:ef56 1452:eefc 1468:eee6 14ce:ee6c 152e:ed64 1540:edfa 155a:ee44 1562:ee02 1584:ede0
158e:ed9e 15ce:ed02 164e:ed00 16a0:ecfe 16c6:ebcc 16e4:ecd4 170e:ec2c 1730:ebfc 1740:ec24 1788:ebb2 179c:eaf6
1816:ebfe 181e:ebd4 187a:eb9a 18e6:eb2e 18ee:eb04 1932:e960 1a42:e8fc 1a54:e83e 1ad2:e86c 1b02:e790 1b3e:e754
1b7a:e736 1be8:e766 1c14:e67e 1c52:e6d6 1caa:e6a4 1d06:e622 1d3a:e558 1d7a:e518 1d9e:e4f4 1dc0:e4d2 1df2:e536
1e34:e48c 1e7c:e4ac 1eba:e46e 1ebe:e46a 1f06:e38c 1f32:e360 1f56:e33c 1f74:e31e 1fa8:e380 1fb6:e372`

// And what their second one ("ROM Bot 3 patch, penalty shot fix.zip") changes in that: on a penalty shot or a shootout
// attempt, the easier levels allow for their slower reactions (they aim where the goalie will be). 74 bytes more.
const PENALTY_SHOT_FIX = `
ea:03a6 258:c2f2 25e:67046118
276-0:4e7541fafeb83238eae674001430100067363038b7aa0c40000c642cb078c32266263202e449d441c0fc000c41f8ea4cd0c030280004c1c2e080d15030280006c1c2e080d1680002
bc6:f524`

// And what their patch of 2026-12-26 ("Genesis ROM Bot 3.3 patch.zip") changes in that: there the bot always dekes, with a
// second deke, and mixes two timings against a person in goal. 60 bytes more, and the distances across them.
const DEKE_CHANGE = `
64c:1474 b74:01e4 b78:037e b7e:0164 b88:663c b90-4:610001521211b041 b98:018c bb2:0158 bb8:0152 bbe:f7f2 bc6:6638
bcc-0:6100011212290001 bce-4:b441 bd4-6:01305841b441 be0:0124 bec:f7be bf8:010c c10:f51a c22:f788 c28:f75c c30:fda2
c48:0234 c62:0210 c66:f71e c78:f6fa c92:0072 cba:f6b8
cda-0:43fa002208380000ea4a67145489082d00030009670a08380000ea106702548972004e753e0e30043e0a ce8:f672 cf2:f668 d38:0108
d40:0100 d44:052c d4c:00f4 d56:00ea d6e:f56e d86:00ba d9a:00a6 dae:0090 de6:f584 e0a:672e e0e:602a e12:f558
e24-0:08380000ea4a6604 e42:f510 e70:f512 e9a:f4a6 edc:f3ca f12:f440 f18:f43a f46:fda6 fa8:fa0e fe2:f36c 1018:f39a
101e:f344 103a:f33e 1096:f2e2 10ca:f284 10e0:fc0c 112e:f178 114a:f22e 11d0:f0d6 11e2:f102 11f8:fada 11fe:fad4
1206:fae6 121e:f0c6 1222:fab0 1256:fa7c 1260:fa72 1266:fa6c 1274:f0ee 127c:f00a 12c0:f0a2 12d2:f6e4 132e:f688
1354:f00e 135e:f658 13c0:eff2 13e0:ef82 13ee:ef8a 1416:ef4c 1422:ef56 1448:ef1a 14a2:eec0 14b8:eeaa 151e:ee30
157e:ed28 1590:edbe 15aa:ee08 15b2:edc6 15d4:eda4 15de:ed62 161e:ecc6 169e:ecc4 16cc:f2ea 16f0:ecc2 1716:eb90
1734:ec98 175e:ebf0 176a:f24c 1780:ebc0 1790:ebe8 17d8:eb76 17ec:eaba 1866:ebc2 186e:eb98 18ca:eb5e 1936:eaf2
193e:eac8 1982:e924 1a92:e8c0 1aa4:e802 1ae0:f228 1b22:e830 1b52:e754 1b8e:e718 1bca:e6fa 1c38:e72a 1c64:e642
1ca2:e69a 1cfa:e668 1d56:e5e6 1d8a:e51c 1dca:e4dc 1dee:e4b8 1e10:e496 1e42:e4fa 1e84:e450 1ecc:e470 1f0a:e432
1f0e:e42e 1f56:e350 1f82:e324 1fa6:e300 1fc4:e2e2 1ff8:e344 2006:e336`

// And what ROM Bot 4.2 (2026-12-29, "Genesis ROM Bot 4.2 patch (version 86).zip") changes in ROM Bot 4, the
// Expert moves by angryjay93 among them. 782 bytes more, and the distances across them.
const EXPERT_MOVES = `
8:8601 18:6766 1e:6660 24:675a 7a-8:11fc 5b0:037a 5ba:0370 5fa:04a0 604:0496 64c:1a98 728:0096 74a:00aa
848:670000984a6efff2664e3038eae4322c00029278eade4a466a04444044410c4002006f344a416f30c3f8eae283c0d278eadc0c4100226c200c41ffde6f1a925470020c4100026e00faec70060c41fffe6d00fae270004e75
852:0441000a 856:6a06 85a:06410014 860:6c26
878-0:302c0004ea409840302c0006ea409a4030146a0244400c4000126f1c3006906c000272ff4a466a04444072010c4000066c0670006000fa70
884:f9cc 892:fa54 8bc:f9c2 93c:f914 964:f90a 976:f908 97e:f9f8 9ea:f8fc a02:f920 a8c:f7c4 a98:f8c4 aa0:f882 acc:664e
ad2:f850 b12:f810 b18-0:4238ea40 b36:f744 b70:6608 b74:0570610006b0 b7c:661e61000d624a406a00018a61000e9c4a406a000180
b92:0792 ba8:f6ba bdc:f72a c10:f6f6 c34:f452 c46:f6c0 c4c:f694 c54:fd6c c6c:065a c86:0636 c8a:f656 c9c:f632 cde:f5f0
d0a:1916 d3e:f5c8 fd6:f330 ffc:f30a 101e:f2e8 104a:f296 1054:f28c 1090:f250 109a:f246
10cc-0:4a38ea406600009608380000ea4a6600008c1038ea0f0200000353000c000002657a322effec0c41001e6f700c6e0096ffe66f680c6e0014ffe46d60343c007c302effee082c0007000b67044440600404420019b2426c440c40ff886f3e0c40ffd36c3861000038663211fc0002ea406100f1b20c400080642211fc0001ea4011fc0001eaf4023800fcea0f7201082c0007000b670272028338ea0f4e75
10e0:008e 10e8:0086 10ec:053e 10f4-6:007a72660c380001eaf4660a0c380001ea4066027200b26e 10fc-4:6c00005e 1112:003e
1116:f09c 1124:6610 112a-0:0c380001ea40660472127418 112e:0022 1142:000e 114a:ffb070014e7570004e756100ff586700009e
1162:fe8a 118e:f096 11ba:f06a 11f2:f022 1212-e:6100 1220:f030 124a:efc4 1262-8:4e75 128c:eeee 12c2:ef64 12c8:ef5e
12e0:01a4 12f2:02b8 12f6:fcec 1306:02a4 130e:029c 1316:0294 1320:028a 1324:0114 132e:0832 1332:010c 1346:02c8
1350:0a2c 1358-c:f5c4 1392:ee9a 13c8:eec8 13ce:ee72 13da:07e6 13ea:ee6c 1446:ee10 1456:07a8 147a:edb2 1490:fb5c
14de:eca6 14fa:ed5c 1580:ec04 1592:ec30 15a8:fa2a 15ae:fa24 15b6:fa36 15ce:ebf4 15d2:fa00 1606:f9cc 1610:f9c2
1616:f9bc 1624:ec1c 162c:eb38 1670:ebd0 167a:068c 1682:f2a4 16b4-0:0c6e0046ffe46c045378ea1e 16c2:ff54 16d6:0624
16de:f23c 16e2:06f6 1704:eb30 170e:f20c 171c:fef0 1770:eb14 177c:0382 1790:eaa4 1798:03a0 179e:eaac 17a4:fa5c
17c6:ea6e 17d2:ea78 17dc:fa24 17e2:fa1e 17f8:ea3c
1812-0:0c38000fea3666260c78000eea146e1470006100e9fe0c780003ea146c04000000104e7570016100ea1070ff4e75 1818:6c06
181c:ea3f60ee4a38ea3f66e81038ea360c00000167060c00000c66d83e2effea0c47002d6dce0c4700646ec87007c02c00094a6efff06a040a0000044a0066b430070440000ac1eeffe881fc04b0d06effee6a0244400c40000b6d980c4000136e92226efffc7c05b3cc67241029000852000c00000163000018610000786f100641000a4a406a024440b0416d00ff6643e9000c51ceffd2226efff87c05b3cd672e1029000852000c00000163000022610000426f1ab2476c16c3eeffe883fc04b090416a0244400c40000e6d00ff2643e9000c51ceffc811fc0001ea3f6100e90c0c4000806400ff0c700f6100e9146000fee83011905432290002926c00024a6efff06a04444044414a414e750c38000eea366700009c0c6e0059ffec6c08
182a:66f61038ea360c00000167060c00000c66e61038ea0f0200000353000c00000265d6382effea0c44005f6dcc0c4400af6ec66100fc640c4000236dbc0c40007d6eb60c6e001effe46dae0c6e004dffe66da64a2d000866a0
1832-0:6100e8600c40006064904238ea3d70014a6effee6a0270ff11c0ea3e 1838-6:700e6100e8524a38
1840:67345238ea3d0c380008ea3d632070036100e83a70021238
1844-c:4a6efff06a0244014a016b00e7ee70066000e7e861e4000000204e75302effea0c40001c6d0e3238ea129278ea200c410078630a7001
1852-6:e7fa6000ff18322effee343cfe804a38ea3e6a04444144424a416e08 185e-c:60b80c4100086c02720804400032c1fc018081c1
186c-18:02306f04303c0230 1886-98:00806c04303c0080906effe6946e 1920-8:3c023e00 192e:e6cc 193e-3c:6000e762 1984:e780
198e:e73e 1998:fb2e 19ce:e6a2 1a4e:e6a0 1a7c:ed58 1a94:fa32 1aa0:e69e 1ac6:e56c 1ae4:e674 1b0e:e5cc 1b1a:ecba
1b30:e59c 1b40:e5c4 1b88:e552 1b9c:e496 1c16:e59e 1c1e:e574 1c7a:e53a 1ce6:e4ce 1cee:e4a4 1d32:e300 1e42:e29c
1e54:e1de 1e90:f026 1ed2:e20c 1f02:e130 1f3e:e0f4 1f7a:e0d6 1fe8:e106 2014:e01e 2052:e076 20aa:e044 2106:dfc2
213a:def8 217a:deb8 219e:de94 21c0:de72 21f2:ded6 2234:de2c 227c:de4c 22ba:de0e 22be:de0a 2306:dd2c 2332:dd00
2356:dcdc 2374:dcbe 23a8:dd20
23ae-0:4e754a2c0008675e300432056100dc760c4000236f503e00302c0004322c00066100dc620c4000806f3c3238ea129278ea2a0c41001e652ec0c7e088c0fc00b5322c0004c3c4342c0006c5c5d282b2806f1431f8ea12ea2a300432056100dcbc00000020
23b6:dcae`

function fixed(earlier: Uint8Array, fix: string): Uint8Array {
  const parts: number[] = []
  let from = 0
  for (const [, at, out, text] of fix.matchAll(/([0-9a-f]+)(?:-([0-9a-f]+))?:([0-9a-f]+)/g)) {
    const place = parseInt(at, 16)
    parts.push(...earlier.subarray(from, place), ...text.match(/../g)!.map((pair) => parseInt(pair, 16)))
    from = place + (out ? parseInt(out, 16) : 2)
  }
  parts.push(...earlier.subarray(from))
  return Uint8Array.from(parts)
}

// And version $87 (2026-12-31, "ROM Bot 4.2 patch with Difficulty (version 87).zip"): the same bot with the code of the
// Difficulty line for Game Setup, which a ROM may have or not (below). 422 bytes more.
const DIFFICULTY_LINE = `
8-1:87 19-1:76 1f-1:70 25-1:6a 2c-0:6a0e6100023c0c780001eae667566012 e0-6:024e6100053c
198-0:12000c780004d0486d260c47000a6d207000103affec904760160c780004d0486d0e7200123affdabe416604700a90413f38d4224a406b0e0c4000046e144eb9000f76d460343207d240e241b278d4226cec72024a406a02444148a7c00030014eb9000f76d44c9f0003904166ec3217b278d422670431c1d424548f4ef9000f78a22f017200123aff78be414cdf00024e7561ee67104a4767064ef9000f79a64ef9000f79483f00611a3038eae6d0426a0270040c4000046302700031c0eae6301f4e750c785242eae8671c2f00707fc03afd900c4000046302700031c0eae631fc5242eae8201f4e7531fc0011b0286190661261ce3638eae641fa002c588f4ef9000f7bec4e754a690002660443fa00084ef900011a480010446966666963756c7479202020000016457870657274202020202020202020202020202000164f726967696e616c2020202020202020202020200016456173792020202020202020202020202020202000164d656469756d202020202020202020202020202000164861726420202020202020202020202020202020
276:fd22 cdc:f2bc`

const decoded = (text: string) => Uint8Array.from(atob(text.replace(/\s/g, '')), (char) => char.charCodeAt(0))

export interface RomBotVersion {
  // On, at Expert.
  code: Uint8Array
  // Where the game's jumps go into it: its turn's and its buttons'.
  turn: number
  pad: number
  // Where its long for the goals' address is; null in the versions without goals.
  goalsAt: number | null
  // Where its byte for the Difficulty line's place in the menu is; null in the versions without the line.
  lineAt: number | null
}

let versions: RomBotVersion[] | null = null
// The bot in each version the site has put in, the current one first. The earlier ones are known so that ROMs with them
// can have the current one put in, or keep theirs where it has no room.
export function romBotVersions(): RomBotVersion[] {
  if (versions) return versions
  const first = decoded(BLOCK)
  const second = fixed(first, SHOOTOUT_FIX)
  const third = fixed(second, PENALTY_SHOT_FIX)
  const fourth = decoded(ROM_BOT_4_CODE)
  const fifth = fixed(fourth, EXPERT_MOVES)
  return (versions = [
    { code: fixed(fifth, DIFFICULTY_LINE), turn: 0xca, pad: 0xac, goalsAt: 0xf56, lineAt: LINE_PLACE_AT },
    { code: fifth, turn: 0xba, pad: 0x9c, goalsAt: 0xdb0, lineAt: null },
    { code: fourth, turn: 0xc0, pad: 0xa2, goalsAt: 0xd08, lineAt: null },
    ...[fixed(third, DEKE_CHANGE), third, second, first].map((code) => ({ code, turn: 0xc0, pad: 0xa2, goalsAt: null, lineAt: null })),
  ])
}

// The Difficulty line, the last on Game Setup: Expert, Original (no bot), Easy, Medium, Hard. Its code is the bot's
// ($87 on), with the level byte's top bit set where the line is in; the byte's other bits are then the level it shows at
// power on. Five places of the menu jump into it and five hold how many lines there are, each for the original's menu
// or for one with the fighting patch's line (fight.ts), below which it goes. It goes in only where all ten are as one of
// the two has them. The fighting patch is known by some of the same places, so it is looked for, put in and taken out
// with the line out (withoutRomBotLine).
const LINE_PLACE_AT = 0x1a8
const LINE_IN = 0x80
const LINE_VERSION = 0x87
const JSR = 0x4eb9
const JMP = 0x4ef9
const NOP = 0x4e71
const LINE_JUMPS: { at: number; original: number[]; op: number; entry: number }[] = [
  { at: 0xf7520, original: [0x6100, 0x01b2, 0x6100, 0x037c], op: JSR, entry: 0x1aa }, // the cursor down
  { at: 0xf75a2, original: [0x6100, 0x0130, 0x6100, 0x02fa], op: JSR, entry: 0x1c2 }, // the cursor up
  { at: 0xf7942, original: [0x4a47, 0x6600, 0x0060], op: JMP, entry: 0x23a }, // a line's value changed
  { at: 0xf7b8e, original: [0x31fc, 0x0011, 0xb028], op: JSR, entry: 0x292 }, // a line's value printed
  { at: 0xf80bc, original: [0x4eb9, 0x0001, 0x1a48], op: JSR, entry: 0x2b0 }, // the lines' names
]
// How far the list scrolls (twice), past the last line, the last line printed, the arrow for more lines below.
const LINE_COUNTS_AT = [0xf7758, 0xf7762, 0xf777a, 0xf7b44, 0xf7c08]
interface LineMenu {
  place: number
  original: number[]
  hacked: number[]
}
const LINE_MENUS: LineMenu[] = [
  { place: 0x12, original: [3, 3, 0x12, 0x10, 3], hacked: [4, 4, 0x14, 0x12, 4] },
  { place: 0x14, original: [4, 4, 0x14, 0x14, 4], hacked: [5, 5, 0x16, 0x14, 5] },
]
const countsAre = (rom: Uint8Array, counts: number[]) => LINE_COUNTS_AT.every((at, i) => readU16(rom, at) === counts[i])

function lineIn(rom: Uint8Array): { base: number; menu: LineMenu } | null {
  if (rom.length < 0x100000 || readU16(rom, LINE_JUMPS[0].at) !== JSR) return null
  const base = readU32(rom, LINE_JUMPS[0].at + 2) - LINE_JUMPS[0].entry
  if (base < 0 || base + LINE_PLACE_AT >= rom.length || !MARKER.every((byte, i) => rom[base + i] === byte)) return null
  if (rom[base + MARKER.length] < LINE_VERSION || rom[base + ROM_BOT_LEVEL_AT] < LINE_IN) return null
  const jumps = LINE_JUMPS.every(({ at, original, op, entry }) => readU16(rom, at) === op && readU32(rom, at + 2) === base + entry && (original.length < 4 || readU16(rom, at + 6) === NOP))
  const menu = LINE_MENUS.find(({ place, hacked }) => rom[base + LINE_PLACE_AT] === place && countsAre(rom, hacked))
  return jumps && menu ? { base, menu } : null
}
export const romBotLineIn = (rom: Uint8Array): boolean => lineIn(rom) !== null

// The menu of a ROM without the line, where the line can go into it.
const lineMenu = (rom: Uint8Array) =>
  LINE_JUMPS.every(({ at, original }) => original.every((word, i) => readU16(rom, at + i * 2) === word)) ? (LINE_MENUS.find(({ original }) => countsAre(rom, original)) ?? null) : null
// Whether the line is in or can go in.
export const romBotLineOffered = (rom: Uint8Array): boolean => romBotLineIn(rom) || lineMenu(rom) !== null

// Puts the line in, for the bot at `base` ($87 on); false where this ROM's menu has no place for it.
export function putRomBotLine(rom: Uint8Array, base: number): boolean {
  const menu = lineMenu(rom)
  if (!menu) return false
  for (const { at, original, op, entry } of LINE_JUMPS) {
    writeU16(rom, at, op)
    writeU32(rom, at + 2, base + entry)
    if (original.length === 4) writeU16(rom, at + 6, NOP)
  }
  LINE_COUNTS_AT.forEach((at, i) => writeU16(rom, at, menu.hacked[i]))
  rom[base + LINE_PLACE_AT] = menu.place
  rom[base + ROM_BOT_LEVEL_AT] |= LINE_IN
  return true
}

// Takes the line out, in place, where it is in; the bot stays, at the level the line started on.
export function takeOutRomBotLine(rom: Uint8Array): void {
  const found = lineIn(rom)
  if (!found) return
  for (const { at, original } of LINE_JUMPS) original.forEach((word, i) => writeU16(rom, at + i * 2, word))
  LINE_COUNTS_AT.forEach((at, i) => writeU16(rom, at, found.menu.original[i]))
  rom[found.base + LINE_PLACE_AT] = LINE_MENUS[0].place
  rom[found.base + ROM_BOT_LEVEL_AT] &= ~LINE_IN
}

// The ROM to look for the fighting patch in: itself, or where the line is in, a copy with it out.
export function withoutRomBotLine(rom: Uint8Array): Uint8Array {
  if (!romBotLineIn(rom)) return rom
  const out = rom.slice()
  takeOutRomBotLine(out)
  return out
}
let goals: Uint8Array | null = null
// The goals that ROM Bot 4 and 4.2 follow, the same ones.
export const romBotGoals = (): Uint8Array => (goals ??= decoded(ROM_BOT_4_GOALS))
// How much room a version takes, its goals with it.
export const romBotSize = (version: RomBotVersion): number => version.code.length + (version.goalsAt === null ? 0 : romBotGoals().length)
