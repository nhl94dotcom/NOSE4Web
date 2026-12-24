; NOSE4Web's charged punch for chaos's fighting (NHL 94 Genesis): holding C winds up the high punch; let go after
; at least CHARGE frames, the punch that lands costs the one hit 2 of their strength (temp3), not 1. The source of
; CHARGE_CODE in src/core/hacks.ts.
; Assembled with SNASM68k (assembler/Assembler.exe in the abdulahmad NHL94Genesis repository):
;   Assembler.exe /p /o l. /o op- /o os- /o ow- fightcharge68k.asm,fightcharge68k.bin
; Four entries (bra.w), reached by jsr from chaos's fight code (labels as Abdul's fight94.asm has them):
;   +0   fightinput's first test ($200140): tst.w temp3(a3) / bmi.w rts, + nop
;   +4   assfight's computer test ($2005CC): btst #pfjoycon,pflags(a3)
;   +8   assfight's computer punch ($200622): jsr SetSPA
;   +$C  chkhit's .hithigh ($200764) and .hitlow ($20078E): bset #pf2aip,pflags2(a3) / subq.w #1,temp3(a3), + 2 nops
; The fighter's temp2 word ($42, cleared by assfight when the fight starts, not used by the fight code) holds the
; charge: bit 15 winding up, bit 14 the punch thrown is charged, bit 13 a person's C is held, the low byte the frames
; wound up. Only while the fighter's animation is the high punch; any other clears it (getting hit cancels a charge), but
; for bit 13: C pressed in this fight and not let go since, so a C pressed during another animation starts the wind-up
; when that ends.

SPA		equ	$58		; animation
SPAnum		equ	$5A		; index into it (0: the wind-up frame)
SPAcnt		equ	$5C		; frames to the next
temp2		equ	$42
temp3		equ	$44		; strength: below 0 loses
pflags		equ	$62		; bit 3 pfjoycon (a person plays him)
pflags2		equ	$63		; bit 1 pf2aip (an animation runs)
SPAfhighM	equ	$1C0C		; chaos's high punch: wind-up 6, hit 16, 4, 16
SetSPA		equ	$1073A
randomd0	equ	$11086		; d0 = 0 .. d0 - 1, keeps d1-d2
FightRts	equ	$20013E		; rts
CHARGE		equ	30		; frames wound up for a charged punch
WINDUP		equ	6		; the wind-up frame's time

		bra.w	input
		bra.w	frame
		bra.w	cpu
		bra.w	hit

; fightinput (a person's fighter), d1 = new presses, d3 = held buttons (ReadJoy, kept through doinput). First the
; test the hook took the place of: a fighter whose fight is over leaves fightinput. Bit 13: set by a new C, cleared when
; C is let go. With it set, not winding up and no animation running, a charge starts: fightinput starts the high punch
; from d1's C, set here where the press came during an earlier animation. (The first two versions took only a new C
; with no animation running: one pressed sooner and held did nothing.) A C held from before the fight does not count.
input		tst.w	temp3(a3)
		bmi.s	.out
		move.w	temp2(a3),d2
		btst	#5,d3
		bne.s	.down
		bclr	#13,d2
		bra.s	.put
.down		btst	#5,d1
		beq.s	.kept
		bset	#13,d2
.kept		btst	#13,d2
		beq.s	.put
		tst.w	d2
		bmi.s	.put
		btst	#1,pflags2(a3)
		bne.s	.put
		move.w	#$A000,d2
		bset	#5,d1
.put		move.w	d2,temp2(a3)
		rts
.out		addq.l	#4,sp
		rts

; assfight, every frame for each fighter (a0 the other, kept). Winding up: hold the wind-up frame while C is held
; (a person, however long) or for CHARGE frames (the computer); then throw it, charged from CHARGE frames on. (The first
; three versions threw a punch held 120 frames.) A fight that ends lets go of it: assfight leaves before this then.
frame		cmpi.w	#SPAfhighM,SPA(a3)
		bne.s	.clear
		move.w	temp2(a3),d0
		bpl.s	.done
		tst.w	SPAnum(a3)
		bne.s	.clear
		add.b	d7,d0
		bcc.s	.count
		st	d0
.count		btst	#3,pflags(a3)
		beq.s	.cpu
		btst	#13,d0
		bne.s	.hold
		bra.s	.throw
.cpu		cmpi.b	#CHARGE,d0
		bcs.s	.hold
; What is left of the wind-up frame's time, so that a tap is the usual punch to the frame: without the option updateanim,
; which comes before both entries, loads SPAcnt at the frame after the press and counts it down from the one after
; that, so the press's frames and the next's (d7 each) do not count. The first version went at once (clr.w SPAcnt):
; a tap landed up to 3 frames sooner.
.throw		andi.w	#$FF,d0
		move.w	#WINDUP,SPAcnt(a3)
		add.w	d7,SPAcnt(a3)
		add.w	d7,SPAcnt(a3)
		sub.w	d0,SPAcnt(a3)
		bpl.s	.left
		clr.w	SPAcnt(a3)
.left		cmpi.b	#CHARGE,d0
		bcs.s	.clear
		move.w	#$4000,temp2(a3)
		bra.s	.done
.hold		move.w	d0,temp2(a3)
		move.w	#WINDUP,SPAcnt(a3)
		bra.s	.done
.clear		andi.w	#$2000,temp2(a3)
.done		btst	#3,pflags(a3)
		rts

; The computer's punch, d1 its animation: about 1 high punch in 4 is wound up.
cpu		cmpi.w	#SPAfhighM,d1
		bne.s	.set
		moveq	#4,d0
		jsr	(randomd0).l
		tst.w	d0
		bne.s	.set
		move.w	#$8000,temp2(a3)
.set		jmp	(SetSPA).l

; A punch lands: a3 the one hit, a0 the puncher. 2 for a charged punch, else 1; both charges end.
hit		bset	#1,pflags2(a3)
		moveq	#1,d0
		btst	#6,temp2(a0)
		beq.s	.one
		moveq	#2,d0
.one		andi.w	#$2000,temp2(a0)
		andi.w	#$2000,temp2(a3)
		sub.w	d0,temp3(a3)
		rts
