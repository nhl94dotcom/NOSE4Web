; NOSE4Web's long names fix (NHL 94 Genesis): long player names fit the penalty line and the goal box. The flaw was
; found by Abdul Ahmad's NHL94Genesis project (its penname notes); this is NOSE4Web's own code.
; Assembled with SNASM68k (assembler/Assembler.exe in the abdulahmad NHL94Genesis repository):
;   Assembler.exe /p /o l. /o op- /o os- /o ow- longnames68k.asm,longnames68k.bin
; The bytes are LONGNAMES_CODE in src/core/hacks.ts.
;
; The penalty line (horizontal scoreboard, row $B): UpdatePA prints the penalized player's "NN First Last" centred on
; column $11, after ClearPenaltyMessage blanks the 22 columns 5 to 26. A longer name ran past the frame and left
; letters behind. Here a name over 22 characters becomes "NN F. Last" (FormatPlayerNumInitial), then "NN Last"
; (FormatPlayerName), then its first 22 characters.
; The goal box: ShowGoalBox prints "NN Last" (FormatPlayerName) from column $C, then " (N)", to the frame at $1D:
; 17 columns. A last name too long for the room left (13, or 17 for a goalie who scores, who gets no count) ends with
; a full stop where the room ends. Names that fit print as before.
;
; Entries:
;   +0  UpdatePA's bsr.w GetPlayerName / move.w (a1),d0 ($12628): returns d0 = the length word, as the move did
;   +4  ShowGoalBox's scorer bsr.w FormatPlayerName / bsr.w print ($18980; the jsr is followed by a nop): d0 = slot
;   +8  ShowGoalBox's assists' bsr.w FormatPlayerName / bsr.w print ($189D2, $189F8; each with a nop)

GETPLAYERNAME	equ	$18A6E		; a1 = mesarea "NN First Last" for TempPlOffset
FORMATINITIAL	equ	$18AE8		; a1 = mesarea "NN F. Last" for d0 of team a2
FORMATNAME	equ	$18B26		; a1 = mesarea "NN Last" for d0 of team a2
PRINT		equ	$11BA4
TMSTRUCT	equ	$FFFFC6CE
TMSIZE		equ	$364
TEMPPLOFFSET	equ	$FFFFC470	; roster offset, bit 15 set: away team
SCORERGOALIES	equ	$FFFFBF48	; first goalie slot of the scoring team
PENROOM		equ	22

	bra.w	PenName
	bra.w	GoalScorer
	bra.w	GoalAssist

PenName:
	jsr	(GETPLAYERNAME).l
	cmpi.w	#PENROOM+2,(a1)
	bls.s	.done
	movem.l	d0/a2,-(sp)
	movea.w	#TMSTRUCT,a2
	move.w	(TEMPPLOFFSET).w,d0
	bpl.s	.team
	andi.w	#$FF,d0
	adda.w	#TMSIZE,a2
.team:
	jsr	(FORMATINITIAL).l
	cmpi.w	#PENROOM+2,(a1)
	bls.s	.back
	jsr	(FORMATNAME).l
	cmpi.w	#PENROOM+2,(a1)
	bls.s	.back
	move.w	#PENROOM+2,(a1)		; its first 22 characters
.back:
	movem.l	(sp)+,d0/a2
.done:
	move.w	(a1),d0
	rts

GoalScorer:
	movem.l	d1-d2,-(sp)
	moveq	#13,d1
	cmp.w	(SCORERGOALIES).w,d0
	bge.s	Fit
	moveq	#17,d1			; a goalie: no count after the name
	bra.s	Fit
GoalAssist:
	movem.l	d1-d2,-(sp)
	moveq	#13,d1
Fit:
	jsr	(FORMATNAME).l
	move.w	(a1),d2
	subq.w	#2,d2			; the text's bytes, with any pad byte
	cmp.w	d1,d2
	ble.s	.print
	tst.b	1(a1,d2.w)		; the last byte: a pad byte?
	bne.s	.cut
	subq.w	#1,d2
	cmp.w	d1,d2
	ble.s	.print
.cut:
	move.b	#'.',1(a1,d1.w)		; the room's last column
	clr.b	2(a1,d1.w)		; a pad byte (the room is odd)
	addq.w	#3,d1
	move.w	d1,(a1)
.print:
	movem.l	(sp)+,d1-d2
	jmp	(PRINT).l
