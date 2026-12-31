import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { HACK_TITLES, NO_HACKS, type HackChoices } from '../src/core/hacks'
import { genesisHackSheet, hackSheetDiscord, hackSheetHtml, snesHackSheet } from '../src/core/hacksheet'

describe('the hack sheet', () => {
  it('explains every hack that differs from the original, and only those', () => {
    const all: HackChoices = {
      ...NO_HACKS,
      weightFix: 'on', bodychecks: 'on', secondAssist: true, oneTimerAssist: true, regainAssist: true, plusMinus: true, wideRatings: true, bonuses: 'disabled',
      threeStars: 'linesOn', baseWeight: 144, checkFix: 'all120', aggressionFix: true, ppPkFix: true, comebackFix: true,
      passFix: true, openNetFix: true, repeatCheckFix: true, fighting: 'arcade', faceoffFix: true, paintedDots: true, longNames: true, runawayFix: true, penaltyShotTableFix: true, penaltyShotFixes: true,
      goaliePullFix: true, blindRingFix: true, snipingFix: true, awarenessFix: true, centreDefenceFix: true, goalieTurnFix: true, goalieBladeFix: true, shotScatterFix: true, crowdFix: true, skatersFix: true, benchHopFix: true, starsCrashFix: true, faceoffFreezeFix: true, matchupColourFix: true, faceoffFadeFix: true, noSaveMemory: true, injuryBoxFix: true, teamRecords: true, stickShots: true,
      goalieHold: 0, goalieWidth: 40, goalieOut: 224, goalieLine: 144, stamina: true, energyDrain: 65,
      diveHold: 30,
      noFlips: true,
      shotsOnAim: true, noBobbles: true, goalieLetThrough: 5, goalieLetThroughRatings: true,
      energyRecovery: 6, noSkatingDrain: true, burstEnergy: 0, speedBurst: 24, turnRate: 300, realTime: true, injuries: 'period', injuryNames: true, referees: 'strict', fightMomentum: true, fightsFour: true, fightOnce: true, lateCheckFights: true, latePenalty: true, instigator: 'late', fightInjuries: 'half', fightBannerFix: true, fightLimit: 3, fightMisconduct: 2, instigatorPims: true, instigatorMisconduct: true, injuredFightFix: true, fightNoKnockback: true, fightCharge: true, fightGrabPunch: true, restedLines: true, hotColdRange: 4, noIcing: true, hybridIcing: true, delayedCalls: true, evenUpCalls: true, threeOnThree: 'season', bCheckPenaltiesOff: 'asPenaltiesOn', goalieDelay: 12, fewerSkaterLines: 32, introWait: 20, puckFriction: 8, puckColours: 'home', netColours: 'crowd', greenFan: true, noFans: true, noTitleLettering: true, noTitleShield: true, noTitleNhlpa: true, creditColour: 1, creditEdge: 0,intermissionReport: true, clockwiseSprites: true, barrPick: true, barrCoin: true, fourthPeriodOvertime: 5940, seasonTies: 'overtime', anyPosition: true, nlcDefault: true, nlcEdit: true, nlcRoster: true, nlcRosterTitle: 'Even Strength',offPlaysSc1: true, holdALines: true, shootoutSc1: true, playoffsRound2: true, lineBoxSeconds: 4, lineNames: 'L 1|L2|Chk|PP1|PP2|PK1|PK2|Def', cardLineTitle: 'Checking Line', cardStats: true,hitEnergy: 204, holdEnergy: 102, injuryBonus: 2, injuryCap: 12, headBleeding: true, penaltySeconds: 30, fightSeconds: 150, shootoutInjuries: true, nhlShootout: true, choppyIce: true, clutchTime: true, timeOnIce: true, giveaways: true, blockedShots: true, posts: true, shotMap: true, boxScoreQr: true, boxScoreQrAfter: true, fightsPage: true, playoffTotals: true, organResume: true, goalReplay: true, practiceMode: true, romBot: 'hard', romBotLine: true, speedUp: true,
    }
    const sheet = genesisHackSheet({ choices: all, unknown: [] }, 'League <ROM>')
    const items = sheet.sections.flatMap((section) => section.items)
    expect(items.map((item) => item.title).sort()).toEqual(Object.values(HACK_TITLES).sort())
    for (const item of items) expect(item.text.length, item.title).toBeGreaterThan(20)
    expect(items.find((item) => item.title === 'Goalie hold time')!.text).toMatch(/as long as they like/)
    expect(items.find((item) => item.title === 'Goalie hold after a dive catch')!.text).toMatch(/0\.5 seconds .* not whistled for it/)
    expect(items.find((item) => item.title === 'Energy gained on the bench')!.text).toMatch(/more slowly/)
    expect(items.find((item) => item.title === 'Goalie range up the ice')!.text).toMatch(/farther out/)

    const page = hackSheetHtml(sheet, new Date('2026-11-08T12:00:00Z'))
    expect(page).toContain('<title>Hacks in League &lt;ROM&gt;</title>')
    expect(page).toContain('2026-11-08')
    expect(page).not.toContain('<ROM>')

    const none = genesisHackSheet({ choices: NO_HACKS, unknown: ['clock'] }, 'stock')
    expect(none.sections).toEqual([])
    expect(none.unread).toEqual(['Real-time clock'])
    expect(hackSheetHtml(none)).toContain('None: this ROM plays as the original game.')
  })
})

describe('the hack sheet for Discord', () => {
  it('splits it into messages Discord takes, between lines, every hack in one', () => {
    const all: HackChoices = {
      ...NO_HACKS,
      weightFix: 'on', bodychecks: 'on', secondAssist: true, plusMinus: true, wideRatings: true, bonuses: 'disabled',
      threeStars: 'linesOn', baseWeight: 144, checkFix: 'all120', aggressionFix: true, ppPkFix: true, comebackFix: true,
      passFix: true, faceoffFix: true, runawayFix: true, penaltyShotTableFix: true, penaltyShotFixes: true,
      goaliePullFix: true, blindRingFix: true, snipingFix: true, awarenessFix: true, crowdFix: true, stickShots: true,
      goalieHold: 0, goalieWidth: 40, goalieOut: 224, goalieLine: 144, stamina: true, energyDrain: 65,
      energyRecovery: 6, speedBurst: 24, turnRate: 300, realTime: true,
    }
    const sheet = genesisHackSheet({ choices: all, unknown: ['goalieHold'] }, 'league')
    const messages = hackSheetDiscord(sheet)
    expect(messages.length).toBeGreaterThan(1)
    messages.forEach((message, i) => {
      expect(message.length).toBeLessThanOrEqual(2000)
      expect(message.endsWith(`(${i + 1}/${messages.length})`)).toBe(true)
    })
    const text = messages.join('\n')
    for (const item of sheet.sections.flatMap((section) => section.items)) expect(text).toContain(`- **${item.title}**: ${item.text}`)
    expect(text).toContain('Also changed, in ways NOSE4Web cannot read: Goalie hold time.')
    expect(hackSheetDiscord(genesisHackSheet({ choices: NO_HACKS, unknown: [] }, 'stock'))).toEqual([
      "**Hacks in stock** (NHL '94 for the Genesis)\nNone: it plays as the original game.",
    ])
  })
})

describe('the pictures on a hack sheet', () => {
  const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
  it.skipIf(!existsSync(path('NHL94.smc')))('names the score box logos, and nothing for the original game', async () => {
    const { openRom } = await import('../src/core/rom')
    const { withScoreLogosAdded } = await import('../src/core/snesscorecode')
    const { withoutSnesScoreLogo } = await import('../src/core/snesscorelogos')
    const { pictureItems, withPictures } = await import('../src/core/hacksheet')
    const project = openRom(new Uint8Array(readFileSync(path('NHL94.smc'))))
    expect(pictureItems(project)).toEqual([])
    const added = withScoreLogosAdded(project)
    expect(pictureItems(added)[0]).toEqual({
      title: 'Score box logos',
      text: 'Each team shows a small logo in the score box, and in the clock box on a power play, where the original game prints its three letters.',
    })
    expect(pictureItems(withoutSnesScoreLogo(added, 9))[0].text).toMatch(/^27 of the 28 teams show a small logo .*; the rest show their letters\.$/)
    const sheet = withPictures(snesHackSheet(added.bytes, 'league'), added)
    expect(sheet.sections.at(-1)!.heading).toBe('Pictures')
  })
})
