; Even-up calls (NHL 94 Genesis; NOSE4Web option evenUpCalls, EVEN_UP_CODE in src/core/hacks.ts).
; Assemble with SN 68k (SNASM68k): Assembler.exe /p /o l. /o op- /o os- /o ow- evenup.asm,evenup.bin
; The output is position-independent and is placed anywhere in free ROM space.
;
; Called from checkagr in place of btst #pfjoycon,pflags(a3) at $13E34, with d0.w = the roll's range after
; mulu.w #13 (or the referee setting's multiplier). a3 = the player who may be called. d1 is free (checkagr
; loads it next).
; The penalty summary (PenSum, PenSumLength) is read from the end: entries at the same second for the same
; team are one call. A call still pending (DelayedPen, the referee's arm up: it reaches the summary only at
; the whistle) is the latest call; one pending for each team is matching penalties. When the last two or
; more calls went against one team, that team's range grows by half (two thirds as many calls) and the
; other team's shrinks to two thirds (half as many again).
	org	0
EvenUp:
	movem.l	d2-d5/a0,-(sp)
	moveq	#0,d4			; calls in a row against one team
	moveq	#1,d3			; that team ($00 home, $80 visitors; 1 none yet)
	move.w	($FFFFC5DC).w,d1	; PenSumLength (bytes, 4 an entry)
	beq.s	.counted
	lea	($FFFFC5DE).w,a0	; PenSum
	adda.w	d1,a0			; past the last entry
	lsr.w	#2,d1
	subq.w	#1,d1			; entries - 1, for dbf
	move.b	-2(a0),d3
	andi.b	#$80,d3			; the last call's team
	moveq	#-1,d2			; the second of the call last counted (none yet)
.loop
	subq.l	#4,a0
	move.b	2(a0),d5
	andi.b	#$80,d5
	cmp.b	d3,d5
	beq.s	.ours
	cmp.w	(a0),d2			; the other team's: the run ends,
	bne.s	.counted
	subq.w	#1,d4			; and a call at the same second was matching penalties
	bra.s	.counted
.ours
	cmp.w	(a0),d2
	beq.s	.same			; same second: the same call
	move.w	(a0),d2
	addq.w	#1,d4
.same
	dbf	d1,.loop
.counted
	move.b	($FFFFC300).w,d5	; DelayedPen: bit 1 home, bit 2 visitors pending
	andi.b	#6,d5
	beq.s	.check
	cmpi.b	#6,d5
	bne.s	.one
	moveq	#0,d4			; both pending: matching penalties
	bra.s	.check
.one
	moveq	#0,d1
	cmpi.b	#2,d5
	beq.s	.pending
	moveq	#-$80,d1
.pending
	cmp.b	d3,d1
	beq.s	.more
	move.b	d1,d3			; pending against the other team: a new run
	moveq	#0,d4
.more
	addq.w	#1,d4
.check
	cmpi.w	#2,d4
	blt.s	.done
	moveq	#0,d5
	btst	#6,$62(a3)		; pfteam: the player's team
	beq.s	.home
	moveq	#-$80,d5
.home
	cmp.b	d3,d5
	bne.s	.other
	move.w	d0,d1			; the team the run is against: range x 3/2
	lsr.w	#1,d1
	add.w	d1,d0
	bra.s	.done
.other
	andi.l	#$FFFF,d0		; the other team: range x 2/3
	add.l	d0,d0
	divu.w	#3,d0
	andi.l	#$FFFF,d0
.done
	movem.l	(sp)+,d2-d5/a0
	btst	#3,$62(a3)		; pfjoycon, as the instruction this replaces
	rts
