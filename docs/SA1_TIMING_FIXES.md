# SA-1 timing fixes: a guide for the SA-1 build's source

This is for McMarkis (and his Claude), to put NOSE4Web's SA-1 timing fixes into the SA-1 build's own source. It uses
the labels of the original game's disassembly (github.com/abdulahmad/NHL94SNES), which the SA-1 source shares. Each fix
was measured in the game by the NHL94 Match Viewer project against the original cartridge.

In NOSE4Web these are one SNES Hacks option, **SA-1 timing fixes** (`sixtyFpsFixes` with its part `puckFrictionFix`,
in `src/core/sneshacks.ts`: `sixtyFpsPlaces` and `puckFrictionFixPlaces`). They patch built ROMs and find each place by
the bytes around it. A ROM that already has a fix in its source keeps it: NOSE4Web changes only the original bytes.

**Update, 2 December 2026:** McMarkis has put his own versions in the SA-1 source. NOSE4Web now does the carried puck (8)
his way, and leaves a ROM with his fixes as it is. The steals (5) are the one place the two differ.

**Update, 4 December 2026:** collisions between players (10) are new, and not in McMarkis's source yet.

## The cause

The original game runs one game step every 2 frames most of the time (`timestep` = 2), and code that moves things
scales by `timestep` or by `d7`. The SA-1 build runs a step every frame (`timestep` = 1). So code that does something
**once a step**, rather than by the frames gone by, now does it twice as often each second.

Every fix below changes behaviour only at `timestep` 1, and most of them do the step's work on every other frame only,
using `gameframes` (gameloop increments it each step; at timestep 1, each frame). A build that sometimes runs at
timestep 2 still behaves as the original game there.

`gate` below means:

```asm
    lda.w timestep
    cmp.w #$0001
    bne .keep          ; not timestep 1: as the original
    lda.w gameframes
    lsr a
    bcc .keep          ; even frame: as the original
    ; odd frame at timestep 1: skip the step's work
```

## The fixes

### 1. Puck friction (updateplayers, table `.22`)

**Problem:** a sliding puck (and a skater gliding to take a pass) keeps about 79% of its speed each second instead of
the original's 88%. Loose pucks, passes, dump-ins and rebounds go about half as far. `.22` starts `$FF, $FF`: the puck
loses 1/256 of its speed each step, and here every frame is a step.

**Fix:** right after `lda.l .22-1,x` / `and #$00FF` / `sta d2`: if `d2` is `$FF` and `timestep` is 1, skip the slowing
(the multiplies of Xvel and Yvel in `.1xx`) on odd `gameframes`, going straight to `.10`. X holds `timestep` there and
Y the object.

```asm
    lda.l .22-1,x
    and.w #$00FF
    sta.b d2
    cmp.w #$00FF
    bne .slow
    cpx.w #$0001        ; X = timestep
    bne .slow
    lda.w gameframes
    and.w #$0001
    beq .slow
    tyx
    jmp .10             ; no slowing this frame
.slow:
    ; ... .1xx as before
```

(NOSE4Web's Puck friction setting can change the table; with it at 10-12 the bit tested moves up. At the original's
setting it is bit 0, as above.)

**Measured:** the puck slows exactly as in the original game.

### 2. Animations (updateanim `.3x`)

**Problem:** animations run 11-21% short (passes, stops, falls, checks). `updateanim` takes `timestep` off `SPAcnt` each
step and moves to the next frame below 0, then loads the frame's delay D at `.3x: sta SPAcnt,x`. In the original a
frame lasts 2 x (D/2 + 1) frames; here D + 1.

**Fix:** at timestep 1, store D with bit 0 set. Then each frame lasts (D | 1) + 1 = 2 x (D/2 + 1) frames, as in the
original, timed from its own start. **Except the faceoff swing** (`SPAfaceoff`), which keeps the SA-1's timing: the
original game runs faceoffs mostly at timestep 1 (the rink is lightly loaded), so players there see the swing in about
22 frames, as the SA-1 gives it; with the fix it would be 25, and players time their presses to it.

```asm
.3x:
    pha
    lda.w timestep
    cmp.w #$0001
    bne .plain
    lda.w SPA,x
    cmp.w #SPAfaceoff
    beq .plain
    pla
    ora.w #$0001
    bra .store
.plain:
    pla
.store:
    sta.w SPAcnt,x
```

**Measured:** pass 35 frames, falls 139, one-timer 25, sweep check 23, stumble 43, upended 155, against the original's
35, 137, 24, 21, 43, 152.5 (its median is pulled down by its own timestep-1 steps; at 2 frames a step it gives
exactly the fixed figures). `SPAfaceoffr`, the computer's 1-in-8 reverse pull, has an odd delay and is unchanged
anyway (7 frames, original 6-8).

### 3. Skating energy (playeracc)

**Problem:** on builds without your fix, players tire twice as fast: `lda frames` / `and #$3F` / `bne` drains energy on
1 frame in 64, and here every frame is a step.

**Fix:** `and #$3F` → `and #$7F`. Your later form (`and #$7F` / `cmp d7` / `bcs`, commit e92264f0) does the same; it is on
the t3 branches but not on main, and nhl94snes_SA1 and nhl94_2026 still have `#$3F`. SA1_60fps_league already has it.

**Measured:** energy on the ice -14.7 a second, original -14.2.

### 4. The computer's check attempts (check4check)

**Problem:** two `randoma(d0) < 4` rolls a step, so four rolls every 2 frames instead of two.

**Fix:** the second roll's `cmp #$0004` → `cmp #$0000` (it never passes): one roll a frame, the original's two every 2
frames.

**Measured:** check starts 15.1 a minute, original 16.2; knockdowns 6.8, original 6.6.

### 5. Stick-check steals (puckstick)

**Problem:** `jsl randoma` / `cmp #$0003` / `bcs` rolls once a step while a stick touches the carried puck.

**Fix:** in place of the `jsl randoma`: `gate`, and on a skipped frame return `$FFFF` (no steal): half the odds.

```asm
    pha
    ; gate
    pla
    lda.w #$FFFF        ; skipped frame: no steal
    bra .done
.keep:
    pla
    jsl randoma
.done:
    cmp.w #$0003
    ...
```

McMarkis's source makes the range 1.5 times as long instead: two thirds of the odds.

**Measured by Match Viewer** in McMarkis's setup: 25 whole computer games a build, LA at Montreal, 5-minute periods,
penalties On (No Offside), line changes Off. A minute is 3,600 frames with the clock running; ± is from the spread
between games.

| A minute | Original | Unfixed | Half the odds | Two thirds |
|---|---|---|---|---|
| Steals | 1.27 ± 0.09 | 1.94 ± 0.11 | 1.13 ± 0.08 | 1.43 ± 0.11 |
| Rolls (at the `jsl` in `puckstick`) | 15.0 ± 0.6 | 24.4 ± 1.0 | 26.6 ± 1.1 | 26.7 ± 1.0 |

Half the odds and two thirds are both within chance of the original here. Half was the nearer in this set and in an
earlier one (1.41 ± 0.07 in the original, 1.32 ± 0.07 and 1.64 ± 0.10). The SA-1 builds roll 1.6 to 1.8 times as often as the
original; sticks reach the puck equally often on all four.

McMarkis counted 2.33 steals and 31 rolls a minute in the original, with pad 1 left on Montreal and no buttons pressed
(McMarkis confirmed it), so one Montreal skater stood idle. That way Match Viewer had 2.79 ± 0.21 and 31.9 ± 1.9. The 1.5
times range was chosen from those games.

### 6. The loose-puck whistle (pucknorm)

**Problem:** a stopped loose puck is whistled after 2 seconds, not 4. `temp2b` counts down once a step from `$78`.

**Fix:** both places that reload it (`lda #$0078` / `sta temp2b`, one beside `.11`/`.12`) → `lda #$00F0`.

### 7. The computer's breakaway shot (assbreakaway `.4`)

**Problem:** the computer shoots sooner on a breakaway: two `RandomWord` rolls a step decide when.

**Fix:** `and #$0F80` → `and #$0FC0`, and `and #$0600` → `and #$0700`: half the chance each roll.

**Measured:** too few breakaways to judge (4.0 a minute against 2.4).

### 8. The carried puck (pucknorm)

**Problem:** the puck sits tighter on the stick: each step it closes a quarter of the gap to the stick's spot
(`lsr` / `lsr` / `bit #$2000` / `beq` / `ora #$C000`, for X and Y).

**Fix (McMarkis's):** `gate` before the quarter; on a skipped frame the puck only takes the carrier's speed. NOSE4Web's
first versions closed 1/8 + 1/128 of the gap each frame, which in whole pixels stops up to 7 short on one side, where a
quarter stops 3 short.

**Measured:** median distance from the carrier 15.3, original 15.8; at rest within 0.4 of a unit of the original's spot on
average, 2.3 at worst.

### 9. A goalie you control, stopping (StopNA)

**Problem:** with no pad direction the goalie halves his speed each step (`lda Xvel,x` / `cmp #$8000` / `ror` / `sta`,
and Yvel), so he stops twice as fast.

**Fix:** `gate` before the halving; on a skipped frame, return without halving.

### 10. Collisions between players (checkplcoll, added 4 December 2026)

**Problem:** more falls and checks than in the original. Two causes: each step of contact adds at least 5 to
`impact`, which drains by the frames gone by, so contact builds up faster; and a hit's force (`.t2x`: the speed between
the two times the distance between them) comes out higher when it is caught a frame sooner, farther apart. Raising
`impact` more slowly alone left the falls nearly as high.

**Fix:** `gate` at the start of `checkplcoll`; on a skipped frame, return at once. Wall and puck collisions stay as they
are.

```asm
checkplcoll:
    lda.w timestep
    cmp.w #$0001
    bne .keep
    lda.w gameframes
    lsr a
    bcc .keep
    rtl                 ; odd frame at timestep 1
.keep:
    lda.w pflags,x
    ; ... as before
```

**Measured by Match Viewer:** 70 whole computer games a build, for equal playing time (three full 5-minute periods); ± is
the standard error.

| A full game | Original | Fixes 1 to 9 | With this |
|---|---|---|---|
| Falls | 45.6 ± 0.9 | 58.2 ± 0.8 | 46.6 ± 0.8 |
| Checks counted | 48.5 ± 1.0 | 56.5 ± 0.8 | 43.7 ± 0.8 |
| Penalties | 2.78 ± 0.18 | 3.54 ± 0.22 | 3.24 ± 0.22 |
| Interference | 0.79 ± 0.09 | 1.49 ± 0.15 | 1.35 ± 0.14 |
| Breakaways | 2.71 ± 0.22 | 3.16 ± 0.22 | 3.08 ± 0.21 |
| Goals | 2.30 ± 0.16 | 2.54 ± 0.16 | 2.68 ± 0.15 |

Falls are back at the original's level; checks come out about 10% under it. Penalties in all, breakaways and goals are
within chance of the original. Interference is not: that takes the second half, below.

**The step back (checkcoll `.t3`), later the same day:** when two players touch, `.t3` puts the player back where they
were the step before (`OldXpos` / `OldYpos`). Here that is one frame's move, half the original's, so the two stayed in
touch about twice as long, and goalies were interfered with more. So the skipped step keeps each player's place before
it, and the next step puts them back there: two frames, as in the original.

```asm
checkplcoll:
    ; gate, then on the skipped frame, for the 12 players (x below $18):
    cpx.w #$0018
    bcs .skip
    lda.w OldXpos,x
    sta.l keptX,x
    lda.w OldYpos,x
    sta.l keptY,x
    lda.w gameframes
    sta.l keptStep,x
.skip:
    lda.w #$0001        ; Z clear
    rtl

; checkcoll .t3, after the SPAboardfront test:
    cpx.w #$0018
    bcs .one
    lda.w timestep
    cmp.w #$0001
    bne .one
    lda.w gameframes
    lsr a
    bcs .one
    lda.w gameframes
    dec a
    cmp.l keptStep,x    ; kept on the step just before?
    bne .one
    lda.l keptX,x
    sta.w Xpos,x
    lda.l keptY,x
    sta.w Ypos,x
    rtl
.one:
    ; ... OldXpos and OldYpos, as before
```

NOSE4Web keeps the three in BW-RAM at `$40:5850`, `$40:5868` and `$40:5880` (24 bytes each).

**Measured by Match Viewer:** 70 whole computer games a build for the first six rows, 24 for the last three.

| A full game | Original | Skipped steps alone | With the step back |
|---|---|---|---|
| Interference | 0.79 ± 0.09 | 1.35 ± 0.14 | 0.91 ± 0.12 |
| Penalties | 2.78 ± 0.18 | 3.24 ± 0.22 | 2.86 ± 0.19 |
| Falls | 45.6 ± 0.9 | 46.6 ± 0.8 | 46.9 ± 0.8 |
| Checks counted | 48.5 ± 1.0 | 43.7 ± 0.8 | 44.9 ± 0.8 |
| Breakaways | 2.71 ± 0.22 | 3.08 ± 0.21 | 2.97 ± 0.18 |
| Goals | 2.30 ± 0.16 | 2.68 ± 0.15 | 2.38 ± 0.19 |
| Frames with skaters in contact | 4,667 ± 123 | 8,476 ± 150 | 5,195 ± 115 |
| Frames in contact with a goalie | 401 ± 41 | 677 ± 45 | 508 ± 53 |
| Falls at a goalie | 5.0 ± 0.4 | 7.3 ± 0.6 | 6.3 ± 0.5 |

All but the checks (7% under) and the skaters' contact (11% over) are within chance of the original. Nobody skated through
anybody in 3,196 set-up meetings. A kept place was never used late: of 12,929 times a player was put back, through
faceoffs and line changes, none was from more than 10 units away.

Skaters do not pass through each other more: in meetings set up with button presses, 2 of 3,569 did, against 2 of 3,263
in the original; in 24 computer games, 6 against 2, which may be chance. Bursts, holds, hooks and checks after the
whistle still work, about as often as in the original.

## Checked and left as they are

- **Shot power.** Match Viewer logged `doshot` on every build: the same arithmetic (a forehand, Shot Power 12, full
  energy, 19 in gives 88 out), and `passspeed` grows one a frame in ShotMode everywhere.
- **Penalty shot drift-back** (`pspuckback`): the original runs penalty shots at timestep 1 throughout.
- **The computer's chase and new spots** (`assnearest .8`, `asswingo`, `asscentero`): their rolls sit behind the
  assignment timer `temp1`, counted down by `d7`, so already in real time. Halving them halved the chases.
- **A turn's first step** (`noturn0`): at most a frame.
- **The one-timer request** (`asspassrec`, 50% a step): no real difference.
- **The replay's length, the camera, the crowd and the third-period song**: they do not change play.

## Still open

- Checks counted: 7% fewer than in the original, with every fix in (10% fewer before the step back).
- Match Viewer played the step back on the 1 MB original build only, not on the World Cup build or others: check there
  that nothing else writes `$40:5850`-`$40:5897`.
- Skating speed: `playeracc` leaves out a step's whole push past the top speed, and a step is half as much here, so
  skaters go about 2% faster. `playeracc` on even frames only, at `d7` 2, did not bring penalties or interference down
  in 70 games, so it is left out.

## Where to look in NOSE4Web

- `src/core/sneshacks.ts`: `puckFrictionFixPlaces` and `sixtyFpsPlaces`, each with a comment block, and the code as
  65816 bytes (`bytesOf`, `asm65`).
- `tests/snessixtyfps.test.ts` and `tests/snesfrictionfix.test.ts`: each piece of code run on a small 65816 simulator,
  with the results expected (for example the stored delay for each D and timestep).
- `docs/REFERENCE_FOR_LLM.md`: the rows for `sixtyFpsFixes` and `puckFrictionFix`, with Match Viewer's measurements.
