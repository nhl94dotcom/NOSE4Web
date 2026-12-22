; NOSE4Web's goalie let-through (NHL 94 Genesis): some shots that reach the goalie's body go through him. The source
; of LETTHROUGH_CODE in src/core/letthrough68k.ts. Assembled with SNASM68k (assembler/Assembler.exe in the abdulahmad
; NHL94Genesis repository):
;   Assembler.exe /p /o l. /o op- /o os- /o ow- letthrough68k.asm,letthrough68k.bin
; Position independent but for its jsrs into the game. NOSE4Web writes Chance (whole percent, 1-20) and Mode.
;
; The game has no save roll: a low puck within the goalie's body reach always hits him (checkpuckcoll), and puckgoalie
; works out "save odds" it never uses (Match Viewer, STUDY_NOTES): d1 = 15 + his rating for where the puck is (glove
; left / right above height 8, stick left / right below: GGSleft, passacc, spodds, endurance) and d0 = 0-3 from his
; frame (.list2 / .list3: 3 his glove or stick on that side, 1 most frames, 0 up high when he stacks the pads).
; Its bsr.w ChkShotStat / bsr.w a2touchpuck after them ($154F4) become jsr to this code / nop.
;
; Only a shot rolls (sflags2's sf2shot: set at the release, cleared by any touch, so not a deflection or a pass).
; Mode 0 (a set chance): the chance is Chance%. Mode 1 (by his ratings and his stance): Chance% times
; (4 - d0) x (48 - rating) / 90, so an average goalie (rating 18) in most frames (1) lets in Chance%, a better one or
; a better stance fewer (rating 32 in a glove save: a sixth of it), a weaker one more (rating 8 stacking the pads high:
; 1.8 times). A shot that goes through skips the rest of puckgoalie (the save, the shot count, the sound) and sets his
; nopuck, so he does not touch the puck for 16 frames (as his own bounce-off sets 10) and it carries on. His stick
; (puckstick, a low puck near the blade) is left as it is; in a highlight puckgoalie returns before here.

SFLAGS2		equ	$FFFFC2EE	; bit 4 sf2shot: a shot is on its way
RANDOMD0	equ	$00011086	; d0 = range: d0 = 0 <= random < range; keeps d1-d2
CHKSHOTSTAT	equ	$00012F30	; counts a shot on goal
A2TOUCHPUCK	equ	$0001013E	; player a2 touched the puck
NOPUCK		equ	$5E		; player byte: no puck collision until 0 (counted down each frame)

Start
	btst	#4,(SFLAGS2).w		; not a shot: a save as before
	beq.s	Save
	movem.l	d0-d2,-(sp)
	move.w	Mode(pc),d2
	bne.s	Ratings
	moveq	#90,d2			; a set chance: the average weight
	bra.s	Roll
Ratings
	moveq	#4,d2
	sub.w	d0,d2			; 4 - his frame's odds: 1-4
	sub.w	#15,d1			; his rating
	moveq	#48,d0
	sub.w	d1,d0			; 48 - his rating, at least 1
	bgt.s	Weight
	moveq	#1,d0
Weight
	mulu.w	d0,d2
Roll
	mulu.w	Chance(pc),d2		; out of 9000
	move.w	#9000,d0
	jsr	(RANDOMD0).l
	cmp.w	d2,d0
	movem.l	(sp)+,d0-d2		; (keeps the flags)
	bcc.s	Save
	move.b	#16,NOPUCK(a2)		; through: he does not touch the puck for 16 frames
	addq.l	#4,sp			; and puckgoalie returns
	rts
Save
	jsr	(CHKSHOTSTAT).l		; the two calls the hook replaced
	jmp	(A2TOUCHPUCK).l
Chance	dc.w	0
Mode	dc.w	0
