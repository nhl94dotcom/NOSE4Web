// The ROM bot: a stronger computer opponent for NHL 94 on the Genesis, by the NHL94 Match Viewer project
// (github.com/nhl94dotcom/NHL94MatchViewer, analysis/scoring_map/romhacks/rombot94 and rom_bot_patch.py), built on the
// NHL '94 disassembly by Abdul Ahmad (https://github.com/abdulahmad/NHL94Genesis), with permission. Disassembly support:
// chaos, StaticEck, McMarkis (Mhopkinsinc) and Drezz. Special thanks to smozoma and kingraph. The credit is a condition
// of using it: README.md, the Hacks page, the hack sheet and the Help page give it (ROM_BOT_CREDIT).
//
// In a one-player game it takes the computer's team by pressing pad 2's buttons. RAM: $FFEA00-$FFEAF4.
//
// The current one is ROM Bot 4 (2026-12-27, version byte $85; rombot4data.ts): its code, 9,144 bytes, and 60 goals by
// people that it follows with the puck, 28,230 bytes, each at any even address, and the goals never where the save
// memory is switched in over the ROM ($200000 on). The two go together: $84, which was never on the site, kept its goals
// another way.
//   +0 the marker ROMBOT94; +8 the version, its top bit set in the patch and clear in Match Viewer's own ROMs;
//   +9 the switch, 1 on; +10 the level: 0 Expert, 2 Easy, 3 Medium, 4 Hard, anything else as Expert;
//   +$D08 in ROM Bot 4, a long: the goals' address less the long's own.
//
// The site had four before it, one block each and version byte $83: their patch of 2026-12-24 (ROM Bot 3, "ROM Bot 3
// patch.zip"), with their two shootout fixes of 2026-12-25 (3.1 and 3.2) and their dekes of 2026-12-26 (3.3).
import { ROM_BOT_4_CODE, ROM_BOT_4_GOALS } from './rombot4data'

export type RomBot = 'off' | 'easy' | 'medium' | 'hard' | 'expert'
export const ROM_BOT_TEXTS: Record<RomBot, string> = { off: 'Off', easy: 'Easy', medium: 'Medium', hard: 'Hard', expert: 'Expert' }

export const ROM_BOT_CREDIT =
  "The ROM bot is by NHL94 Match Viewer, built on the NHL '94 disassembly by Abdul Ahmad (https://github.com/abdulahmad/NHL94Genesis). Disassembly support: chaos, StaticEck, McMarkis (Mhopkinsinc) and Drezz. Special thanks to smozoma and kingraph."

export const ROM_BOT_LEVEL_AT = 10
export const ROM_BOT_GOALS_AT = 0xd08
export const ROM_BOT_LEVELS: Record<Exclude<RomBot, 'off'>, number> = { expert: 0, easy: 2, medium: 3, hard: 4 }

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

const decoded = (text: string) => Uint8Array.from(atob(text.replace(/\s/g, '')), (char) => char.charCodeAt(0))

let versions: Uint8Array[] | null = null
// The bot's code in each version the site has put in, the current one first: on, at Expert. The earlier ones are known so
// that ROMs with them can have the current one put in, or keep theirs where it has no room.
export function romBotVersions(): Uint8Array[] {
  if (versions) return versions
  const first = decoded(BLOCK)
  const second = fixed(first, SHOOTOUT_FIX)
  const third = fixed(second, PENALTY_SHOT_FIX)
  return (versions = [decoded(ROM_BOT_4_CODE), fixed(third, DEKE_CHANGE), third, second, first])
}
let goals: Uint8Array | null = null
// The goals the current one follows (the earlier ones have none).
export const romBotGoals = (): Uint8Array => (goals ??= decoded(ROM_BOT_4_GOALS))
export const romBotCode = (): Uint8Array => romBotVersions()[0]
