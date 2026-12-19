; NOSE4Web's punch out of a grab for chaos's fighting (NHL 94 Genesis): while a fighter holds the other (his grab
; animation, the other's held one), B or C throws a low or high punch at once, without its wind-up. The held fighter
; cannot answer (their animation runs). The source of GRAB_CODE in src/core/hacks.ts.
; Assembled with SNASM68k (assembler/Assembler.exe in the abdulahmad NHL94Genesis repository):
;   Assembler.exe /p /o l. /o op- /o os- /o ow- fightgrab68k.asm,fightgrab68k.bin
; Three entries (bra.w), reached by jsr from chaos's fight code (labels as Abdul's fight94.asm has them):
;   +0   fightinput's bset #pf2aip,pflags2(a3) ($2001A6), before it starts a punch
;   +4   assfight's cmpi.w #SPAfheldM,SPA(a3) ($20062C), after chkhit
;   +8   chkhit's .grab, exg a0,a3 / bset #pf2aip,pflags2(a3) ($20074A)
; The held animation shows the grab's own frame (SPFfight+4, +9 the other way), which chkhit takes for a grab that
; reached: the one held took hold of the grabber in turn, within a few frames, and neither could punch (Match Viewer,
; 2026-12-17: 143 of 387 grabs in a game with fighting, in chaos's patch alone). Only a fighter in the grab's
; animation takes hold now.
; The punch starts at its hit frame (SPAnum 4), which chkhit then tests as for any punch: in reach, the one held
; is hit (1 of their strength, never a charged punch's 2: temp2, the charge, is cleared).

SPA		equ	$58		; animation
SPAnum		equ	$5A		; index into it, 4 bytes a frame
SPAcnt		equ	$5C		; frames to the next (negative: load the frame's time)
temp2		equ	$42		; the charged punch's state (fightcharge68k.asm)
impactp		equ	$2E		; the other fighter (SCnum)
pflags		equ	$62		; bit 3 pfjoycon (a person plays him)
pflags2		equ	$63		; bit 1 pf2aip (an animation runs)
SortCords	equ	$FFFFB04A	; players, $80 bytes each
SPAfgrabM	equ	$1BC8		; chaos's grab: 28 frames, then 4
SPAfheldM	equ	$1BEA		; held: 30 frames, then 4
SPAfhighM	equ	$1C0C
SPAflowM	equ	$1C3E
randomd0	equ	$11086		; d0 = 0 .. d0 - 1, keeps d1-d2
CPUWAIT		equ	18		; the computer punches once the grab's 28 frames are down to this
CPUODDS		equ	96		; randomd0(96): 0 a high punch, 1 a low one, else none this frame
CHKHITEX	equ	$20070E		; chkhit's .ex: movem.l (sp)+,d0/a0-a3 / rts

		bra.w	input
		bra.w	cpu
		bra.w	grab

; fightinput (a person's fighter), d1 = new presses (kept). In the grab with the other held: C a high punch, B a low
; one. Then the bset the hook took the place of, whose Z fightinput's bne.w reads.
input		cmpi.w	#SPAfgrabM,SPA(a3)
		bne.s	.done
		move.l	a0,-(sp)
		move.w	impactp(a3),d2
		lsl.w	#7,d2
		lea	(SortCords).w,a0
		cmpi.w	#SPAfheldM,SPA(a0,d2.w)
		movea.l	(sp)+,a0
		bne.s	.done
		move.w	#SPAfhighM,d2
		btst	#5,d1
		bne.s	.go
		move.w	#SPAflowM,d2
		btst	#4,d1
		beq.s	.done
.go		bsr.s	punch
.done		bset	#1,pflags2(a3)
		rts

; assfight, every frame for each fighter, a0 the other. The computer in the grab with the other held: once CPUWAIT
; frames of the grab are left, each frame a chance of 2 in CPUODDS of a punch, high or low (about 1 grab in 3 over the
; grab's last 18 frames; always punching made every fight a knockout, Match Viewer 2026-12-17). Then the cmpi the hook
; took the place of.
cpu		btst	#3,pflags(a3)
		bne.s	.done
		cmpi.w	#SPAfgrabM,SPA(a3)
		bne.s	.done
		cmpi.w	#SPAfheldM,SPA(a0)
		bne.s	.done
		tst.w	SPAnum(a3)
		bne.s	.done
		cmpi.w	#CPUWAIT,SPAcnt(a3)
		bhi.s	.done
		moveq	#CPUODDS,d0
		jsr	(randomd0).l
		move.w	#SPAfhighM,d2
		tst.w	d0
		beq.s	.go
		move.w	#SPAflowM,d2
		subq.w	#1,d0
		bne.s	.done
.go		bsr.s	punch
.done		cmpi.w	#SPAfheldM,SPA(a3)
		rts

; chkhit's .grab: a3's frame is the grab's, a0 within reach. A fighter in the grab's animation takes hold (the exg
; and bset the hook took the place of; chkhit then sets the other's held animation); any other (the one held) does
; not: out through chkhit's .ex, dropping this jsr's return.
grab		cmpi.w	#SPAfgrabM,SPA(a3)
		beq.s	.hold
		addq.l	#4,sp
		jmp	(CHKHITEX).l
.hold		exg	a0,a3
		bset	#1,pflags2(a3)
		rts

; a3 throws punch d2 from its hit frame. Of temp2 only bit 13 stays (C pressed and held since, fightcharge68k.asm), so
; that a C kept down starts a wind-up after this punch; the first version cleared it all, and C had to be pressed again.
punch		move.w	d2,SPA(a3)
		move.w	#4,SPAnum(a3)
		st	SPAcnt(a3)
		andi.w	#$2000,temp2(a3)
		rts
