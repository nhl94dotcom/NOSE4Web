; NOSE4Web's "Late checks can fight a penalized player" for NHL 94 Genesis. The source of LATE_PENALTY_CODE in
; src/core/hacks.ts.
; Assembled with SNASM68k (assembler/Assembler.exe in the abdulahmad NHL94Genesis repository):
;   Assembler.exe /p /o l. /o op- /o os- /o ow- latepenalty68k.asm,latepenalty68k.bin
; The game drops a second penalty for a player whose first is waiting (pf2pen), and a player has one box time. So as a
; late check starts a fight with a player whose penalty is waiting, pf2pen goes off, and he gets his major too. The
; referee calls the majors first, and the player skates to the box. When his other penalty comes up he is in the box: it
; is announced and logged as his, and a player on the bench holds its box time, so his team plays short. No one skates.
; The instigator's minor goes the same way where its minutes go to the fighter (instigatorPims).

FIGHT_BITS	equ	$2004CA			;ChkFightValue's two fight bits and the instigator roll
assreplace	equ	$10662
Penaltylist	equ	$18E0C			;word offsets to records: delay, minutes, name
GetPlayerCount	equ	$9F9A			;d0 = the players on team a2
GetGoalieCount	equ	$9F40			;d0 = the goalies on team a2 (the roster's first)
AddPenMin	equ	$12302			;.Sa's add.b d2,0(a2,d0.w): gone where the bytes count checks
SummaryPlayer	equ	$122F2			;.Sa's move.b pnum(a3),d0: a jsr with instigatorPims
SortCords	equ	$FFFFB04A		;home's six, then the visitors'
PenBuf		equ	$FFFFC3A4		;a word a penalty: its number, SCnum with bit 7 once called; 0 ends it
hometeam	equ	$FFFFC6CE
fighters	equ	$FFFFF7A0		;instigatorPims: the fighter's roster place + 1, by the teammate's SCnum
serving		equ	$FFFFF07F		;our RAM, in the late checks' own: the roster place of the one on the bench
tmsize		equ	$364
tmpdst		equ	$66			;box words: -2 the bench, -1 the ice, over 0 the box
SCnum		equ	$52
pflags		equ	$62
pflags2		equ	$63
pnum		equ	$66

; +0: jsr from the late check code's start of a fight, for its jsr FIGHT_BITS. a3 = the checker, a2 = the one hit. The
; caller has pushed d0-d4/a0-a3.
start
		btst	#4,pflags2(a2)		;pf2pen
		beq.s	.go			;no penalty: as before
		lea	(PenBuf).w,a0
.entry
		tst.w	(a0)
		beq.s	.no
		move.b	1(a0),d0
		bclr	#7,d0			;called and not logged yet (InProgress clears it as it logs one)
		beq.s	.next
		cmp.b	SCnum+1(a2),d0
		bne.s	.next
		moveq	#0,d0
		move.b	(a0),d0
		cmpi.b	#$26,d0			;a fight's major, or a minor he already serves for someone
		beq.s	.no
		cmpi.b	#$28,d0
		beq.s	.no
		cmpi.b	#$2A,d0
		beq.s	.no
		lea	(Penaltylist).l,a1
		adda.w	0(a1,d0.w),a1
		tst.b	1(a1)
		bgt.s	.found
.next						;no minutes: a whistle
		addq.w	#2,a0
		bra.s	.entry
.found
		move.l	a2,-(sp)
		btst	#6,pflags(a2)
		movea.w	#hometeam,a2
		beq.s	.team
		lea	tmsize(a2),a2
.team
		moveq	#-2,d1
		bsr.s	findplayer		;someone on the bench to hold it
		movea.l	(sp)+,a2
		tst.w	d0
		bmi.s	.no
		bclr	#4,pflags2(a2)
.go
		jmp	(FIGHT_BITS).l
.no						;no fight: the check plays on
		addq.l	#4,sp
		movem.l	(sp)+,d0-d4/a0-a3
		rts

; d0 = the last skater on team a2's roster with box word d1, or negative. d3 changes.
findplayer
		jsr	(GetGoalieCount).l
		move.w	d0,d3
		jsr	(GetPlayerCount).l
.loop
		subq.w	#1,d0
		cmp.w	d3,d0
		blt.s	.none
		add.w	d0,d0
		cmp.w	tmpdst(a2,d0.w),d1
		beq.s	.found
		lsr.w	#1,d0
		bra.s	.loop
.found
		lsr.w	#1,d0
		rts
.none
		moveq	#-1,d0
		rts

; jsr from .Sa's ext.w d0 / addi.w #$102,d0 ($122FC), a penalty being logged. a0 = its PenBuf entry, a2 = the team,
; a3 = the entry's player, d0 = the summary's player, d2 = the minutes. (.Sa sets d1 and a4 again before it reads them.)
logged
		ext.w	d0
		move.b	(a0),d1
		cmpi.b	#$26,d1
		beq.s	.plain
		cmpi.b	#$28,d1
		beq.s	.plain
		cmpi.b	#$2A,d1
		bne.s	.second
		cmpi.w	#$4EB9,(SummaryPlayer).l
		bne.s	.second
		moveq	#0,d1			;the instigator's, with the fighter known
		move.b	1(a0),d1
		lea	(fighters).w,a4
		tst.b	0(a4,d1.w)
		bne.s	.bench
.second						;is he in the box already, sent there at this stoppage (bit 13)?
		moveq	#0,d1
		move.b	pnum(a3),d1
		add.w	d1,d1
		move.w	tmpdst(a2,d1.w),d1
		ble.s	.plain
		btst	#13,d1
		beq.s	.plain
.bench
		movem.l	d0/d3,-(sp)
		moveq	#-2,d1
		bsr.s	findplayer
		tst.w	d0
		bpl.s	.server
		moveq	#-1,d1			;no one on the bench: someone on the ice, off at the next lineup
		bsr.s	findplayer
.server
		move.w	d0,d1
		movem.l	(sp)+,d0/d3
		tst.w	d1
		bmi.s	.plain
		move.b	d1,(serving).w
		movea.w	#serving-pnum,a3	;pnum(a3) is now the one who serves it
		cmpi.w	#$D532,(AddPenMin).l
		bne.s	.minutes
		lea	$102(a2),a4		;the add.b to come is for the one who serves it: the minutes to the player
		add.b	d2,0(a4,d0.w)
		sub.b	d2,0(a4,d1.w)
.minutes
		move.w	d1,d0
.plain
		addi.w	#$102,d0
		rts

; jsr from .Sa's move.w #asspenalty,d0 / bsr.w assreplace ($12376): the penalty just logged. a0, a3 as above.
sent
		cmpa.w	#serving-pnum,a3
		beq.s	.noskate
		moveq	#$C,d0			;asspenalty
		jmp	(assreplace).l
.noskate
		moveq	#0,d0			;the instigator's teammate has no penalty after all
		move.b	1(a0),d0
		lsl.w	#7,d0
		lea	(SortCords).w,a1
		bclr	#4,pflags2(a1,d0.w)
		clr.w	(a0)			;done: no one to wait for
		rts
