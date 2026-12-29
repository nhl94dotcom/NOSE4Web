; NOSE4Web's "Late checks can fight a player with a penalty coming" for NHL 94 Genesis. The source of LATE_PENALTY_CODE
; in src/core/hacks.ts.
; Assembled with SNASM68k (assembler/Assembler.exe in the abdulahmad NHL94Genesis repository):
;   Assembler.exe /p /o l. /o op- /o os- /o ow- latepenalty68k.asm,latepenalty68k.bin
; The game keeps one penalty a player: AddPenalty2 drops a second one for a player with pf2pen set, and a player has one
; box time. So as a late check starts a fight with a player whose penalty is waiting (the referee has not sent him off
; yet), a teammate on the ice takes that penalty over, as the fights' instigator penalty does, and the fighter can get his
; major. When the game logs the penalty, the summary, the referee's call and the minutes name the fighter again.

FIGHT_BITS	equ	$2004CA			;ChkFightValue's two fight bits and the instigator roll
assreplace	equ	$10662
Penaltylist	equ	$18E0C			;word offsets to records: delay, minutes, name
AddPenMin	equ	$12302			;.Sa's add.b d2,0(a2,d0.w): gone where the bytes count checks
SortCords	equ	$FFFFB04A		;home's six, then the visitors'
PenBuf		equ	$FFFFC3A4		;a word a penalty: its number, SCnum with bit 7 once called; 0 ends it
TempPlOffset	equ	$FFFFC470
moved		equ	$FFFFF07D		;our RAM, cleared at each drop and period start with the late checks' own:
						;the teammate's SCnum + 1, 0 none
mover		equ	$FFFFF07E		;the fighter's roster place + 1
movedpen	equ	$FFFFF07F		;the penalty's number
SCstruct	equ	$80
position	equ	$34
SCnum		equ	$52
pflags		equ	$62
pflags2		equ	$63
pnum		equ	$66

; +0: jsr from the late check code's start of a fight, for its jsr FIGHT_BITS. a3 = the checker, a2 = the one hit. The
; caller has pushed d0-d4/a0-a3.
move
		btst	#4,pflags2(a2)		;pf2pen
		beq.w	.go			;no penalty: as before
		tst.b	(moved).w		;one a stoppage
		bne.s	.no
		lea	(PenBuf).w,a0
		moveq	#$1F,d3
.entry
		tst.w	(a0)
		beq.s	.no			;already on his way to the box
		move.b	1(a0),d0
		bclr	#7,d0			;called and not logged yet (InProgress clears it as it logs one)
		beq.s	.next
		cmp.b	SCnum+1(a2),d0
		bne.s	.next
		moveq	#0,d0
		move.b	(a0),d0
		lea	(Penaltylist).l,a1
		adda.w	0(a1,d0.w),a1
		tst.b	1(a1)
		ble.s	.next			;no minutes: a whistle
		cmpi.b	#$26,d0			;a fight's major, or a minor he already serves for someone
		beq.s	.no
		cmpi.b	#$28,d0
		beq.s	.no
		cmpi.b	#$2A,d0
		beq.s	.no
		lea	(SortCords).w,a1	;a teammate, as ChkFightValue picks one
		btst	#6,pflags(a2)
		beq.s	.team
		lea	6*SCstruct(a1),a1
.team
		moveq	#5,d3
.mate
		cmpa.l	a1,a2
		beq.s	.nextmate
		tst.w	position(a1)		;the goalie, or no one
		ble.s	.nextmate
		move.b	pflags2(a1),d0		;fighting, unavailable, a penalty of his own
		andi.b	#$15,d0
		beq.s	.take
.nextmate
		lea	SCstruct(a1),a1
		dbf	d3,.mate
		bra.s	.no
.next
		addq.w	#2,a0
		dbf	d3,.entry
.no						;no fight: the check plays on
		addq.l	#4,sp
		movem.l	(sp)+,d0-d4/a0-a3
		rts
.take
		move.b	SCnum+1(a1),d0
		ori.b	#$80,d0
		move.b	d0,1(a0)
		bclr	#4,pflags2(a2)
		bset	#4,pflags2(a1)
		move.b	SCnum+1(a1),d0
		addq.b	#1,d0
		move.b	d0,(moved).w
		move.b	pnum(a2),d0
		addq.b	#1,d0
		move.b	d0,(mover).w
		move.b	(a0),(movedpen).w
.go
		jmp	(FIGHT_BITS).l

; jsr from .Sa's move.w #asspenalty,d0 / bsr.w assreplace ($12376), the penalty just logged. a0 = its PenBuf entry, a2 =
; the team, a3 = the player who serves it, a4 = the summary's player byte. (d0, d1, a1 and a4 are loaded after it.)
logged
		move.b	(moved).w,d0
		beq.s	.go
		subq.b	#1,d0
		cmp.b	SCnum+1(a3),d0
		bne.s	.go
		move.b	(movedpen).w,d0
		cmp.b	(a0),d0
		bne.s	.go
		clr.b	(moved).w
		moveq	#0,d1
		move.b	d0,d1
		lea	(Penaltylist).l,a1
		adda.w	0(a1,d1.w),a1
		move.b	1(a1),d1		;the minutes
		moveq	#0,d0
		move.b	(mover).w,d0
		subq.b	#1,d0
		move.b	d0,(a4)
		move.b	d0,(TempPlOffset+1).w
		cmpi.w	#$D532,(AddPenMin).l
		bne.s	.go
		lea	$102(a2),a1		;each player's minutes
		add.b	d1,0(a1,d0.w)
		move.b	pnum(a3),d0
		sub.b	d1,0(a1,d0.w)
.go
		moveq	#$C,d0			;asspenalty
		jmp	(assreplace).l
