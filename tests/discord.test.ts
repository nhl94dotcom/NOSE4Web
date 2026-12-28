import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { openRom } from '../src/core/rom'
import { hacksForDiscord, menuLineChanges, NO_HACKS, RECOMMENDED_FIXES, withRecommendedFixes } from '../src/core/hacks'
import {
  applySnesHacks,
  detectSnesHacks,
  RECOMMENDED_SNES_FIXES,
  recommendedSnesAmounts,
  SNES_AMOUNT_OFF,
  SNES_HACKS,
  withRecommendedSnesFixes,
  type SnesHack,
  type SnesHackChoices,
} from '../src/core/sneshacks'

describe('the recommended fixes', () => {
  it('turns on the tested fixes and leaves the rest', () => {
    const before = { ...NO_HACKS, weightFix: 'on' as const, faceoffFix: true, goalieHold: 300 }
    const after = withRecommendedFixes(before, ['aggressionFix'])
    // The Fights page goes in only with fighting in the ROM.
    expect(after).toEqual({ ...before, ...RECOMMENDED_FIXES, aggressionFix: false, fightsPage: false })
    expect(withRecommendedFixes({ ...before, fighting: 'off' }, []).fightsPage).toBe(true)
    // Both weight bug fixes stay as they were set (the commissioner, 2026-12-28).
    expect([after.checkFix, after.weightFix]).toEqual(['off', 'on'])
    expect(withRecommendedFixes({ ...before, checkFix: 'all120' }, []).checkFix).toBe('all120')
    expect(after.faceoffFix).toBe(true)
    expect(after.goaliePullFix).toBe(false)
    expect(after.snipingFix).toBe(false)
    expect(after.bCheckPenaltiesOff).toBe('asPenaltiesOn')
    // The three stars follow the ROM's line changes, and are left where the menu does not say.
    expect(after.threeStars).toBe('original')
    expect(withRecommendedFixes(before, [], true).threeStars).toBe('linesOn')
    expect(withRecommendedFixes(before, [], false).threeStars).toBe('linesOff')
    // A league's improved choice is kept.
    expect(withRecommendedFixes({ ...before, threeStars: 'linesOn' }, [], false).threeStars).toBe('linesOn')
    expect(menuLineChanges([{ caption: 'Line Changes', options: ['On', 'Off', 'Auto'], value: 2 }])).toBe(true)
    expect(menuLineChanges([{ caption: 'Line Changes', options: ['On', 'Off', 'Auto'], value: 1 }])).toBe(false)
    expect(menuLineChanges([])).toBe(undefined)

    const off = Object.fromEntries(SNES_HACKS.map((hack) => [hack, false])) as SnesHackChoices
    const snes = withRecommendedSnesFixes(off, ['extraAttackerFix'])
    expect(SNES_HACKS.filter((hack) => snes[hack]).sort()).toEqual(RECOMMENDED_SNES_FIXES.filter((hack) => hack !== 'extraAttackerFix').sort())
    // Bodychecks shown needs the counts: where those cannot go in, it is left too.
    // The three stars' way follows the menu's line changes (off where it does not say); one chosen already is kept.
    expect(recommendedSnesAmounts(snes, SNES_AMOUNT_OFF, true).threeStars).toBe(2)
    expect(recommendedSnesAmounts(snes, SNES_AMOUNT_OFF, false).threeStars).toBe(1)
    expect(recommendedSnesAmounts(snes, SNES_AMOUNT_OFF).threeStars).toBe(1)
    expect(recommendedSnesAmounts(snes, { ...SNES_AMOUNT_OFF, threeStars: 2 }, false).threeStars).toBe(2)
    expect(snes.hybridIcing).toBe(false)
    expect(RECOMMENDED_FIXES.hybridIcing).toBeUndefined()
    const noCounts = withRecommendedSnesFixes(off, ['bodychecks'])
    expect(noCounts.bodychecks).toBe(false)
    expect(noCounts.bodychecksShown).toBe(false)
    // Game Stats has room for one of the giveaways' and blocked shots' rows: a ROM showing giveaways keeps them
    // (review of 2026-12-17: Apply refused both).
    const giveaways = withRecommendedSnesFixes({ ...off, giveaways: true, giveawaysShown: true }, [])
    expect(giveaways.giveawaysShown).toBe(true)
    expect(giveaways.blockedShotsShown).toBe(false)
    expect(giveaways.blockedShots).toBe(true)
    expect(snes.blockedShotsShown).toBe(true)
  })
})

describe('the Discord post', () => {
  it('lists what differs from the original game, and what the editor cannot read', () => {
    const choices = { ...NO_HACKS, checkFix: 'all240' as const, weightFix: 'simple' as const, wideRatings: true, baseWeight: 144, passFix: true, speedBurst: 24 }
    expect(hacksForDiscord({ choices, unknown: ['goalieBox', 'clock'] }, 'league')).toBe(
      [
        '**Hacks in league**',
        '- **Weight bug and C-then-B fix**: everyone checks as a person',
        '- **Rocket pass fix**',
        '- **Rating scale**: 0 to 15',
        '- **Base weight**: 144 pounds (the original game has 140 pounds)',
        '- **Speed burst**: 24',
        "- **smozoma's weight bug fix (legacy)**: the earlier, simpler fix",
        'Also changed, in ways NOSE4Web cannot read: Real-time clock, Goalie range to each side, Goalie range up the ice.',
      ].join('\n'),
    )
  })
})

describe('the recommended SNES fixes on a build that counts its own checks', () => {
  const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
  it.skipIf(!existsSync(path('nhl94snes_SA1.sfc')))('leaves the hacks it does not offer, so Apply works', () => {
    const rom = openRom(new Uint8Array(readFileSync(path('nhl94snes_SA1.sfc'))))
    const state = detectSnesHacks(rom.bytes)
    const wanted = withRecommendedSnesFixes(state.choices, state.unknown, Object.keys(state.notOffered ?? {}) as SnesHack[])
    expect(wanted.bodychecks).toBe(false)
    const after = detectSnesHacks(applySnesHacks(rom, wanted).bytes)
    expect(after.choices).toEqual(wanted)
    expect(after.unknown).toEqual(state.unknown)
  })
})
