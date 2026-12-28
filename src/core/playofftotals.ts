// Playoff totals (NHL 94 Genesis): Player Stats' extra pages in Playoff Stats too, with totals over the playoff kept in
// the save memory. The code is assembled from docs/asm/playoffstats68k.asm, which says how it works; it takes the place
// of the pages' own code (GP_CODES in hacks.ts), and after it come the ROM's pages: their kinds, the last page's number
// and their titles.
const PO_BODY = Uint8Array.from(
  `6000001a6000002c60000066600000ce60000110600002a86000028a0c40ffff6d08b07a04b26e024e75588f4ef90000954c3038d5ac0c4000056d0c43fa049a5b404ef90001350843f90000994252404eb9000135080c780004
d5ac66105378b02843fa043e70004ef9000135084e750c4300036d603038d5ac5b406d582f0943fa044e1031000048800c4000016e2c31fc8000b02c5640b043660631fcc000b02c43fa04020c430004660443fa03fe4eb90001
1a48225fd2d14e750c43000366f431fcc000b02c5540c0fc000a43fa03e2d2c060da4ef900011a483400302f00042f570002548f0c4100056d1c43fa03e0123110fb4881610000fe61000010588f4a47670254974e75b0424e75
4a47660e0c820000176f6306243c0000176f4e750c4500036d0000c83238d5ac5b416d0000be43fa039a123110004881424010140c4100016e2432055741610000aa300272044eb900011d3a31fc8000b02c30055440b078d5ac
667a60723f01610000886100ff9a7a040c5f0004670c300272044eb900011d3a6054327cbfc2720684fc003c20024240484080fc000a48400600003013004840060000301300133c003a554102820000ffff84fc000a48420602
0030130248424a42670a51c9ffe66008133c002051c9fffa333c000a31fcc000b02c4eb900011ba443fa02b44e7572044ef900011d3a74004a4767400c40001a6438260748434a43673048e7808042a7c0fc000cd0435040d241
d04141ef000276020c4100086604204f760422034eb90001a244241f4cdf01014e750c41000367286e18ed49327ce810d2c1b4fcc6ce670443e90020143100004e753200d24106410136343210004e752f047800b4fcc6ce6702
7880327cc5dc3619601cb0290003661412290002b9010c01002667060c010028660252425889594364e0281f4e75307cd0dc610001aa610001bc3e0048473e3c00014ef90000945c0c780004c466660001104eb9000182a23038
d048670001020c400004640000fa48e7fffe307ccd96203c00001f5c223c000000984eb90001a2446100015a28006100016a38403a7c1c00b8cd66043a7c1d40364c0c780001d048670297cb307cd0dc610001322a00347cc6ce
307ccef43038ceee103000004880b06a0028670445ea036442a742a7204f200d720861000098508f4feffff47c007e00204f429042a8000442a80008200b670a6100006c4eb90001a2444dfa015a121e6b2048813f0130066100
fe74321f0c4100046708d241d577100060e2d5af000860dc204f200d610000366100004052460c46001a65aa4fef000cba84660e200c670a42a7204f72046122588f2f05204f200d72046116588f4cdf7fff4e753206c2fc000c
d0415040720c4e7548e7f8c002800000ffff4feffff0224826002801204f4eb90001a24474005341d419941851c9fffa41ef000c203c00001fff72014eb90001a244d4101142000146021082204991c4200322044eb90001a1e4
41ef000c203c00001ffe72024eb90001a1e44fef00104cdf031f4e75203c504f54317225eb98d09851c9fffa08c000004e7548e760802400598f204f7204203c00001c004eb90001a244b4976712203c00001d404eb90001a244
b49767027000588f4cdf01064e7500020004005d00062020475600062020544b000a20424c4b20202020000a2046475420202020000a2020202020544f49`
    .replace(/\s/g, '')
    .match(/../g)!
    .map((pair) => parseInt(pair, 16)),
)
export interface PlayoffPages {
  gv: boolean
  blk: boolean
  fgt: boolean
  toi: boolean
}
// The end of a period's cmpi.w #4,(gsp).w / bne.w / bsr.w AddPlayoffTeamStats, and Playoff Stats' moveq #1,d7 / bsr.w
// PlayerStatsList; and the entries they call.
export const PO_OVER = { at: 0x172a8, original: Uint8Array.from([0x0c, 0x78, 0, 4, 0xc4, 0x66, 0x66, 0, 0, 6, 0x61, 0, 0x0f, 0xee]), entry: 0x14 }
export const PO_SCREEN = { at: 0x944e, original: Uint8Array.from([0x7e, 1, 0x61, 0, 0, 0x0a]), entry: 0x18 }
// Player Stats' pages in order: the code's kinds are their places here.
const TITLES = ['   Giveaways    ', '   Takeaways    ', ' Blocked Shots  ', '     Fights     ', '   Time On Ice  ']

// The code with these pages (one at least).
export function playoffTotalsCode({ gv, blk, fgt, toi }: PlayoffPages): Uint8Array {
  const kinds = [gv, gv, blk, fgt, toi].flatMap((on, kind) => (on ? [kind] : []))
  const code = [...PO_BODY, ...[0, 1, 2, 3, 4, 5].map((i) => kinds[i] ?? 0xff), 0, 4 + kinds.length]
  kinds.forEach((kind, i) => {
    // A title: its length word, then "[ ... ]", with no "]" on the last page.
    const title = `[ ${TITLES[kind]} ${i === kinds.length - 1 ? ' ' : ']'}`
    code.push(0, title.length + 2, ...Array.from(title, (c) => c.charCodeAt(0)))
  })
  return Uint8Array.from(code)
}
// Every mix of pages, with its code.
export const PLAYOFF_PAGE_CODES: (PlayoffPages & { code: Uint8Array })[] = Array.from({ length: 15 }, (_, i) => {
  const n = i + 1
  const pages = { gv: (n & 8) > 0, blk: (n & 4) > 0, fgt: (n & 2) > 0, toi: (n & 1) > 0 }
  return { ...pages, code: playoffTotalsCode(pages) }
})
