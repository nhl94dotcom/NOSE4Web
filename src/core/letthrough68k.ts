// The goalie let-through's code (NHL 94 Genesis), assembled from docs/asm/letthrough68k.asm: puckgoalie's bsr.w
// ChkShotStat / bsr.w a2touchpuck ($154F4) become a jsr to it / nop. A shot that reaches the goalie's body goes
// through him at a chance in whole percent (the word at LETTHROUGH_CHANCE_AT), flat (LETTHROUGH_MODE_AT 0) or spread
// by his rating for that spot and his stance (1), the save odds the original game works out and never uses.
export const LETTHROUGH_CODE = Uint8Array.from(
  '08380004c2ee674048e7e000343a00486604745a6012740494400441000f703090416e027001c4c0c4fa002a303c23284eb900011086b0424cdf0007640a157c0010005e588f4e754eb900012f304ef90001013e00000000'
    .match(/../g)!
    .map((pair) => parseInt(pair, 16)),
)
export const LETTHROUGH_CHANCE_AT = 84
export const LETTHROUGH_MODE_AT = 86

// NHL '95's (docs/asm/letthrough95.asm): puckgoalie's jsr ChkShotStat / jsr a2touchpuck ($7C1C4) become a jsr to it and
// three nops. NHL '95 works out no stance odds, so the ratings mode weighs by the goalie's rating alone.
export const LETTHROUGH95_CODE = Uint8Array.from(
  '08380004bef4673e48e7e000343a00466604745a601074030441000f703090416e027001c4c0c4fa002a303c23284eb90007c63ab0424cdf0007640a157c0010005e588f4e754eb90008abda4ef90008142c00000000'
    .match(/../g)!
    .map((pair) => parseInt(pair, 16)),
)
export const LETTHROUGH95_CHANCE_AT = 82
