; NOSE4Web's goalie let-through for NHL '95 Genesis: letthrough68k.asm (NHL 94's) with NHL '95's addresses. The source
; of LETTHROUGH95_CODE in src/core/letthrough68k.ts. Assembled as letthrough68k.asm is.
;
; puckgoalie's jsr ChkShotStat / jsr a2touchpuck ($7C1C4, 12 bytes; retail, W18 and W18p alike) become jsr to this code
; and three nops. NHL '95's puckgoalie works out d1 = 15 + the goalie's rating for where the puck is, as NHL 94's does
; (ratings at $73, $6E, $70, $72 by the table at $7C328), but not the frame's odds (d0 is the frame), so the ratings
; mode weighs by his rating alone, with NHL 94's middle stance weight, 3: Chance% times 3 x (48 - rating) / 90, so a
; goalie rated 18 lets in Chance%. A shot that goes through sets his nopuck and returns from puckgoalie, as in NHL 94.

SFLAGS2		equ	$FFFFBEF4	; bit 4: a shot is on its way
RANDOMD0	equ	$0007C63A	; NHL 94's randomd0 (d0 = range; keeps d1-d2), seed at $FFCC6A
CHKSHOTSTAT	equ	$0008ABDA
A2TOUCHPUCK	equ	$0008142C
NOPUCK		equ	$5E

Start
	btst	#4,(SFLAGS2).w		; not a shot: a save as before
	beq.s	Save
	movem.l	d0-d2,-(sp)
	move.w	Mode(pc),d2
	bne.s	Ratings
	moveq	#90,d2			; a set chance: the average weight
	bra.s	Roll
Ratings
	moveq	#3,d2			; the stance weight NHL 94 gives most frames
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
